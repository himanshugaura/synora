import { Router } from "express";

import { authenticate } from "../../core/middlewares/auth.middleware.js";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../core/middlewares/validateRequest.middleware.js";
import channelRoutes from "../channel/channel.route.js";
import { workspaceInviteRouter } from "../invite/invite.route.js";
import memberRoutes from "../member/member.route.js";
import {
  createWorkspace,
  deleteWorkspace,
  getWorkspaceById,
  getWorkspaces,
  leaveWorkspace,
  transferOwnership,
  updateWorkspace,
} from "./workspace.controller.js";
import {
  createWorkspaceBodySchema,
  listWorkspacesQuerySchema,
  transferOwnershipBodySchema,
  updateWorkspaceBodySchema,
  workspaceParamsSchema,
} from "./workspace.validation.js";

const router = Router();

router.use(authenticate);

router.post("/", validateBody(createWorkspaceBodySchema), createWorkspace);
router.get("/", validateQuery(listWorkspacesQuerySchema), getWorkspaces);
router.get(
  "/:workspaceId",
  validateParams(workspaceParamsSchema),
  getWorkspaceById,
);
router.patch(
  "/:workspaceId",
  validateParams(workspaceParamsSchema),
  validateBody(updateWorkspaceBodySchema),
  updateWorkspace,
);
router.delete(
  "/:workspaceId",
  validateParams(workspaceParamsSchema),
  deleteWorkspace,
);
router.post(
  "/:workspaceId/transfer-ownership",
  validateParams(workspaceParamsSchema),
  validateBody(transferOwnershipBodySchema),
  transferOwnership,
);
router.post(
  "/:workspaceId/leave",
  validateParams(workspaceParamsSchema),
  leaveWorkspace,
);
router.use("/:workspaceId/channels", channelRoutes);
router.use("/:workspaceId/members", memberRoutes);
router.use("/:workspaceId/invites", workspaceInviteRouter);

export default router;
