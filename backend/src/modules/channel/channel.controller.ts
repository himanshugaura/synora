import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import sendResponse from "../../shared/utils/ApiResponse.js";
import CatchAsync from "../../shared/utils/CatchAsync.js";
import {
  addChannel,
  addChannelMember,
  deleteChannelById,
  getChannelDetails,
  getWorkspaceChannels,
  joinChannelById,
  leaveChannelById,
  removeChannelMember,
  resyncChannelToStream,
  updateChannelById,
} from "./channel.service.js";
import type {
  AddChannelMemberInput,
  CreateChannelInput,
  ListChannelsQuery,
  UpdateChannelInput,
} from "./channel.validation.js";

export const createChannel = CatchAsync(async (req: Request, res: Response) => {
  const channel = await addChannel(
    String(req.params.workspaceId),
    req.body as CreateChannelInput,
    res.user.id,
  );

  sendResponse(res, StatusCodes.CREATED, "Channel created successfully", {
    channel,
  });
});

export const getChannels = CatchAsync(async (req: Request, res: Response) => {
  const { visibility } = req.query as ListChannelsQuery;
  const channels = await getWorkspaceChannels(
    String(req.params.workspaceId),
    res.user.id,
    visibility,
  );

  sendResponse(res, StatusCodes.OK, "Channels fetched successfully", {
    channels,
  });
});

export const getChannelById = CatchAsync(async (req: Request, res: Response) => {
  const channel = await getChannelDetails(
    String(req.params.workspaceId),
    String(req.params.channelId),
    res.user.id,
  );

  sendResponse(res, StatusCodes.OK, "Channel fetched successfully", {
    channel,
  });
});

export const updateChannel = CatchAsync(async (req: Request, res: Response) => {
  const channel = await updateChannelById(
    String(req.params.workspaceId),
    String(req.params.channelId),
    req.body as UpdateChannelInput,
    res.user.id,
  );

  sendResponse(res, StatusCodes.OK, "Channel updated successfully", {
    channel,
  });
});

export const deleteChannel = CatchAsync(async (req: Request, res: Response) => {
  const result = await deleteChannelById(
    String(req.params.workspaceId),
    String(req.params.channelId),
    res.user.id,
  );

  sendResponse(res, StatusCodes.OK, "Channel deleted successfully", {
    channelId: result.id,
  });
});

export const addMemberToChannel = CatchAsync(
  async (req: Request, res: Response) => {
    const { workspaceMemberId } = req.body as AddChannelMemberInput;
    const member = await addChannelMember(
      String(req.params.workspaceId),
      String(req.params.channelId),
      workspaceMemberId,
      res.user.id,
    );

    sendResponse(
      res,
      StatusCodes.CREATED,
      "Member added to channel successfully",
      { member },
    );
  },
);

export const removeMemberFromChannel = CatchAsync(
  async (req: Request, res: Response) => {
    const result = await removeChannelMember(
      String(req.params.workspaceId),
      String(req.params.channelId),
      String(req.params.workspaceMemberId),
      res.user.id,
    );

    sendResponse(
      res,
      StatusCodes.OK,
      "Member removed from channel successfully",
      { ...result },
    );
  },
);

export const joinChannel = CatchAsync(async (req: Request, res: Response) => {
  const member = await joinChannelById(
    String(req.params.workspaceId),
    String(req.params.channelId),
    res.user.id,
  );

  sendResponse(res, StatusCodes.CREATED, "Joined channel successfully", {
    member,
  });
});

export const leaveChannel = CatchAsync(async (req: Request, res: Response) => {
  const result = await leaveChannelById(
    String(req.params.workspaceId),
    String(req.params.channelId),
    res.user.id,
  );

  sendResponse(res, StatusCodes.OK, "Left channel successfully", {
    channelId: result.channelId,
  });
});

export const syncChannel = CatchAsync(async (req: Request, res: Response) => {
  const result = await resyncChannelToStream(
    String(req.params.workspaceId),
    String(req.params.channelId),
    res.user.id,
  );

  sendResponse(res, StatusCodes.OK, "Channel synced to Stream successfully", {
    ...result,
  });
});
