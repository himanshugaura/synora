import express, { Router } from "express";

import { authenticate } from "../../core/middlewares/auth.middleware.js";
import {
  getStreamToken,
  handleStreamWebhook,
  syncCurrentUserToStream,
} from "./stream.controller.js";

export const streamWebhookRouter = Router();

streamWebhookRouter.post(
  "/",
  express.raw({ type: "application/json", limit: "1mb" }),
  handleStreamWebhook,
);

const router = Router();

router.use(authenticate);

router.get("/token", getStreamToken);
router.post("/sync", syncCurrentUserToStream);

export default router;
