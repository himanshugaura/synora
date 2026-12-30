import { z } from "zod";

export const workspaceParamsSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspaceId"),
});

export const listWorkspacesQuerySchema = z.object({
  scope: z.enum(["all", "created", "joined"]).default("all"),
});

export const createWorkspaceBodySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Workspace name is required")
    .max(100, "Workspace name must be at most 100 characters"),
  description: z
    .string()
    .trim()
    .min(1, "Workspace description is required")
    .max(500, "Workspace description must be at most 500 characters"),
});

export const updateWorkspaceBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Workspace name cannot be empty")
      .max(100, "Workspace name must be at most 100 characters")
      .optional(),
    description: z
      .string()
      .trim()
      .min(1, "Workspace description cannot be empty")
      .max(500, "Workspace description must be at most 500 characters")
      .optional(),
  })
  .refine(
    (data) => data.name !== undefined || data.description !== undefined,
    {
      message: "Provide at least one field to update (name or description)",
    },
  );

export const transferOwnershipBodySchema = z.object({
  newOwnerId: z.string().uuid("Invalid newOwnerId"),
  previousOwnerAction: z.enum(["ADMIN", "MEMBER", "LEAVE"]),
});

export type WorkspaceScope = z.infer<typeof listWorkspacesQuerySchema>["scope"];
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceBodySchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceBodySchema>;
export type TransferOwnershipInput = z.infer<typeof transferOwnershipBodySchema>;
export type PreviousOwnerAction = TransferOwnershipInput["previousOwnerAction"];
