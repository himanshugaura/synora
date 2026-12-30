import express, { Router } from "express";

import { authenticate } from "../../core/middlewares/auth.middleware.js";
import { getMe, handleClerkWebhook, syncMe } from "./auth.controller.js";

export const clerkWebhookRouter = Router();

clerkWebhookRouter.post(
  "/clerk",
  express.raw({ type: "application/json", limit: "1mb" }),
  handleClerkWebhook,
);

const router = Router();

router.get("/me", authenticate, getMe);
router.post("/sync", authenticate, syncMe);

export default router;
