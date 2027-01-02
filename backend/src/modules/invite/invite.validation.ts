import { z } from "zod";

import { InviteStatus } from "../../generated/prisma/client.js";

export const inviteWorkspaceParamsSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspaceId"),
});

export const workspaceInviteParamsSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspaceId"),
  inviteId: z.string().uuid("Invalid inviteId"),
});

export const inviteParamsSchema = z.object({
  inviteId: z.string().uuid("Invalid inviteId"),
});

export const createInviteSchema = z.object({
  recipientId: z.string().uuid("Invalid recipientId"),
  role: z.enum(["ADMIN", "MEMBER"]).default("MEMBER"),
});

export const listInvitesQuerySchema = z.object({
  status: z.enum(InviteStatus).optional(),
});

export type CreateInviteInput = z.infer<typeof createInviteSchema>;
export type ListInvitesQuery = z.infer<typeof listInvitesQuerySchema>;
