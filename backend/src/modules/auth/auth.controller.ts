import { verifyWebhook } from "@clerk/express/webhooks";
import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import { env } from "../../core/config/env.js";
import ApiError from "../../shared/utils/ApiError.js";
import sendResponse from "../../shared/utils/ApiResponse.js";
import CatchAsync from "../../shared/utils/CatchAsync.js";
import {
  ensureUserSynced,
  processClerkWebhookEvent,
  syncUserFromClerk,
} from "./auth.service.js";

export const handleClerkWebhook = CatchAsync(
  async (req: Request, res: Response) => {
    const eventId = req.header("svix-id");

    if (!eventId) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "Missing svix-id header");
    }

    let event;
    try {
      event = await verifyWebhook(req, {
        signingSecret: env.CLERK_WEBHOOK_SECRET,
      });
    } catch {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        "Invalid Clerk webhook signature",
      );
    }

    const result = await processClerkWebhookEvent(eventId, event);

    const message = result.duplicate
      ? "Webhook event already processed"
      : result.ignored
        ? "Webhook event ignored"
        : "Webhook event processed";

    sendResponse(res, StatusCodes.OK, message, {
      eventType: result.eventType,
      handled: result.handled,
    });
  },
);

export const getMe = CatchAsync(async (_req: Request, res: Response) => {
  if (!res.userId) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, "Unauthorized");
  }

  const { user, synced } = await ensureUserSynced(res.userId);

  sendResponse(res, StatusCodes.OK, "User fetched successfully", {
    user,
    synced,
  });
});

export const syncMe = CatchAsync(async (_req: Request, res: Response) => {
  if (!res.userId) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, "Unauthorized");
  }

  const user = await syncUserFromClerk(res.userId);

  sendResponse(res, StatusCodes.OK, "User synced successfully", {
    user,
  });
});
