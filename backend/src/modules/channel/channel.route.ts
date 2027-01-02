import { Router } from "express";

import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../core/middlewares/validateRequest.middleware.js";
import {
  addMemberToChannel,
  createChannel,
  deleteChannel,
  getChannelById,
  getChannels,
  joinChannel,
  leaveChannel,
  removeMemberFromChannel,
  syncChannel,
  updateChannel,
} from "./channel.controller.js";
import {
  addChannelMemberSchema,
  channelMemberParamsSchema,
  channelParamsSchema,
  channelWorkspaceParamsSchema,
  createChannelSchema,
  listChannelsQuerySchema,
  updateChannelSchema,
} from "./channel.validation.js";

const router = Router({ mergeParams: true });

router.post(
  "/",
  validateParams(channelWorkspaceParamsSchema),
  validateBody(createChannelSchema),
  createChannel,
);
router.get(
  "/",
  validateParams(channelWorkspaceParamsSchema),
  validateQuery(listChannelsQuerySchema),
  getChannels,
);
router.get(
  "/:channelId",
  validateParams(channelParamsSchema),
  getChannelById,
);
router.patch(
  "/:channelId",
  validateParams(channelParamsSchema),
  validateBody(updateChannelSchema),
  updateChannel,
);
router.delete(
  "/:channelId",
  validateParams(channelParamsSchema),
  deleteChannel,
);
router.post(
  "/:channelId/members",
  validateParams(channelParamsSchema),
  validateBody(addChannelMemberSchema),
  addMemberToChannel,
);
router.delete(
  "/:channelId/members/:workspaceMemberId",
  validateParams(channelMemberParamsSchema),
  removeMemberFromChannel,
);
router.post(
  "/:channelId/join",
  validateParams(channelParamsSchema),
  joinChannel,
);
router.post(
  "/:channelId/leave",
  validateParams(channelParamsSchema),
  leaveChannel,
);
router.post(
  "/:channelId/sync",
  validateParams(channelParamsSchema),
  syncChannel,
);

export default router;
