import { getAuth } from "@clerk/express";
import type { NextFunction, Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import { ensureUserSynced } from "../../modules/auth/auth.service.js";
import ApiError from "../../shared/utils/ApiError.js";
import CatchAsync from "../../shared/utils/CatchAsync.js";

export const authenticate = CatchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { userId, isAuthenticated } = getAuth(req);

    if (!isAuthenticated || !userId) {
      throw new ApiError(StatusCodes.UNAUTHORIZED, "Unauthorized");
    }

    const { user } = await ensureUserSynced(userId);
    res.user = user;

    next();
  },
);
