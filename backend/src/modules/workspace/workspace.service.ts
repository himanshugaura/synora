import { StatusCodes } from "http-status-codes";

import { prisma } from "../../core/config/db.js";
import { Role } from "../../generated/prisma/client.js";
import ApiError from "../../shared/utils/ApiError.js";
import {
  deleteStreamChannel,
  removeStreamChannelMembers,
} from "../stream/stream.service.js";
import type {
  CreateWorkspaceInput,
  PreviousOwnerAction,
  UpdateWorkspaceInput,
  WorkspaceScope,
} from "./workspace.validation.js";

const workspaceListInclude = (userId: string) => ({
  createdBy: {
    select: {
      id: true,
      name: true,
    },
  },
  members: {
    where: { userId },
    select: {
      id: true,
      role: true,
      joinedAt: true,
    },
  },
  _count: {
    select: {
      members: true,
      channels: true,
    },
  },
});

export const addWorkspace = async (
  input: CreateWorkspaceInput,
  userId: string,
) => {
  const existing = await prisma.workspace.findFirst({
    where: {
      name: input.name,
      createdById: userId,
    },
  });

  if (existing) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      "You already have a workspace with this name",
    );
  }

  return prisma.$transaction(async (tx) => {
    const workspace = await tx.workspace.create({
      data: {
        name: input.name,
        description: input.description,
        createdById: userId,
        members: {
          create: {
            userId,
            role: Role.OWNER,
          },
        },
      },
      include: workspaceListInclude(userId),
    });

    const { members, ...rest } = workspace;
    return {
      ...rest,
      myRole: members[0]?.role ?? Role.OWNER,
    };
  });
};

export const getCreatedWorkspaces = async (userId: string) => {
  const workspaces = await prisma.workspace.findMany({
    where: {
      createdById: userId,
    },
    include: workspaceListInclude(userId),
    orderBy: { createdAt: "desc" },
  });

  return workspaces.map(({ members, ...rest }) => ({
    ...rest,
    myRole: members[0]?.role ?? Role.OWNER,
  }));
};

export const getJoinedWorkspaces = async (userId: string) => {
  const workspaces = await prisma.workspace.findMany({
    where: {
      members: {
        some: {
          userId,
        },
      },
      createdById: {
        not: userId,
      },
    },
    include: workspaceListInclude(userId),
    orderBy: { createdAt: "desc" },
  });

  return workspaces.map(({ members, ...rest }) => ({
    ...rest,
    myRole: members[0]?.role ?? null,
  }));
};

export const getUserWorkspaces = async (
  userId: string,
  scope: WorkspaceScope = "all",
) => {
  if (scope === "created") {
    return getCreatedWorkspaces(userId);
  }

  if (scope === "joined") {
    return getJoinedWorkspaces(userId);
  }

  const workspaces = await prisma.workspace.findMany({
    where: {
      OR: [
        { createdById: userId },
        {
          members: {
            some: {
              userId,
            },
          },
        },
      ],
    },
    include: workspaceListInclude(userId),
    orderBy: { createdAt: "desc" },
  });

  return workspaces.map(({ members, ...rest }) => ({
    ...rest,
    myRole:
      members[0]?.role ?? (rest.createdById === userId ? Role.OWNER : null),
  }));
};

export const getWorkspaceDetails = async (
  workspaceId: string,
  userId: string,
) => {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    include: {
      createdBy: {
        select: {
          id: true,
          name: true,
        },
      },
      members: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              clerkId: true,
            },
          },
        },
        orderBy: { joinedAt: "asc" },
      },
      _count: {
        select: {
          members: true,
          channels: true,
          invites: true,
        },
      },
    },
  });

  if (!workspace) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Workspace not found");
  }

  const membership = workspace.members.find((member) => member.userId === userId);
  const isOwner = workspace.createdById === userId;

  if (!membership && !isOwner) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "You are not a member of this workspace",
    );
  }

  return {
    ...workspace,
    myRole: membership?.role ?? Role.OWNER,
  };
};

export const updateWorkspaceById = async (
  workspaceId: string,
  input: UpdateWorkspaceInput,
  userId: string,
) => {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    include: {
      members: {
        where: { userId },
        select: { role: true },
      },
    },
  });

  if (!workspace) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Workspace not found");
  }

  const role = workspace.members[0]?.role;
  const canUpdate =
    workspace.createdById === userId ||
    role === Role.OWNER ||
    role === Role.ADMIN;

  if (!canUpdate) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "Only workspace owners or admins can update this workspace",
    );
  }

  if (input.name && input.name !== workspace.name) {
    const duplicate = await prisma.workspace.findFirst({
      where: {
        name: input.name,
        createdById: workspace.createdById,
        id: { not: workspaceId },
      },
    });

    if (duplicate) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        "A workspace with this name already exists for the owner",
      );
    }
  }

  const updated = await prisma.workspace.update({
    where: { id: workspaceId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
    },
    include: workspaceListInclude(userId),
  });

  const { members, ...rest } = updated;
  return {
    ...rest,
    myRole:
      members[0]?.role ?? (rest.createdById === userId ? Role.OWNER : null),
  };
};

