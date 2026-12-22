import "dotenv/config";
import argon2 from "argon2";
import { PrismaClient, Role } from "@prisma/client";

const prisma = new PrismaClient();
const email = process.env.ADMIN_EMAIL ?? "admin@printflow.local";
const password = process.env.ADMIN_PASSWORD ?? "ChangeThisBeforeProduction!";
await prisma.user.upsert({ where: { email }, update: {}, create: { email, displayName: "PrintFlow Administrator", passwordHash: await argon2.hash(password), role: Role.ADMIN } });
await prisma.shopSetting.upsert({ where: { id: 1 }, update: {}, create: { id: 1, localUrl: process.env.SHOP_LOCAL_URL, storagePath: process.env.STORAGE_PATH ?? "D:/PrintFlowData" } });
await prisma.$disconnect();
