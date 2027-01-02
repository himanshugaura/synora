import { Router } from "express";

import {
  validateBody,
  validateParams,
} from "../../core/middlewares/validateRequest.middleware.js";
import {
  changeMemberRole,
  getWorkspaceMembers,
  kickWorkspaceMember,
} from "./member.controller.js";
import {
  memberWorkspaceParamsSchema,
  updateMemberRoleSchema,
  workspaceMemberParamsSchema,
} from "./member.validation.js";

const router = Router({ mergeParams: true });

router.get(
  "/",
  validateParams(memberWorkspaceParamsSchema),
  getWorkspaceMembers,
);
router.patch(
  "/:workspaceMemberId/role",
  validateParams(workspaceMemberParamsSchema),
  validateBody(updateMemberRoleSchema),
  changeMemberRole,
);
router.delete(
  "/:workspaceMemberId",
  validateParams(workspaceMemberParamsSchema),
  kickWorkspaceMember,
);

export default router;
