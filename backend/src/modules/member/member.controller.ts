import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import sendResponse from "../../shared/utils/ApiResponse.js";
import CatchAsync from "../../shared/utils/CatchAsync.js";
import {
  listWorkspaceMembers,
  removeWorkspaceMember,
  updateWorkspaceMemberRole,
} from "./member.service.js";
import type { UpdateMemberRoleInput } from "./member.validation.js";

export const getWorkspaceMembers = CatchAsync(
  async (req: Request, res: Response) => {
    const members = await listWorkspaceMembers(
      String(req.params.workspaceId),
      res.user.id,
    );

    sendResponse(res, StatusCodes.OK, "Workspace members fetched successfully", {
      members,
    });
  },
);

export const changeMemberRole = CatchAsync(
  async (req: Request, res: Response) => {
    const member = await updateWorkspaceMemberRole(
      String(req.params.workspaceId),
      String(req.params.workspaceMemberId),
      req.body as UpdateMemberRoleInput,
      res.user.id,
    );

    sendResponse(res, StatusCodes.OK, "Member role updated successfully", {
      member,
    });
  },
);

export const kickWorkspaceMember = CatchAsync(
  async (req: Request, res: Response) => {
    const result = await removeWorkspaceMember(
      String(req.params.workspaceId),
      String(req.params.workspaceMemberId),
      res.user.id,
    );

    sendResponse(res, StatusCodes.OK, "Member removed from workspace", {
      ...result,
    });
  },
);
