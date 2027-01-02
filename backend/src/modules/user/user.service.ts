import { clerkClient } from "@clerk/express";
import { StatusCodes } from "http-status-codes";

import { prisma } from "../../core/config/db.js";
import { logger } from "../../core/config/logger.js";
import { SyncStatus } from "../../generated/prisma/client.js";
import ApiError from "../../shared/utils/ApiError.js";
import { syncStreamUser } from "../stream/stream.service.js";

const publicUserSelect = {
  id: true,
  name: true,
  createdAt: true,
};

type ClerkUser = Awaited<
  ReturnType<typeof clerkClient.users.getUserList>
>["data"][number];

const getPrimaryEmail = (user: ClerkUser): string | null =>
  user.emailAddresses.find((email) => email.id === user.primaryEmailAddressId)
    ?.emailAddress ??
  user.emailAddresses[0]?.emailAddress ??
  null;

const formatClerkName = (user: ClerkUser): string => {
  const fullName = [user.firstName, user.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");

  if (fullName) return fullName;
  if (user.username?.trim()) return user.username.trim();
  const email = getPrimaryEmail(user);
  if (email) return email.split("@")[0] || email;
  return "User";
};

export interface UserSearchResult {
  id: string;
  name: string;
  email: string | null;
  createdAt: Date;
}

export const searchUsers = async (
  search: string | undefined,
  limit: number,
  excludeUserId: string,
): Promise<UserSearchResult[]> => {
  const trimmed = search?.trim();

  if (!trimmed) {
    const users = await prisma.user.findMany({
      where: {
        id: { not: excludeUserId },
        NOT: { clerkId: { startsWith: "deleted_" } },
      },
      select: publicUserSelect,
      orderBy: { name: "asc" },
      take: limit,
    });

    return users.map((user) => ({ ...user, email: null }));
  }

  const [dbUsers, clerkUsers] = await Promise.all([
    prisma.user.findMany({
      where: {
        id: { not: excludeUserId },
        NOT: { clerkId: { startsWith: "deleted_" } },
        name: {
          contains: trimmed,
          mode: "insensitive",
        },
      },
      select: {
        id: true,
        clerkId: true,
        name: true,
        createdAt: true,
      },
      orderBy: { name: "asc" },
      take: limit,
    }),
    clerkClient.users
      .getUserList({ query: trimmed, limit })
      .then((res) => res.data)
      .catch((error: unknown) => {
        logger.warn("Clerk user search failed; falling back to local DB", {
          error: error instanceof Error ? error.message : String(error),
        });
        return [] as ClerkUser[];
      }),
  ]);

  const emailByClerkId = new Map<string, string | null>();
  for (const clerkUser of clerkUsers) {
    emailByClerkId.set(clerkUser.id, getPrimaryEmail(clerkUser));
  }

  const merged = new Map<string, UserSearchResult>();

  for (const dbUser of dbUsers) {
    merged.set(dbUser.id, {
      id: dbUser.id,
      name: dbUser.name,
      email: emailByClerkId.get(dbUser.clerkId) ?? null,
      createdAt: dbUser.createdAt,
    });
  }

  const existingClerkIds = new Set(dbUsers.map((u) => u.clerkId));
  const missingClerkUsers = clerkUsers.filter(
    (u) => !existingClerkIds.has(u.id),
  );

  if (missingClerkUsers.length > 0) {
    const existingLocal = await prisma.user.findMany({
      where: {
        clerkId: { in: missingClerkUsers.map((u) => u.id) },
      },
      select: {
        id: true,
        clerkId: true,
        name: true,
        createdAt: true,
      },
    });

    const localByClerkId = new Map(existingLocal.map((u) => [u.clerkId, u]));

    for (const clerkUser of missingClerkUsers) {
      let localUser = localByClerkId.get(clerkUser.id);

      if (!localUser) {
        const name = formatClerkName(clerkUser);
        localUser = await prisma.user.upsert({
          where: { clerkId: clerkUser.id },
          create: {
            clerkId: clerkUser.id,
            name,
            streamSyncStatus: SyncStatus.PENDING,
          },
          update: {},
          select: {
            id: true,
            clerkId: true,
            name: true,
            createdAt: true,
          },
        });
        await syncStreamUser({ id: localUser.id, name: localUser.name });
      }

      if (localUser.id !== excludeUserId) {
        merged.set(localUser.id, {
          id: localUser.id,
          name: localUser.name,
          email: getPrimaryEmail(clerkUser),
          createdAt: localUser.createdAt,
        });
      }
    }
  }

  // Enrich DB-only matches with Clerk emails when we haven't seen their clerkId yet
  const unenrichedClerkIds = dbUsers
    .map((u) => u.clerkId)
    .filter((id) => !emailByClerkId.has(id));

  if (unenrichedClerkIds.length > 0) {
    try {
      const { data: extraClerkUsers } = await clerkClient.users.getUserList({
        userId: unenrichedClerkIds,
        limit: unenrichedClerkIds.length,
      });

      const extraEmails = new Map(
        extraClerkUsers.map((u) => [u.id, getPrimaryEmail(u)]),
      );

      for (const dbUser of dbUsers) {
        const entry = merged.get(dbUser.id);
        if (entry && !entry.email) {
          entry.email = extraEmails.get(dbUser.clerkId) ?? null;
        }
      }
    } catch {
      // Non-fatal: return users without email enrichment
    }
  }

  return Array.from(merged.values()).slice(0, limit);
};

export const getUserProfileById = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: publicUserSelect,
  });

  if (!user) {
    throw new ApiError(StatusCodes.NOT_FOUND, "User not found");
  }

  return user;
};
