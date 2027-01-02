import type { WHEvent } from "@stream-io/node-sdk";
import { StatusCodes } from "http-status-codes";

import { prisma } from "../../core/config/db.js";
import { logger } from "../../core/config/logger.js";
import { streamClient } from "../../core/config/stream.js";
import {
  Prisma,
  SyncStatus,
  WebhookProvider,
  WebhookStatus,
} from "../../generated/prisma/client.js";
import ApiError from "../../shared/utils/ApiError.js";

const STREAM_CHANNEL_TYPE = "messaging";
const DEFAULT_TOKEN_VALIDITY_SECONDS = 60 * 60;
const WEBHOOK_LOCK_TIMEOUT_MS = 2 * 60 * 1000;
const MAX_WEBHOOK_ATTEMPTS = 5;
const RETRY_BASE_DELAY_MS = 30 * 1000;

export interface StreamUserPayload {
  id: string;
  name: string;
}

export interface StreamWebhookResult {
  handled: boolean;
  duplicate?: boolean;
  eventType: string;
}

const isPrismaErrorCode = (error: unknown, code: string): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

export const generateStreamToken = (userId: string): string =>
  streamClient.generateUserToken({
    user_id: userId,
    validity_in_seconds: DEFAULT_TOKEN_VALIDITY_SECONDS,
  });

export const syncStreamUser = async (
  user: StreamUserPayload,
): Promise<boolean> => {
  try {
    await streamClient.upsertUsers([
      {
        id: user.id,
        name: user.name,
      },
    ]);

    await prisma.user.update({
      where: { id: user.id },
      data: { streamSyncStatus: SyncStatus.SYNCED },
    });

    return true;
  } catch (error) {
    logger.error("Failed to sync user to Stream", {
      userId: user.id,
      error: error instanceof Error ? error.message : String(error),
    });

    await prisma.user
      .update({
        where: { id: user.id },
        data: { streamSyncStatus: SyncStatus.FAILED },
      })
      .catch(() => {});

    return false;
  }
};

export const syncStreamUsers = async (
  users: StreamUserPayload[],
): Promise<boolean> => {
  if (users.length === 0) {
    return true;
  }

  const uniqueUsers = Array.from(
    new Map(users.map((user) => [user.id, user])).values(),
  );
  const userIds = uniqueUsers.map((user) => user.id);

  try {
    await streamClient.upsertUsers(
      uniqueUsers.map((user) => ({
        id: user.id,
        name: user.name,
      })),
    );

    await prisma.user.updateMany({
      where: { id: { in: userIds } },
      data: { streamSyncStatus: SyncStatus.SYNCED },
    });

    return true;
  } catch (error) {
    logger.error("Failed to batch-sync users to Stream", {
      userCount: userIds.length,
      error: error instanceof Error ? error.message : String(error),
    });

    await prisma.user
      .updateMany({
        where: { id: { in: userIds } },
        data: { streamSyncStatus: SyncStatus.FAILED },
      })
      .catch(() => {});

    return false;
  }
};

