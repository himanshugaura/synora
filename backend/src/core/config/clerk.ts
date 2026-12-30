import { clerkMiddleware } from "@clerk/express";
import { env } from "process";

export const clerkConfig = clerkMiddleware ({ 
    publishableKey: env.CLERK_PUBLISHABLE_KEY,
    secretKey: env.CLERK_SECRET_KEY,
    authorizedParties: [env.FRONTEND_URL!],
});