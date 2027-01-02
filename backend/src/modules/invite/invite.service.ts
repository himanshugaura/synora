import { StatusCodes } from "http-status-codes";

import { prisma } from "../../core/config/db.js";
import {
  InviteStatus,
  Role,
  SyncStatus,
} from "../../generated/prisma/client.js";
import ApiError from "../../shared/utils/ApiError.js";
import { addStreamChannelMembers } from "../stream/stream.service.js";
import type { CreateInviteInput } from "./invite.validation.js";

const inviteSelect = {
  id: true,
  workspaceId: true,
  inviterId: true,
  recipientId: true,
  role: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  workspace: {
    select: {
      id: true,
      name: true,
      description: true,
    },
  },
  inviter: {
    select: {
      id: true,
      name: true,
    },
  },
  recipient: {
    select: {
      id: true,
      name: true,
    },
  },
};

const requireWorkspaceInviteAccess = async (
  workspaceId: string,
  userId: string,
) => {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: {
      id: true,
      createdById: true,
      members: {
        where: { userId },
        select: {
          id: true,
          role: true,
        },
      },
    },
  });

  if (!workspace) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Workspace not found");
  }

  const role =
    workspace.members[0]?.role ??
    (workspace.createdById === userId ? Role.OWNER : null);

  if (role !== Role.OWNER && role !== Role.ADMIN) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "Only workspace owners or admins can manage invites",
    );
  }

  return { workspace, role };
};

export const createWorkspaceInvite = async (
  workspaceId: string,
  input: CreateInviteInput,
  inviterId: string,
) => {
  const { role: inviterRole } = await requireWorkspaceInviteAccess(
    workspaceId,
    inviterId,
  );

  if (input.recipientId === inviterId) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "You cannot invite yourself to a workspace",
    );
  }

  if (input.role === "ADMIN" && inviterRole !== Role.OWNER) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "Only the workspace owner can invite users as admin",
    );
  }

  const recipient = await prisma.user.findUnique({
    where: { id: input.recipientId },
    select: { id: true },
  });

  if (!recipient) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Recipient user not found");
  }

  const existingMember = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId,
        userId: input.recipientId,
      },
    },
    select: { id: true },
  });

  if (existingMember) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      "User is already a member of this workspace",
    );
  }

  const pendingInvite = await prisma.workspaceInvite.findFirst({
    where: {
      workspaceId,
      recipientId: input.recipientId,
      status: InviteStatus.PENDING,
    },
    select: { id: true },
  });

  if (pendingInvite) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      "A pending invite already exists for this user",
    );
  }

  return prisma.workspaceInvite.create({
    data: {
      workspaceId,
      inviterId,
      recipientId: input.recipientId,
      role: input.role === "ADMIN" ? Role.ADMIN : Role.MEMBER,
      status: InviteStatus.PENDING,
    },
    select: inviteSelect,
  });
};

export const listWorkspaceInvites = async (
  workspaceId: string,
  userId: string,
  status?: InviteStatus,
) => {
  await requireWorkspaceInviteAccess(workspaceId, userId);

  return prisma.workspaceInvite.findMany({
    where: {
      workspaceId,
      ...(status ? { status } : {}),
    },
    select: inviteSelect,
    orderBy: { createdAt: "desc" },
  });
};

export const revokeWorkspaceInvite = async (
  workspaceId: string,
  inviteId: string,
  userId: string,
) => {
  await requireWorkspaceInviteAccess(workspaceId, userId);

  const invite = await prisma.workspaceInvite.findFirst({
    where: {
      id: inviteId,
      workspaceId,
    },
    select: {
      id: true,
      status: true,
    },
  });

  if (!invite) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Invite not found");
  }

  if (invite.status !== InviteStatus.PENDING) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Only pending invites can be revoked",
    );
  }

  await prisma.workspaceInvite.delete({
    where: { id: invite.id },
  });

  return { inviteId: invite.id };
};

export const listReceivedInvites = async (
  recipientId: string,
  status?: InviteStatus,
) => {
  return prisma.workspaceInvite.findMany({
    where: {
      recipientId,
      ...(status ? { status } : {}),
    },
    select: inviteSelect,
    orderBy: { createdAt: "desc" },
  });
};

export const acceptWorkspaceInvite = async (
  inviteId: string,
  recipientId: string,
) => {
  const invite = await prisma.workspaceInvite.findUnique({
    where: { id: inviteId },
    select: {
      id: true,
      workspaceId: true,
      recipientId: true,
      role: true,
      status: true,
    },
  });

  if (!invite) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Invite not found");
  }

  if (invite.recipientId !== recipientId) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "You can only accept invites sent to you",
    );
  }

  if (invite.status !== InviteStatus.PENDING) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      `Invite has already been ${invite.status.toLowerCase()}`,
    );
  }

  const defaultChannels = await prisma.channel.findMany({
    where: {
      workspaceId: invite.workspaceId,
      isDefault: true,
    },
    select: { id: true },
  });

  const result = await prisma.$transaction(async (tx) => {
    const updatedInvite = await tx.workspaceInvite.update({
      where: { id: invite.id },
      data: { status: InviteStatus.ACCEPTED },
      select: inviteSelect,
    });

    const membership = await tx.workspaceMember.upsert({
      where: {
        workspaceId_userId: {
          workspaceId: invite.workspaceId,
          userId: recipientId,
        },
      },
      create: {
        workspaceId: invite.workspaceId,
        userId: recipientId,
        role: invite.role,
      },
      update: {},
    });

    if (defaultChannels.length > 0) {
      await tx.channelMember.createMany({
        data: defaultChannels.map((channel) => ({
          channelId: channel.id,
          workspaceMemberId: membership.id,
          syncStatus: SyncStatus.PENDING,
        })),
        skipDuplicates: true,
      });
    }

    return { invite: updatedInvite, membership };
  });

  await Promise.allSettled(
    defaultChannels.map((channel) =>
      addStreamChannelMembers(channel.id, [recipientId]),
    ),
  );

  return result;
};

export const declineWorkspaceInvite = async (
  inviteId: string,
  recipientId: string,
) => {
  const invite = await prisma.workspaceInvite.findUnique({
    where: { id: inviteId },
    select: {
      id: true,
      recipientId: true,
      status: true,
    },
  });

  if (!invite) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Invite not found");
  }

  if (invite.recipientId !== recipientId) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "You can only decline invites sent to you",
    );
  }

  if (invite.status !== InviteStatus.PENDING) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      `Invite has already been ${invite.status.toLowerCase()}`,
    );
  }

  return prisma.workspaceInvite.update({
    where: { id: invite.id },
    data: { status: InviteStatus.DECLINED },
    select: inviteSelect,
  });
};
