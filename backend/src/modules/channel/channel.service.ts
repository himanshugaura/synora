import { StatusCodes } from "http-status-codes";

import { prisma } from "../../core/config/db.js";
import {
  ChannelVisibility,
  Prisma,
  Role,
  SyncStatus,
} from "../../generated/prisma/client.js";
import ApiError from "../../shared/utils/ApiError.js";
import {
  addStreamChannelMembers,
  deleteStreamChannel,
  removeStreamChannelMembers,
  syncStreamChannel,
} from "../stream/stream.service.js";
import type {
  CreateChannelInput,
  UpdateChannelInput,
} from "./channel.validation.js";

const isPrismaErrorCode = (error: unknown, code: string): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

const isAdminRole = (role: Role): boolean =>
  role === Role.OWNER || role === Role.ADMIN;

const getWorkspaceAccess = async (workspaceId: string, userId: string) => {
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

const requireWorkspaceAdmin = async (workspaceId: string, userId: string) => {
  const access = await getWorkspaceAccess(workspaceId, userId);

  if (!isAdminRole(access.role)) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "Only workspace owners or admins can perform this action",
    );
  }

  return access;
};

const getChannelInWorkspace = async (workspaceId: string, channelId: string) => {
  const channel = await prisma.channel.findFirst({
    where: {
      id: channelId,
      workspaceId,
    },
  });

  if (!channel) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Channel not found");
  }

  return channel;
};

export const addChannel = async (
  workspaceId: string,
  input: CreateChannelInput,
  userId: string,
) => {
  const { membership } = await requireWorkspaceAdmin(workspaceId, userId);
  const normalizedName = input.name.trim().toLowerCase();

  const existingChannel = await prisma.channel.findUnique({
    where: {
      workspaceId_name: {
        workspaceId,
        name: normalizedName,
      },
    },
    select: { id: true },
  });

  if (existingChannel) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      "A channel with this name already exists in this workspace",
    );
  }

  try {
    const createdChannel = await prisma.$transaction(async (tx) => {
      const channel = await tx.channel.create({
        data: {
          workspaceId,
          name: normalizedName,
          description: input.description ?? null,
          visibility: input.visibility,
          isDefault: input.isDefault,
          syncStatus: SyncStatus.PENDING,
          createdById: userId,
        },
        include: {
          createdBy: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });

      let memberCount = 0;

      if (input.isDefault) {
        const workspaceMembers = await tx.workspaceMember.findMany({
          where: { workspaceId },
          select: { id: true },
        });

        if (workspaceMembers.length > 0) {
          const result = await tx.channelMember.createMany({
            data: workspaceMembers.map((member) => ({
              channelId: channel.id,
              workspaceMemberId: member.id,
              syncStatus: SyncStatus.PENDING,
            })),
            skipDuplicates: true,
          });
          memberCount = result.count;
        }
      } else if (membership) {
        await tx.channelMember.create({
          data: {
            channelId: channel.id,
            workspaceMemberId: membership.id,
            syncStatus: SyncStatus.PENDING,
          },
        });
        memberCount = 1;
      }

      return {
        ...channel,
        _count: {
          members: memberCount,
        },
      };
    });

    const synced = await syncStreamChannel(createdChannel.id);

    return {
      ...createdChannel,
      syncStatus: synced ? SyncStatus.SYNCED : SyncStatus.FAILED,
    };
  } catch (error) {
    if (isPrismaErrorCode(error, "P2002")) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        "A channel with this name already exists in this workspace",
      );
    }

    throw error;
  }
};

export const getWorkspaceChannels = async (
  workspaceId: string,
  userId: string,
  visibility?: ChannelVisibility,
) => {
  const { membership, role } = await getWorkspaceAccess(workspaceId, userId);

  const channels = await prisma.channel.findMany({
    where: {
      workspaceId,
      ...(visibility ? { visibility } : {}),
      ...(!isAdminRole(role)
        ? {
            OR: [
              { visibility: ChannelVisibility.PUBLIC },
              ...(membership
                ? [
                    {
                      members: {
                        some: {
                          workspaceMemberId: membership.id,
                        },
                      },
                    },
                  ]
                : []),
            ],
          }
        : {}),
    },
    include: {
      createdBy: {
        select: {
          id: true,
          name: true,
        },
      },
      members: membership
        ? {
            where: { workspaceMemberId: membership.id },
            select: { id: true },
          }
        : false,
      _count: {
        select: {
          members: true,
        },
      },
    },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });

  return channels.map(({ members, ...rest }) => ({
    ...rest,
    isMember: Array.isArray(members) && members.length > 0,
  }));
};

