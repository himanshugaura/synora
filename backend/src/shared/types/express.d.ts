import "express";

import type { User } from "../../generated/prisma/client.js";

declare global {
  namespace Express {
    interface Response {
      user: User;
    }
  }
}
