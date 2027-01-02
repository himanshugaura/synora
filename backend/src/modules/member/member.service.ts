import { StatusCodes } from "http-status-codes";

import { prisma } from "../../core/config/db.js";
import { Role } from "../../generated/prisma/client.js";
import ApiError from "../../shared/utils/ApiError.js";
import { removeStreamChannelMembers } from "../stream/stream.service.js";
import type { UpdateMemberRoleInput } from "./member.validation.js";

const getWorkspaceRole = async (workspaceId: string, userId: string) => {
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

  const membership = workspace.members[0] ?? null;
  const role =
    membership?.role ?? (workspace.createdById === userId ? Role.OWNER : null);

  if (!role) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "You are not a member of this workspace",
    );
  }

  return { workspace, membership, role };
};

export const listWorkspaceMembers = async (
  workspaceId: string,
  userId: string,
) => {
  await getWorkspaceRole(workspaceId, userId);

  return prisma.workspaceMember.findMany({
    where: { workspaceId },
    select: {
      id: true,
      workspaceId: true,
      userId: true,
      role: true,
      joinedAt: true,
      updatedAt: true,
      user: {
        select: {
          id: true,
          name: true,
        },
      },
    },
    orderBy: { joinedAt: "asc" },
  });
};

export const updateWorkspaceMemberRole = async (
  workspaceId: string,
  workspaceMemberId: string,
  input: UpdateMemberRoleInput,
  actorUserId: string,
) => {
  const { role: actorRole } = await getWorkspaceRole(workspaceId, actorUserId);

  if (actorRole !== Role.OWNER) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "Only the workspace owner can change member roles",
    );
  }

  const target = await prisma.workspaceMember.findFirst({
    where: {
      id: workspaceMemberId,
      workspaceId,
    },
    select: {
      id: true,
      userId: true,
      role: true,
    },
  });

  if (!target) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Workspace member not found");
  }

  if (target.role === Role.OWNER) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Cannot change the owner role directly. Use transfer ownership instead.",
    );
  }

  const nextRole = input.role === "ADMIN" ? Role.ADMIN : Role.MEMBER;

  return prisma.workspaceMember.update({
    where: { id: target.id },
    data: { role: nextRole },
    select: {
      id: true,
      workspaceId: true,
      userId: true,
      role: true,
      joinedAt: true,
      updatedAt: true,
      user: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });
};

export const removeWorkspaceMember = async (
  workspaceId: string,
  workspaceMemberId: string,
  actorUserId: string,
) => {
  const { role: actorRole } = await getWorkspaceRole(workspaceId, actorUserId);

  if (actorRole !== Role.OWNER && actorRole !== Role.ADMIN) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "Only workspace owners or admins can remove members",
    );
  }

  const target = await prisma.workspaceMember.findFirst({
    where: {
      id: workspaceMemberId,
      workspaceId,
    },
    select: {
      id: true,
      userId: true,
      role: true,
      channelMemberships: {
        select: {
          channelId: true,
        },
      },
    },
  });

  if (!target) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Workspace member not found");
  }

  if (target.userId === actorUserId) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Use the leave workspace endpoint to remove yourself",
    );
  }

  if (target.role === Role.OWNER) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "Cannot remove the workspace owner",
    );
  }

  if (actorRole === Role.ADMIN && target.role === Role.ADMIN) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "Admins cannot remove other admins",
    );
  }

  const channelIds = target.channelMemberships.map((cm) => cm.channelId);

  await prisma.workspaceMember.delete({
    where: { id: target.id },
  });

  await Promise.allSettled(
    channelIds.map((channelId) =>
      removeStreamChannelMembers(channelId, [target.userId]),
    ),
  );

  return { workspaceId, workspaceMemberId: target.id };
};