export const deleteWorkspaceById = async (
  workspaceId: string,
  userId: string,
) => {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    include: {
      members: {
        where: { userId },
        select: { role: true },
      },
      channels: {
        select: { id: true },
      },
    },
  });

  if (!workspace) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Workspace not found");
  }

  const isOwner =
    workspace.createdById === userId ||
    workspace.members[0]?.role === Role.OWNER;

  if (!isOwner) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "Only the workspace owner can delete this workspace",
    );
  }

  const channelIds = workspace.channels.map((channel) => channel.id);

  await prisma.workspace.delete({
    where: { id: workspaceId },
  });

  await Promise.allSettled(
    channelIds.map((channelId) => deleteStreamChannel(channelId)),
  );

  return { id: workspaceId };
};

export const transferWorkspaceOwnership = async (
  workspaceId: string,
  currentOwnerId: string,
  newOwnerId: string,
  previousOwnerAction: PreviousOwnerAction,
) => {
  if (newOwnerId === currentOwnerId) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "You are already the owner of this workspace",
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    const workspace = await tx.workspace.findUnique({
      where: { id: workspaceId },
    });

    if (!workspace) {
      throw new ApiError(StatusCodes.NOT_FOUND, "Workspace not found");
    }

    const currentOwnerMembership = await tx.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: currentOwnerId,
        },
      },
      include: {
        channelMemberships: {
          select: { channelId: true },
        },
      },
    });

    const isOwner =
      workspace.createdById === currentOwnerId ||
      currentOwnerMembership?.role === Role.OWNER;

    if (!isOwner) {
      throw new ApiError(
        StatusCodes.FORBIDDEN,
        "Only the current workspace owner can transfer ownership",
      );
    }

    const targetMembership = await tx.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: newOwnerId,
        },
      },
    });

    if (!targetMembership) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        "The new owner must already be a member of this workspace",
      );
    }

    const duplicateNameForNewOwner = await tx.workspace.findFirst({
      where: {
        name: workspace.name,
        createdById: newOwnerId,
        id: { not: workspaceId },
      },
    });

    if (duplicateNameForNewOwner) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        "The target owner already has a workspace with this name",
      );
    }

    const updatedWorkspace = await tx.workspace.update({
      where: { id: workspaceId },
      data: {
        createdById: newOwnerId,
      },
      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
          },
        },
        _count: {
          select: {
            members: true,
            channels: true,
          },
        },
      },
    });

    await tx.workspaceMember.update({
      where: { id: targetMembership.id },
      data: { role: Role.OWNER },
    });

    let previousOwnerRole: Role | null = null;
    let removedChannelIds: string[] = [];

    if (previousOwnerAction === "LEAVE") {
      if (currentOwnerMembership) {
        removedChannelIds = currentOwnerMembership.channelMemberships.map(
          (cm) => cm.channelId,
        );
        await tx.workspaceMember.delete({
          where: { id: currentOwnerMembership.id },
        });
      }
    } else {
      previousOwnerRole =
        previousOwnerAction === "ADMIN" ? Role.ADMIN : Role.MEMBER;

      await tx.workspaceMember.upsert({
        where: {
          workspaceId_userId: {
            workspaceId,
            userId: currentOwnerId,
          },
        },
        create: {
          workspaceId,
          userId: currentOwnerId,
          role: previousOwnerRole,
        },
        update: {
          role: previousOwnerRole,
        },
      });
    }

    return {
      workspace: updatedWorkspace,
      newOwnerId,
      previousOwnerAction,
      previousOwnerRole,
      removedChannelIds,
    };
  });

  if (result.removedChannelIds.length > 0) {
    await Promise.allSettled(
      result.removedChannelIds.map((channelId) =>
        removeStreamChannelMembers(channelId, [currentOwnerId]),
      ),
    );
  }

  return {
    workspace: result.workspace,
    newOwnerId: result.newOwnerId,
    previousOwnerAction: result.previousOwnerAction,
    previousOwnerRole: result.previousOwnerRole,
  };
};

export const leaveWorkspaceById = async (
  workspaceId: string,
  userId: string,
) => {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: {
      id: true,
      createdById: true,
    },
  });

  if (!workspace) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Workspace not found");
  }

  const membership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId,
        userId,
      },
    },
    include: {
      channelMemberships: {
        select: { channelId: true },
      },
    },
  });

  const isOwner =
    workspace.createdById === userId || membership?.role === Role.OWNER;

  if (isOwner) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Transfer ownership or delete the workspace before leaving",
    );
  }

  if (!membership) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      "You are not a member of this workspace",
    );
  }

  const channelIds = membership.channelMemberships.map((cm) => cm.channelId);

  await prisma.workspaceMember.delete({
    where: { id: membership.id },
  });

  await Promise.allSettled(
    channelIds.map((channelId) =>
      removeStreamChannelMembers(channelId, [userId]),
    ),
  );

  return { workspaceId };
};
