import { Router } from "express";

import { authenticate } from "../../core/middlewares/auth.middleware.js";
import {
  validateParams,
  validateQuery,
} from "../../core/middlewares/validateRequest.middleware.js";
import { getUserById, listUsers } from "./user.controller.js";
import { searchUsersQuerySchema, userParamsSchema } from "./user.validation.js";

const router = Router();

router.use(authenticate);

router.get("/", validateQuery(searchUsersQuerySchema), listUsers);
router.get("/:userId", validateParams(userParamsSchema), getUserById);

export default router;
