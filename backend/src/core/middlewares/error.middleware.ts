import type { NextFunction, Request, Response } from "express";
import { StatusCodes } from "http-status-codes";
import { ZodError } from "zod";
import { Prisma } from "../../generated/prisma/client.js";

import { env } from "../../core/config/env.js";
import { logger } from "../../core/config/logger.js";
import ApiError from "../../shared/utils/ApiError.js";

export const errorMiddleware = (
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  if (res.headersSent) {
    return next(error);
  }

  const errorMessage = error instanceof Error ? error.message : "Unknown error";
  const stack = error instanceof Error ? error.stack : undefined;
  const isDev = env.NODE_ENV === "development";

  let statusCode = StatusCodes.INTERNAL_SERVER_ERROR;
  let message = isDev ? errorMessage : "Internal Server Error";
  let errors: unknown[] = [];
  let isOperational = false;

  // Custom API errors
  if (error instanceof ApiError) {
    statusCode = error.statusCode;
    message = error.message;
    errors = error.errors;
    isOperational = true;
  }

  // Zod validation errors
  else if (error instanceof ZodError) {
    statusCode = StatusCodes.BAD_REQUEST;
    message = "Validation failed";

    errors = error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));

    isOperational = true;
  }

  // Prisma database errors
  else if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case "P2002":
        statusCode = StatusCodes.CONFLICT;
        message = "Record already exists";
        isOperational = true;
        break;

      case "P2003":
        statusCode = StatusCodes.CONFLICT;
        message = "Operation conflicts with a related record";
        isOperational = true;
        break;

      case "P2025":
        statusCode = StatusCodes.NOT_FOUND;
        message = "Required record not found";
        isOperational = true;
        break;
    }
  }

  const logMeta = {
    statusCode,
    method: req.method,
    route: req.originalUrl,
  };

  if (isOperational) {
    logger.warn(`Operational error: ${message}`, logMeta);
  } else {
    logger.error(`Unhandled error: ${errorMessage}`, {
      ...logMeta,
      stack,
    });
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(errors.length > 0 ? { errors } : {}),
  });
};