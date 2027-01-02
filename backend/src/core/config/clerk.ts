import { clerkMiddleware } from "@clerk/express";

import { env } from "./env.js";

const authorizedParties = env.FRONTEND_URL.split(",")
  .map((url) => url.trim().replace(/\/+$/, ""))
  .filter(Boolean);

export const clerkConfig = clerkMiddleware({
  publishableKey: env.CLERK_PUBLISHABLE_KEY,
  secretKey: env.CLERK_SECRET_KEY,
  authorizedParties,
});
