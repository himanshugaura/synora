import { clerkClient } from "@clerk/express";
import type { WebhookEvent } from "@clerk/express/webhooks";
import { StatusCodes } from "http-status-codes";

import { prisma } from "../../core/config/db.js";
import { logger } from "../../core/config/logger.js";
import {
  Prisma,
  SyncStatus,
  WebhookProvider,
  WebhookStatus,
  type User,
} from "../../generated/prisma/client.js";
import ApiError from "../../shared/utils/ApiError.js";
import { deleteStreamUser, syncStreamUser } from "../stream/stream.service.js";

const WEBHOOK_LOCK_TIMEOUT_MS = 2 * 60 * 1000;
const MAX_WEBHOOK_ATTEMPTS = 5;
const RETRY_BASE_DELAY_MS = 30 * 1000;

const SUPPORTED_USER_EVENTS = new Set<WebhookEvent["type"]>([
  "user.created",
  "user.updated",
  "user.deleted",
]);

export interface ClerkWebhookResult {
  handled: boolean;
  duplicate?: boolean;
  ignored?: boolean;
  eventType: string;
}

export interface LazySyncResult {
  user: User;
  synced: boolean;
}

const formatDisplayName = (
  firstName?: string | null,
  lastName?: string | null,
  username?: string | null,
  email?: string | null,
): string => {
  const fullName = [firstName, lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");

  if (fullName) return fullName;
  if (username?.trim()) return username.trim();
  if (email?.trim()) return email.trim().split("@")[0] || email.trim();
  return "User";
};

type ClerkUserWebhookData = Extract<
  WebhookEvent,
  { type: "user.created" | "user.updated" }
>["data"];

const extractWebhookUserName = (data: ClerkUserWebhookData): string => {
  const primaryEmail =
    data.email_addresses.find((email) => email.id === data.primary_email_address_id)
      ?.email_address ??
    data.email_addresses[0]?.email_address ??
    null;

  return formatDisplayName(
    data.first_name,
    data.last_name,
    data.username,
    primaryEmail,
  );
};

const extractSdkUserName = (
  user: Awaited<ReturnType<typeof clerkClient.users.getUser>>,
): string => {
  const primaryEmail =
    user.emailAddresses.find((email) => email.id === user.primaryEmailAddressId)
      ?.emailAddress ??
    user.emailAddresses[0]?.emailAddress ??
    null;

  return formatDisplayName(
    user.firstName,
    user.lastName,
    user.username,
    primaryEmail,
  );
};

const isPrismaErrorCode = (error: unknown, code: string): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

const getClerkErrorStatus = (error: unknown): number | undefined => {
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = (error as { status: unknown }).status;
    return typeof status === "number" ? status : undefined;
  }
  return undefined;
};

const fetchClerkUserName = async (clerkId: string): Promise<string> => {
  try {
    const clerkUser = await clerkClient.users.getUser(clerkId);
    return extractSdkUserName(clerkUser);
  } catch (error) {
    if (getClerkErrorStatus(error) === 404) {
      throw new ApiError(StatusCodes.NOT_FOUND, "User not found in Clerk");
    }
    throw error;
  }
};

const upsertClerkUser = async (clerkId: string, name: string): Promise<User> => {
  const existing = await prisma.user.findUnique({ where: { clerkId } });

  if (!existing) {
    const created = await prisma.user.upsert({
      where: { clerkId },
      create: {
        clerkId,
        name,
        streamSyncStatus: SyncStatus.PENDING,
      },
      update: {},
    });

    if (created.name === name) {
      await syncStreamUser({ id: created.id, name: created.name });
      return created;
    }

    const updated = await prisma.user.update({
      where: { clerkId },
      data: {
        name,
        streamSyncStatus: SyncStatus.PENDING,
      },
    });
    await syncStreamUser({ id: updated.id, name: updated.name });
    return updated;
  }

  if (existing.name === name) {
    return existing;
  }

  const updated = await prisma.user.update({
    where: { clerkId },
    data: {
      name,
      streamSyncStatus: SyncStatus.PENDING,
    },
  });
  await syncStreamUser({ id: updated.id, name: updated.name });
  return updated;
};

