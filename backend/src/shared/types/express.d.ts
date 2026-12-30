import "express";

declare global {
  namespace Express {
    interface Response {
      userId?: string;
    }
  }
}
