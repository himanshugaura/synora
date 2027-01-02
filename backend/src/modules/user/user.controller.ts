import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import sendResponse from "../../shared/utils/ApiResponse.js";
import CatchAsync from "../../shared/utils/CatchAsync.js";
import { getUserProfileById, searchUsers } from "./user.service.js";
import type { SearchUsersQuery } from "./user.validation.js";

export const listUsers = CatchAsync(async (req: Request, res: Response) => {
  const { search, limit } = req.query as unknown as SearchUsersQuery;
  const parsedLimit = Number(limit);
  const safeLimit =
    Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.min(Math.floor(parsedLimit), 50)
      : 20;

  const users = await searchUsers(search, safeLimit, res.user.id);

  sendResponse(res, StatusCodes.OK, "Users fetched successfully", {
    users,
  });
});

export const getUserById = CatchAsync(async (req: Request, res: Response) => {
  const user = await getUserProfileById(String(req.params.userId));

  sendResponse(res, StatusCodes.OK, "User fetched successfully", {
    user,
  });
});
