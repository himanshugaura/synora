import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import sendResponse from "../../shared/utils/ApiResponse.js";
import CatchAsync from "../../shared/utils/CatchAsync.js";
import {
  acceptWorkspaceInvite,
  createWorkspaceInvite,
  declineWorkspaceInvite,
  listReceivedInvites,
  listWorkspaceInvites,
  revokeWorkspaceInvite,
} from "./invite.service.js";
import type {
  CreateInviteInput,
  ListInvitesQuery,
} from "./invite.validation.js";

export const sendInvite = CatchAsync(async (req: Request, res: Response) => {
  const invite = await createWorkspaceInvite(
    String(req.params.workspaceId),
    req.body as CreateInviteInput,
    res.user.id,
  );

  sendResponse(res, StatusCodes.CREATED, "Invite sent successfully", {
    invite,
  });
});

export const getWorkspaceInvites = CatchAsync(
  async (req: Request, res: Response) => {
    const { status } = req.query as ListInvitesQuery;
    const invites = await listWorkspaceInvites(
      String(req.params.workspaceId),
      res.user.id,
      status,
    );

    sendResponse(res, StatusCodes.OK, "Workspace invites fetched successfully", {
      invites,
    });
  },
);

export const cancelInvite = CatchAsync(async (req: Request, res: Response) => {
  const result = await revokeWorkspaceInvite(
    String(req.params.workspaceId),
    String(req.params.inviteId),
    res.user.id,
  );

  sendResponse(res, StatusCodes.OK, "Invite revoked successfully", {
    ...result,
  });
});

export const getMyInvites = CatchAsync(async (req: Request, res: Response) => {
  const { status } = req.query as ListInvitesQuery;
  const invites = await listReceivedInvites(res.user.id, status);

  sendResponse(res, StatusCodes.OK, "Invites fetched successfully", {
    invites,
  });
});

export const acceptInvite = CatchAsync(async (req: Request, res: Response) => {
  const result = await acceptWorkspaceInvite(
    String(req.params.inviteId),
    res.user.id,
  );

  sendResponse(res, StatusCodes.OK, "Invite accepted successfully", {
    ...result,
  });
});

export const declineInvite = CatchAsync(async (req: Request, res: Response) => {
  const invite = await declineWorkspaceInvite(
    String(req.params.inviteId),
    res.user.id,
  );

  sendResponse(res, StatusCodes.OK, "Invite declined successfully", {
    invite,
  });
});
