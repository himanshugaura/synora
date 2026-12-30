import { getAuth } from "@clerk/express";
import type {
  Request,
  Response,
  NextFunction,
} from "express";

export const authenticate = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const { userId, isAuthenticated } = getAuth(req);

  if (!isAuthenticated || !userId) {
    res.status(401).json({
      success: false,
      message: "Unauthorized",
    });

    return;
  }

  res.userId = userId;

  next();
};