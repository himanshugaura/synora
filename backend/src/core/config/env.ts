import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ quiet: true });

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(5000),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  CLERK_PUBLISHABLE_KEY: z.string().min(1, "CLERK_PUBLISHABLE_KEY is required"),
  CLERK_SECRET_KEY: z.string().min(1, "CLERK_SECRET_KEY is required"),
  FRONTEND_URL: z
    .string()
    .min(1, "FRONTEND_URL is required")
    .refine(
      (value) =>
        value
          .split(",")
          .map((u) => u.trim())
          .filter(Boolean)
          .every((u) => z.string().url().safeParse(u).success),
      "FRONTEND_URL must be a valid URL (or comma-separated URLs)",
    ),
  STREAM_API_KEY: z.string().min(1, "STREAM_API_KEY is required"),
  STREAM_API_SECRET: z.string().min(1, "STREAM_API_SECRET is required"),
  CLERK_WEBHOOK_SECRET: z.string().min(1, "CLERK_WEBHOOK_SECRET is required"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  throw new Error(`Invalid environment variables: ${JSON.stringify(parsed.error.flatten().fieldErrors)}`);
}

export const env = parsed.data;
