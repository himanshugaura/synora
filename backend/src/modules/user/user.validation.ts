import { z } from "zod";

export const userParamsSchema = z.object({
  userId: z.string().uuid("Invalid userId"),
});

export const searchUsersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type SearchUsersQuery = z.infer<typeof searchUsersQuerySchema>;
