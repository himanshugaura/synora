import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import sendResponse from "../../shared/utils/ApiResponse.js";
import CatchAsync from "../../shared/utils/CatchAsync.js";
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

export const createWorkspace = CatchAsync(async (req: Request, res: Response) => {
  const workspace = await addWorkspace(
    req.body as CreateWorkspaceInput,
    res.user.id,
  );

  sendResponse(res, StatusCodes.CREATED, "Workspace created successfully", {
    workspace,
  });
});

export const getWorkspaces = CatchAsync(async (req: Request, res: Response) => {
  const scope = (req.query.scope as WorkspaceScope | undefined) ?? "all";
  const workspaces = await getUserWorkspaces(res.user.id, scope);

  sendResponse(res, StatusCodes.OK, "Workspaces fetched successfully", {
    workspaces,
  });
});

export const getWorkspaceById = CatchAsync(async (req: Request, res: Response) => {
  const workspace = await getWorkspaceDetails(
    String(req.params.workspaceId),
    res.user.id,
  );

  sendResponse(res, StatusCodes.OK, "Workspace fetched successfully", {
    workspace,
  });
});

export const updateWorkspace = CatchAsync(async (req: Request, res: Response) => {
  const workspace = await updateWorkspaceById(
    String(req.params.workspaceId),
    req.body as UpdateWorkspaceInput,
    res.user.id,
  );

  sendResponse(res, StatusCodes.OK, "Workspace updated successfully", {
    workspace,
  });
});

export const deleteWorkspace = CatchAsync(async (req: Request, res: Response) => {
  const result = await deleteWorkspaceById(
    String(req.params.workspaceId),
    res.user.id,
  );

  sendResponse(res, StatusCodes.OK, "Workspace deleted successfully", {
    workspaceId: result.id,
  });
});

export const transferOwnership = CatchAsync(async (req: Request, res: Response) => {
  const { newOwnerId, previousOwnerAction } = req.body as TransferOwnershipInput;
  const result = await transferWorkspaceOwnership(
    String(req.params.workspaceId),
    res.user.id,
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
  const result = await leaveWorkspaceById(
    String(req.params.workspaceId),
    res.user.id,
  );

  sendResponse(res, StatusCodes.OK, "Left workspace successfully", {
    workspaceId: result.workspaceId,
  });
});
