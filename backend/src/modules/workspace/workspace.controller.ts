import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import ApiError from "../../shared/utils/ApiError.js";
import sendResponse from "../../shared/utils/ApiResponse.js";
import CatchAsync from "../../shared/utils/CatchAsync.js";
import { ensureUserSynced } from "../auth/auth.service.js";
import {
  addWorkspace,
  deleteWorkspaceById,
  getUserWorkspaces,
  getWorkspaceDetails,
  leaveWorkspaceById,
  transferWorkspaceOwnership,
  updateWorkspaceById,
} from "./workspace.service.js";
import type {
  CreateWorkspaceInput,
  TransferOwnershipInput,
  UpdateWorkspaceInput,
  WorkspaceScope,
} from "./workspace.validation.js";

const getAuthenticatedUser = async (res: Response) => {
  if (!res.userId) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, "Unauthorized");
  }

  const { user } = await ensureUserSynced(res.userId);
  return user;
};

export const createWorkspace = CatchAsync(async (req: Request, res: Response) => {
  const user = await getAuthenticatedUser(res);
  const input = req.body as CreateWorkspaceInput;

  const workspace = await addWorkspace(input, user.id);

  sendResponse(res, StatusCodes.CREATED, "Workspace created successfully", {
    workspace,
  });
});

export const getWorkspaces = CatchAsync(async (req: Request, res: Response) => {
  const user = await getAuthenticatedUser(res);
  const scope = (req.query.scope as WorkspaceScope | undefined) ?? "all";

  const workspaces = await getUserWorkspaces(user.id, scope);

  sendResponse(res, StatusCodes.OK, "Workspaces fetched successfully", {
    workspaces,
  });
});

export const getWorkspaceById = CatchAsync(async (req: Request, res: Response) => {
  const user = await getAuthenticatedUser(res);
  const workspaceId = String(req.params.workspaceId);

  const workspace = await getWorkspaceDetails(workspaceId, user.id);

  sendResponse(res, StatusCodes.OK, "Workspace fetched successfully", {
    workspace,
  });
});

export const updateWorkspace = CatchAsync(async (req: Request, res: Response) => {
  const user = await getAuthenticatedUser(res);
  const workspaceId = String(req.params.workspaceId);
  const input = req.body as UpdateWorkspaceInput;

  const workspace = await updateWorkspaceById(workspaceId, input, user.id);

  sendResponse(res, StatusCodes.OK, "Workspace updated successfully", {
    workspace,
  });
});

export const deleteWorkspace = CatchAsync(async (req: Request, res: Response) => {
  const user = await getAuthenticatedUser(res);
  const workspaceId = String(req.params.workspaceId);

  const result = await deleteWorkspaceById(workspaceId, user.id);

  sendResponse(res, StatusCodes.OK, "Workspace deleted successfully", {
    workspaceId: result.id,
  });
});

export const transferOwnership = CatchAsync(async (req: Request, res: Response) => {
  const user = await getAuthenticatedUser(res);
  const workspaceId = String(req.params.workspaceId);
  const { newOwnerId, previousOwnerAction } = req.body as TransferOwnershipInput;

  const result = await transferWorkspaceOwnership(
    workspaceId,
    user.id,
    newOwnerId,
    previousOwnerAction,
  );

  const message =
    previousOwnerAction === "LEAVE"
      ? "Ownership transferred and you have left the workspace"
      : `Ownership transferred and your role is now ${previousOwnerAction}`;

  sendResponse(res, StatusCodes.OK, message, { ...result });
});

export const leaveWorkspace = CatchAsync(async (req: Request, res: Response) => {
  const user = await getAuthenticatedUser(res);
  const workspaceId = String(req.params.workspaceId);

  const result = await leaveWorkspaceById(workspaceId, user.id);

  sendResponse(res, StatusCodes.OK, "Left workspace successfully", {
    workspaceId: result.workspaceId,
  });
});
