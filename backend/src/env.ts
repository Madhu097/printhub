import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "../..");

export const env = {
  port: Number(process.env.PORT ?? 5000),
  databaseUrl: process.env.DATABASE_URL ?? "",
  sessionSecret: process.env.SESSION_SECRET ?? "printflow-local-dev-secret-change-in-production",
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? "http://localhost:5173",
  dataDir: process.env.PRINTFLOW_DATA_DIR ?? path.join(projectRoot, "data"),
  shopLocalUrl: process.env.SHOP_LOCAL_URL ?? "http://localhost:5173",
  adminEmail: process.env.ADMIN_EMAIL ?? "admin@printflow.local",
  adminPassword: process.env.ADMIN_PASSWORD ?? "ChangeThisBeforeProduction!",
};