export const getChannelDetails = async (
  workspaceId: string,
  channelId: string,
  userId: string,
) => {
  const { membership, role } = await getWorkspaceAccess(workspaceId, userId);

  const channel = await prisma.channel.findFirst({
    where: {
      id: channelId,
      workspaceId,
    },
    include: {
      createdBy: {
        select: {
          id: true,
          name: true,
        },
      },
      members: {
        include: {
          workspaceMember: {
            select: {
              id: true,
              role: true,
              user: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
        orderBy: { joinedAt: "asc" },
      },
      _count: {
        select: {
          members: true,
        },
      },
    },
  });

  if (!channel) {
    throw new ApiError(StatusCodes.NOT_FOUND, "Channel not found");
  }

  const isMember = membership
    ? channel.members.some((item) => item.workspaceMemberId === membership.id)
    : false;

  if (
    channel.visibility === ChannelVisibility.PRIVATE &&
    !isMember &&
    !isAdminRole(role)
  ) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "You do not have access to this private channel",
    );
  }

  return {
    ...channel,
    isMember,
  };
};

export const updateChannelById = async (
  workspaceId: string,
  channelId: string,
  input: UpdateChannelInput,
  userId: string,
) => {
  await requireWorkspaceAdmin(workspaceId, userId);
  const channel = await getChannelInWorkspace(workspaceId, channelId);

  const normalizedName =
    input.name !== undefined ? input.name.trim().toLowerCase() : undefined;

  if (normalizedName && normalizedName !== channel.name) {
    const duplicate = await prisma.channel.findUnique({
      where: {
        workspaceId_name: {
          workspaceId,
          name: normalizedName,
        },
      },
      select: { id: true },
    });

    if (duplicate) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        "A channel with this name already exists in this workspace",
      );
    }
  }

  const data: Prisma.ChannelUpdateInput = {
    ...(normalizedName !== undefined ? { name: normalizedName } : {}),
    ...(input.description !== undefined
      ? { description: input.description }
      : {}),
    ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
    ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
    syncStatus: SyncStatus.PENDING,
  };

  const shouldBackfillDefaultMembers =
    input.isDefault === true && !channel.isDefault;

  try {
    const updatedChannel = !shouldBackfillDefaultMembers
      ? await prisma.channel.update({
          where: { id: channel.id },
          data,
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
              },
            },
          },
        })
      : await prisma.$transaction(async (tx) => {
          await tx.channel.update({
            where: { id: channel.id },
            data,
          });

          const workspaceMembers = await tx.workspaceMember.findMany({
            where: { workspaceId },
            select: { id: true },
          });

          if (workspaceMembers.length > 0) {
            await tx.channelMember.createMany({
              data: workspaceMembers.map((member) => ({
                channelId: channel.id,
                workspaceMemberId: member.id,
                syncStatus: SyncStatus.PENDING,
              })),
              skipDuplicates: true,
            });
          }

          return tx.channel.findUniqueOrThrow({
            where: { id: channel.id },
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
                },
              },
            },
          });
        });

    const synced = await syncStreamChannel(updatedChannel.id);

    return {
      ...updatedChannel,
      syncStatus: synced ? SyncStatus.SYNCED : SyncStatus.FAILED,
    };
  } catch (error) {
    if (isPrismaErrorCode(error, "P2002")) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        "A channel with this name already exists in this workspace",
      );
    }

    throw error;
  }
};

export const deleteChannelById = async (
  workspaceId: string,
  channelId: string,
  userId: string,
) => {
  await requireWorkspaceAdmin(workspaceId, userId);
  const channel = await getChannelInWorkspace(workspaceId, channelId);

  if (channel.isDefault) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Cannot delete a default channel. Unset default first.",
    );
  }

  await prisma.channel.delete({
    where: { id: channel.id },
  });

  await deleteStreamChannel(channel.id);

  return { id: channel.id };
};

