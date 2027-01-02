import { Router } from "express";

import { authenticate } from "../../core/middlewares/auth.middleware.js";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../core/middlewares/validateRequest.middleware.js";
import {
  acceptInvite,
  cancelInvite,
  declineInvite,
  getMyInvites,
  getWorkspaceInvites,
  sendInvite,
} from "./invite.controller.js";
import {
  createInviteSchema,
  inviteParamsSchema,
  inviteWorkspaceParamsSchema,
  listInvitesQuerySchema,
  workspaceInviteParamsSchema,
} from "./invite.validation.js";

export const workspaceInviteRouter = Router({ mergeParams: true });

workspaceInviteRouter.post(
  "/",
  validateParams(inviteWorkspaceParamsSchema),
  validateBody(createInviteSchema),
  sendInvite,
);
workspaceInviteRouter.get(
  "/",
  validateParams(inviteWorkspaceParamsSchema),
  validateQuery(listInvitesQuerySchema),
  getWorkspaceInvites,
);
workspaceInviteRouter.delete(
  "/:inviteId",
  validateParams(workspaceInviteParamsSchema),
  cancelInvite,
);

const router = Router();

router.use(authenticate);

router.get("/", validateQuery(listInvitesQuerySchema), getMyInvites);
router.post("/:inviteId/accept", validateParams(inviteParamsSchema), acceptInvite);
router.post("/:inviteId/decline", validateParams(inviteParamsSchema), declineInvite);

export default router;
