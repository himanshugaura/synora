import crypto from "node:crypto";
import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import { env } from "../../core/config/env.js";
import { streamClient } from "../../core/config/stream.js";
import ApiError from "../../shared/utils/ApiError.js";
import sendResponse from "../../shared/utils/ApiResponse.js";
import CatchAsync from "../../shared/utils/CatchAsync.js";
import {
  generateStreamToken,
  processStreamWebhookEvent,
  syncStreamUser,
} from "./stream.service.js";

export const getStreamToken = CatchAsync(async (_req: Request, res: Response) => {
  await syncStreamUser({
    id: res.user.id,
    name: res.user.name,
  });

  const token = generateStreamToken(res.user.id);

  sendResponse(res, StatusCodes.OK, "Stream token generated successfully", {
    apiKey: env.STREAM_API_KEY,
    token,
    user: {
      id: res.user.id,
      name: res.user.name,
    },
  });
});

export const syncCurrentUserToStream = CatchAsync(
  async (_req: Request, res: Response) => {
    const synced = await syncStreamUser({
      id: res.user.id,
      name: res.user.name,
    });

    if (!synced) {
      throw new ApiError(
        StatusCodes.BAD_GATEWAY,
        "Failed to sync user to Stream Chat",
      );
    }

    sendResponse(res, StatusCodes.OK, "User synced to Stream successfully", {
      userId: res.user.id,
      synced: true,
    });
  },
);

export const handleStreamWebhook = CatchAsync(
  async (req: Request, res: Response) => {
    const signature = req.header("x-signature");

    if (!signature) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "Missing x-signature header");
    }

    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(
          typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {}),
          "utf8",
        );

    let event;
    try {
      event = streamClient.verifyAndParseWebhook(rawBody, signature);
    } catch {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        "Invalid Stream webhook signature",
      );
    }

    const eventId =
      req.header("x-webhook-id") ??
      crypto.createHash("sha256").update(rawBody).digest("hex");

    const result = await processStreamWebhookEvent(eventId, event);

    sendResponse(
      res,
      StatusCodes.OK,
      result.duplicate
        ? "Stream webhook event already processed"
        : "Stream webhook event processed",
      {
        eventType: result.eventType,
        handled: result.handled,
      },
    );
  },
);