const deleteClerkUser = async (clerkId: string): Promise<void> => {
  const existing = await prisma.user.findUnique({ where: { clerkId } });

  if (!existing) {
    logger.info("Received user.deleted for unknown clerkId; skipping", { clerkId });
    return;
  }

  try {
    await prisma.user.delete({ where: { clerkId } });
    await deleteStreamUser(existing.id);
  } catch (error) {
    if (isPrismaErrorCode(error, "P2025")) {
      return;
    }

    if (isPrismaErrorCode(error, "P2003")) {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          clerkId: `deleted_${existing.id}`,
          name: "Deleted User",
          streamSyncStatus: SyncStatus.PENDING,
        },
      });
      await syncStreamUser({ id: existing.id, name: "Deleted User" });
      logger.warn("Clerk user has dependent records; anonymized instead of deleting", {
        userId: existing.id,
        clerkId,
      });
      return;
    }

    throw error;
  }
};

const applyClerkUserEvent = async (event: WebhookEvent): Promise<void> => {
  switch (event.type) {
    case "user.created":
    case "user.updated": {
      const name = extractWebhookUserName(event.data);
      await upsertClerkUser(event.data.id, name);
      return;
    }

    case "user.deleted": {
      const clerkId = event.data.id;
      if (!clerkId) {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          "Missing user id in Clerk user.deleted event",
        );
      }
      await deleteClerkUser(clerkId);
      return;
    }

    default:
      return;
  }
};

const claimWebhookEvent = async (
  eventId: string,
  event: WebhookEvent,
): Promise<{ claimed: true; id: string; attemptCount: number } | { claimed: false; duplicate: boolean }> => {
  const now = new Date();
  const payload = event as unknown as Prisma.InputJsonValue;

  try {
    const created = await prisma.webhookEvent.create({
      data: {
        provider: WebhookProvider.CLERK,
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
        provider: WebhookProvider.CLERK,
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

  if (existing.status === WebhookStatus.PROCESSED) {
    return { claimed: false, duplicate: true };
  }

  if (existing.status === WebhookStatus.DEAD_LETTER) {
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

export const processClerkWebhookEvent = async (
  eventId: string,
  event: WebhookEvent,
): Promise<ClerkWebhookResult> => {
  if (!SUPPORTED_USER_EVENTS.has(event.type)) {
    return { handled: false, ignored: true, eventType: event.type };
  }

  const claim = await claimWebhookEvent(eventId, event);
  if (!claim.claimed) {
    return { handled: false, duplicate: claim.duplicate, eventType: event.type };
  }

  try {
    await applyClerkUserEvent(event);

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

    logger.info("Processed Clerk webhook event", {
      eventId,
      eventType: event.type,
    });

    return { handled: true, eventType: event.type };
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message.slice(0, 1000) : "Unknown error";
    const isDeadLetter = claim.attemptCount >= MAX_WEBHOOK_ATTEMPTS;
    const retryDelayMs = RETRY_BASE_DELAY_MS * Math.pow(2, claim.attemptCount - 1);

    await prisma.webhookEvent.update({
      where: { id: claim.id },
      data: {
        status: isDeadLetter ? WebhookStatus.DEAD_LETTER : WebhookStatus.FAILED,
        errorMessage,
        lockedAt: null,
        nextRetryAt: isDeadLetter ? null : new Date(Date.now() + retryDelayMs),
      },
    });

    logger.error("Failed to process Clerk webhook event", {
      eventId,
      eventType: event.type,
      attemptCount: claim.attemptCount,
      status: isDeadLetter ? WebhookStatus.DEAD_LETTER : WebhookStatus.FAILED,
      error: errorMessage,
    });

    throw error;
  }
};

export const ensureUserSynced = async (clerkId: string): Promise<LazySyncResult> => {
  const existing = await prisma.user.findUnique({ where: { clerkId } });

  if (existing) {
    return { user: existing, synced: false };
  }

  const name = await fetchClerkUserName(clerkId);

  const user = await prisma.user.upsert({
    where: { clerkId },
    create: {
      clerkId,
      name,
      streamSyncStatus: SyncStatus.PENDING,
    },
    update: {},
  });

  await syncStreamUser({ id: user.id, name: user.name });

  logger.info("Lazy-synced Clerk user into database", {
    userId: user.id,
    clerkId,
  });

  return { user, synced: true };
};

export const syncUserFromClerk = async (clerkId: string): Promise<User> => {
  const name = await fetchClerkUserName(clerkId);
  const user = await upsertClerkUser(clerkId, name);

  logger.info("Synced Clerk user profile into database", {
    userId: user.id,
    clerkId,
  });

  return user;
};