export const deleteStreamUser = async (userId: string): Promise<boolean> => {
  try {
    await streamClient.deleteUsers({
      user_ids: [userId],
      user: "soft",
      messages: "soft",
    });
    return true;
  } catch (error) {
    logger.warn("Failed to delete user from Stream", {
      userId,
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
};

export const syncStreamChannel = async (channelId: string): Promise<boolean> => {
  const channel = await prisma.channel.findUnique({
    where: { id: channelId },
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
              user: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!channel) {
    return false;
  }

  const usersToSync: StreamUserPayload[] = channel.members.map(
    (member) => member.workspaceMember.user,
  );
  if (channel.createdBy) {
    usersToSync.push(channel.createdBy);
  }

  const memberUserIds = Array.from(
    new Set(channel.members.map((member) => member.workspaceMember.user.id)),
  );
  const channelMemberIds = channel.members.map((member) => member.id);

  try {
    if (usersToSync.length > 0) {
      await syncStreamUsers(usersToSync);
    }

    const streamChannel = streamClient.chat.channel(
      STREAM_CHANNEL_TYPE,
      channel.id,
    );

    const customData = {
      name: channel.name,
      description: channel.description,
      workspaceId: channel.workspaceId,
      visibility: channel.visibility,
      isDefault: channel.isDefault,
    };

    await streamChannel.getOrCreate({
      data: {
        ...(channel.createdById ? { created_by_id: channel.createdById } : {}),
        members: memberUserIds.map((user_id) => ({ user_id })),
        custom: customData,
      },
    });

    await streamChannel.update({
      data: {
        custom: customData,
      },
    });

    await prisma.channel.update({
      where: { id: channel.id },
      data: { syncStatus: SyncStatus.SYNCED },
    });

    if (channelMemberIds.length > 0) {
      await prisma.channelMember.updateMany({
        where: { id: { in: channelMemberIds } },
        data: { syncStatus: SyncStatus.SYNCED },
      });
    }

    return true;
  } catch (error) {
    logger.error("Failed to sync channel to Stream", {
      channelId: channel.id,
      error: error instanceof Error ? error.message : String(error),
    });

    await prisma.channel
      .update({
        where: { id: channel.id },
        data: { syncStatus: SyncStatus.FAILED },
      })
      .catch(() => {});

    if (channelMemberIds.length > 0) {
      await prisma.channelMember
        .updateMany({
          where: { id: { in: channelMemberIds } },
          data: { syncStatus: SyncStatus.FAILED },
        })
        .catch(() => {});
    }

    return false;
  }
};

export const deleteStreamChannel = async (
  channelId: string,
): Promise<boolean> => {
  try {
    await streamClient.chat
      .channel(STREAM_CHANNEL_TYPE, channelId)
      .delete({ hard_delete: true });
    return true;
  } catch (error) {
    logger.warn("Failed to delete channel from Stream", {
      channelId,
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
};

export const addStreamChannelMembers = async (
  channelId: string,
  userIds: string[],
): Promise<boolean> => {
  const uniqueUserIds = Array.from(new Set(userIds));
  if (uniqueUserIds.length === 0) {
    return true;
  }

  try {
    const users = await prisma.user.findMany({
      where: { id: { in: uniqueUserIds } },
      select: { id: true, name: true },
    });

    if (users.length > 0) {
      await syncStreamUsers(users);
    }

    await streamClient.chat.channel(STREAM_CHANNEL_TYPE, channelId).update({
      add_members: uniqueUserIds.map((user_id) => ({ user_id })),
    });

    await prisma.channelMember.updateMany({
      where: {
        channelId,
        workspaceMember: {
          userId: { in: uniqueUserIds },
        },
      },
      data: { syncStatus: SyncStatus.SYNCED },
    });

    return true;
  } catch (error) {
    logger.error("Failed to add members to Stream channel", {
      channelId,
      userIds: uniqueUserIds,
      error: error instanceof Error ? error.message : String(error),
    });

    await prisma.channelMember
      .updateMany({
        where: {
          channelId,
          workspaceMember: {
            userId: { in: uniqueUserIds },
          },
        },
        data: { syncStatus: SyncStatus.FAILED },
      })
      .catch(() => {});

    return false;
  }
};

export const removeStreamChannelMembers = async (
  channelId: string,
  userIds: string[],
): Promise<boolean> => {
  const uniqueUserIds = Array.from(new Set(userIds));
  if (uniqueUserIds.length === 0) {
    return true;
  }

  try {
    await streamClient.chat.channel(STREAM_CHANNEL_TYPE, channelId).update({
      remove_members: uniqueUserIds,
    });
    return true;
  } catch (error) {
    logger.warn("Failed to remove members from Stream channel", {
      channelId,
      userIds: uniqueUserIds,
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
};

const claimStreamWebhookEvent = async (
  eventId: string,
  event: WHEvent,
): Promise<
  | { claimed: true; id: string; attemptCount: number }
  | { claimed: false; duplicate: boolean }
> => {
  const now = new Date();
  const payload = event as unknown as Prisma.InputJsonValue;

  try {
    const created = await prisma.webhookEvent.create({
      data: {
        provider: WebhookProvider.STREAM,
        eventId,
        eventType: event.type,
        payload,
        status: WebhookStatus.PROCESSING,
        attemptCount: 1,
        lockedAt: now,
      },
      select: { id: true, attemptCount: true },
    });

    return { claimed: true, id: created.id, attemptCount: created.attemptCount };
  } catch (error) {
    if (!isPrismaErrorCode(error, "P2002")) {
      throw error;
    }
  }

  const existing = await prisma.webhookEvent.findUnique({
    where: {
      provider_eventId: {
        provider: WebhookProvider.STREAM,
        eventId,
      },
    },
  });

  if (!existing) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      "Webhook event state changed concurrently; retry delivery",
    );
  }

  if (
    existing.status === WebhookStatus.PROCESSED ||
    existing.status === WebhookStatus.DEAD_LETTER
  ) {
    return { claimed: false, duplicate: true };
  }

  const staleBefore = new Date(now.getTime() - WEBHOOK_LOCK_TIMEOUT_MS);

  const reclaimed = await prisma.webhookEvent.updateMany({
    where: {
      id: existing.id,
      OR: [
        { status: { in: [WebhookStatus.RECEIVED, WebhookStatus.FAILED] } },
        {
          status: WebhookStatus.PROCESSING,
          OR: [{ lockedAt: null }, { lockedAt: { lt: staleBefore } }],
        },
      ],
    },
    data: {
      status: WebhookStatus.PROCESSING,
      attemptCount: { increment: 1 },
      lockedAt: now,
      errorMessage: null,
      nextRetryAt: null,
    },
  });

  if (reclaimed.count === 0) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      "Webhook event is already being processed",
    );
  }

  const updated = await prisma.webhookEvent.findUniqueOrThrow({
    where: { id: existing.id },
    select: { id: true, attemptCount: true },
  });

  return { claimed: true, id: updated.id, attemptCount: updated.attemptCount };
};

export const processStreamWebhookEvent = async (
  eventId: string,
  event: WHEvent,
): Promise<StreamWebhookResult> => {
  const claim = await claimStreamWebhookEvent(eventId, event);
  if (!claim.claimed) {
    return {
      handled: false,
      duplicate: claim.duplicate,
      eventType: event.type,
    };
  }

  try {
    await prisma.webhookEvent.update({
      where: { id: claim.id },
      data: {
        status: WebhookStatus.PROCESSED,
        processedAt: new Date(),
        lockedAt: null,
        nextRetryAt: null,
        errorMessage: null,
      },
    });

    logger.info("Processed Stream webhook event", {
      eventId,
      eventType: event.type,
    });

    return { handled: true, eventType: event.type };
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message.slice(0, 1000) : "Unknown error";
    const isDeadLetter = claim.attemptCount >= MAX_WEBHOOK_ATTEMPTS;
    const retryDelayMs =
      RETRY_BASE_DELAY_MS * Math.pow(2, claim.attemptCount - 1);

    await prisma.webhookEvent.update({
      where: { id: claim.id },
      data: {
        status: isDeadLetter ? WebhookStatus.DEAD_LETTER : WebhookStatus.FAILED,
        errorMessage,
        lockedAt: null,
        nextRetryAt: isDeadLetter ? null : new Date(Date.now() + retryDelayMs),
      },
    });

    throw error;
  }
};
