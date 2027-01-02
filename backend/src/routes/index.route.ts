import { Router } from "express";

import authRoutes from "../modules/auth/auth.route.js";
import inviteRoutes from "../modules/invite/invite.route.js";
import streamRoutes from "../modules/stream/stream.route.js";
import userRoutes from "../modules/user/user.route.js";
import workspaceRoutes from "../modules/workspace/workspace.route.js";

const router = Router();

router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/invites", inviteRoutes);
router.use("/workspaces", workspaceRoutes);
router.use("/stream", streamRoutes);

export default router;
