import { z } from "zod";

import { ChannelVisibility } from "../../generated/prisma/client.js";

export const channelWorkspaceParamsSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspaceId"),
});

export const channelParamsSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspaceId"),
  channelId: z.string().uuid("Invalid channelId"),
});

export const channelMemberParamsSchema = z.object({
  workspaceId: z.string().uuid("Invalid workspaceId"),
  channelId: z.string().uuid("Invalid channelId"),
  workspaceMemberId: z.string().uuid("Invalid workspaceMemberId"),
});

export const createChannelSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Channel name is required")
    .max(100, "Channel name must be at most 100 characters")
    .toLowerCase(),
  description: z
    .string()
    .trim()
    .min(1, "Channel description cannot be empty")
    .max(500, "Channel description must be at most 500 characters")
    .optional(),
  visibility: z.enum(ChannelVisibility).default(ChannelVisibility.PUBLIC),
  isDefault: z.boolean().default(false),
});

export const updateChannelSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Channel name cannot be empty")
      .max(100, "Channel name must be at most 100 characters")
      .toLowerCase()
      .optional(),
    description: z
      .string()
      .trim()
      .min(1, "Channel description cannot be empty")
      .max(500, "Channel description must be at most 500 characters")
      .nullable()
      .optional(),
    visibility: z.enum(ChannelVisibility).optional(),
    isDefault: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.description !== undefined ||
      data.visibility !== undefined ||
      data.isDefault !== undefined,
    {
      message:
        "Provide at least one field to update (name, description, visibility, or isDefault)",
    },
  );

export const listChannelsQuerySchema = z.object({
  visibility: z.enum(ChannelVisibility).optional(),
});

export const addChannelMemberSchema = z.object({
  workspaceMemberId: z.string().uuid("Invalid workspaceMemberId"),
});

export type CreateChannelInput = z.infer<typeof createChannelSchema>;
export type UpdateChannelInput = z.infer<typeof updateChannelSchema>;
export type ListChannelsQuery = z.infer<typeof listChannelsQuerySchema>;
export type AddChannelMemberInput = z.infer<typeof addChannelMemberSchema>;