export const addChannelMember = async (
  workspaceId: string,
  channelId: string,
  workspaceMemberId: string,
  userId: string,
) => {
  await requireWorkspaceAdmin(workspaceId, userId);
  await getChannelInWorkspace(workspaceId, channelId);

  const targetMember = await prisma.workspaceMember.findFirst({
    where: {
      id: workspaceMemberId,
      workspaceId,
    },
    select: { id: true, userId: true },
  });

  if (!targetMember) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      "Workspace member not found in this workspace",
    );
  }

  try {
    const channelMember = await prisma.channelMember.create({
      data: {
        channelId,
        workspaceMemberId: targetMember.id,
        syncStatus: SyncStatus.PENDING,
      },
      include: {
        workspaceMember: {
          select: {
            id: true,
            role: true,
            user: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });

    const synced = await addStreamChannelMembers(channelId, [
      targetMember.userId,
    ]);

    return {
      ...channelMember,
      syncStatus: synced ? SyncStatus.SYNCED : SyncStatus.FAILED,
    };
  } catch (error) {
    if (isPrismaErrorCode(error, "P2002")) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        "This member is already part of the channel",
      );
    }

    throw error;
  }
};

export const removeChannelMember = async (
  workspaceId: string,
  channelId: string,
  workspaceMemberId: string,
  userId: string,
) => {
  await requireWorkspaceAdmin(workspaceId, userId);
  const channel = await getChannelInWorkspace(workspaceId, channelId);

  if (channel.isDefault) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "Cannot remove members from a default channel",
    );
  }

  const existingMember = await prisma.channelMember.findUnique({
    where: {
      channelId_workspaceMemberId: {
        channelId,
        workspaceMemberId,
      },
    },
    select: {
      id: true,
      workspaceMember: {
        select: { userId: true },
      },
    },
  });

  if (!existingMember) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      "Member is not part of this channel",
    );
  }

  await prisma.channelMember.delete({
    where: { id: existingMember.id },
  });

  await removeStreamChannelMembers(channelId, [
    existingMember.workspaceMember.userId,
  ]);

  return { channelId, workspaceMemberId };
};

export const joinChannelById = async (
  workspaceId: string,
  channelId: string,
  userId: string,
) => {
  const { membership } = await getWorkspaceAccess(workspaceId, userId);

  if (!membership) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "You must be a workspace member to join channels",
    );
  }

  const channel = await getChannelInWorkspace(workspaceId, channelId);

  if (channel.visibility === ChannelVisibility.PRIVATE) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      "Only workspace owners or admins can add members to a private channel",
    );
  }

  try {
    const channelMember = await prisma.channelMember.create({
      data: {
        channelId,
        workspaceMemberId: membership.id,
        syncStatus: SyncStatus.PENDING,
      },
    });

    const synced = await addStreamChannelMembers(channelId, [userId]);

    return {
      ...channelMember,
      syncStatus: synced ? SyncStatus.SYNCED : SyncStatus.FAILED,
    };
  } catch (error) {
    if (isPrismaErrorCode(error, "P2002")) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        "You are already a member of this channel",
      );
    }

    throw error;
  }
};

export const leaveChannelById = async (
  workspaceId: string,
  channelId: string,
  userId: string,
) => {
  const { membership } = await getWorkspaceAccess(workspaceId, userId);

  if (!membership) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      "You are not a member of this channel",
    );
  }

  const channel = await getChannelInWorkspace(workspaceId, channelId);

  if (channel.isDefault) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      "You cannot leave a default channel",
    );
  }

  const existingMember = await prisma.channelMember.findUnique({
    where: {
      channelId_workspaceMemberId: {
        channelId,
        workspaceMemberId: membership.id,
      },
    },
    select: { id: true },
  });

  if (!existingMember) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      "You are not a member of this channel",
    );
  }

  await prisma.channelMember.delete({
    where: { id: existingMember.id },
  });

  await removeStreamChannelMembers(channelId, [userId]);

  return { channelId };
};

export const resyncChannelToStream = async (
  workspaceId: string,
  channelId: string,
  userId: string,
) => {
  await requireWorkspaceAdmin(workspaceId, userId);
  await getChannelInWorkspace(workspaceId, channelId);

  const synced = await syncStreamChannel(channelId);

  if (!synced) {
    throw new ApiError(
      StatusCodes.BAD_GATEWAY,
      "Failed to sync channel to Stream Chat",
    );
  }

  return { channelId, syncStatus: SyncStatus.SYNCED };
};
