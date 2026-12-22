import type { Role } from "./models.js";

declare module "express-session" {
  interface SessionData {
    user?: {
      id: string;
      role: Role;
      email: string;
      displayName: string;
    };
  }
}
