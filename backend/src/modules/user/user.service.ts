import { StatusCodes } from "http-status-codes";

import { prisma } from "../../core/config/db.js";
import ApiError from "../../shared/utils/ApiError.js";

const publicUserSelect = {
  id: true,
  name: true,
  createdAt: true,
};

export const searchUsers = async (
  search: string | undefined,
  limit: number,
  excludeUserId: string,
) => {
  return prisma.user.findMany({
    where: {
      id: { not: excludeUserId },
      ...(search
        ? {
            name: {
              contains: search,
              mode: "insensitive",
            },
          }
        : {}),
    },
    select: publicUserSelect,
    orderBy: { name: "asc" },
    take: limit,
  });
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
