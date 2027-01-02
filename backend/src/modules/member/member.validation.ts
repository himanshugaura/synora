import { z } from "zod";

export const memberWorkspaceParamsSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspaceId"),
});

export const workspaceMemberParamsSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspaceId"),
  workspaceMemberId: z.string().uuid("Invalid workspaceMemberId"),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(["ADMIN", "MEMBER"]),
});

export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
