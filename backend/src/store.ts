import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import argon2 from "argon2";
import { env } from "./env.js";
import type { DatabaseState, PriceRuleRecord } from "./models.js";

export const DB_FILE = path.join(env.dataDir, "printflow-db.json");
export const UPLOADS_DIR = path.join(env.dataDir, "uploads");

let state: DatabaseState | null = null;

async function createSeedState(): Promise<DatabaseState> {
  const now = new Date().toISOString();
  const adminHash = await argon2.hash(env.adminPassword);
  const staffHash = await argon2.hash("StaffPass123!");

  const priceRules: PriceRuleRecord = {
    id: 1,
    bwSingleA4: 2,
    bwDoubleA4: 3,
    colorSingleA4: 10,
    colorDoubleA4: 18,
    a3Multiplier: 2,
    legalMultiplier: 1.25,
    photo4x6: 25,
    bindingStapled: 5,
    bindingSpiral: 35,
    bindingHardbound: 180,
    laminationSingle: 25,
    laminationDouble: 40,
    bulkThreshold: 50,
    bulkDiscountPct: 10,
    expressFee: 20,
    deliveryBaseFee: 20,
    deliveryPerKm: 8,
    updatedAt: now,
  };

  const adminId = crypto.randomUUID();
  const staffId = crypto.randomUUID();

  // Clean production starting state — zero demo orders, inventory, expenses, or logs.
  return {
    nextTokenNum: 1,
    users: [
      {
        id: adminId,
        email: env.adminEmail.toLowerCase(),
        displayName: "Shop Administrator",
        passwordHash: adminHash,
        role: "ADMIN",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: staffId,
        email: "staff@printflow.local",
        displayName: "Counter Operator",
        passwordHash: staffHash,
        role: "STAFF",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    settings: {
      id: 1,
      shopName: "Vinayaka PrintHub",
      tagline: "Fast, Accurate Smart Printing & Xerox",
      phone: "",
      address: "",
      localUrl: env.shopLocalUrl,
      publicUrl: "",
      storagePath: env.dataDir,
      merchantName: "Vinayaka PrintHub",
      merchantUpiId: "",
      deliveryRadiusKm: 10,
      voiceNotifications: true,
      currencySymbol: "₹",
      isOpen: true,
      closedMessage: "Shop is currently closed. Please check back during working hours.",
      shopImageUrl: "",
      showWelcomePopup: true,
      updatedAt: now,
    },
    priceRules,
    orders: [],
    documents: [],
    printers: [],
    inventory: [],
    expenses: [],
    auditLogs: [],
    notifications: [],
    paperUsageLog: [],
  };
}

export function getUnitMultiplier(unit: string): number {
  const m = unit.match(/\((\d+)\s*[a-zA-Z]+\)/);
  if (m) return Number(m[1]) || 1;
  if (/ream/i.test(unit)) return 500;
  return 1;
}

export function getPaperItemForSize(paperSize: string) {
  const db = getStore();
  const papers = db.inventory.filter((i) => i.category.toLowerCase().includes("paper"));
  if (paperSize === "A3") return papers.find((i) => /a3/i.test(i.name)) ?? papers[0];
  if (paperSize === "PHOTO_4X6") return papers.find((i) => /photo|4x6/i.test(i.name)) ?? papers[0];
  return papers.find((i) => /a4/i.test(i.name)) ?? papers[0];
}

export function ensureItemSheets(item: { unit: string; quantity: number; sheetsRemaining?: number }): number {
  if (typeof item.sheetsRemaining === "number" && Number.isFinite(item.sheetsRemaining)) {
    return item.sheetsRemaining;
  }
  return item.quantity * getUnitMultiplier(item.unit);
}

export async function initStore(): Promise<DatabaseState> {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, "utf-8");
      state = JSON.parse(raw) as DatabaseState;
      if (typeof state.settings.isOpen !== "boolean") state.settings.isOpen = true;
      if (typeof state.settings.closedMessage !== "string") {
        state.settings.closedMessage = "Shop is currently closed. Please check back during working hours.";
      }
      if (typeof state.settings.shopImageUrl !== "string") {
        state.settings.shopImageUrl = "";
      }
      if (typeof state.settings.showWelcomePopup !== "boolean") {
        state.settings.showWelcomePopup = true;
      }
      if (!Array.isArray(state.paperUsageLog)) state.paperUsageLog = [];
      for (const item of state.inventory) {
        if (typeof item.sheetsRemaining !== "number") {
          item.sheetsRemaining = item.quantity * getUnitMultiplier(item.unit);
        }
      }
      return state;
    } catch (err) {
      console.error("Failed to read local DB file, recreating seed state:", err);
    }
  }
  state = await createSeedState();
  saveStore();
  return state;
}

export function getStore(): DatabaseState {
  if (!state) {
    throw new Error("Store not initialized. Call initStore() first.");
  }
  return state;
}

export function saveStore(): void {
  if (!state) return;
  fs.mkdirSync(env.dataDir, { recursive: true });
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), "utf-8");
  fs.renameSync(tmp, DB_FILE);
}

export function nextToken(): string {
  const db = getStore();
  const num = db.nextTokenNum;
  db.nextTokenNum += 1;
  return `PF-${String(num).padStart(3, "0")}`;
}

export function addAudit(
  userId: string | null,
  actorName: string,
  action: string,
  resource: string,
  detail?: Record<string, unknown>
): void {
  const db = getStore();
  db.auditLogs.unshift({
    id: crypto.randomUUID(),
    userId,
    actorName,
    action,
    resource,
    detail,
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 300) db.auditLogs.length = 300;
}

export function addNotification(
  type: "ORDER" | "SYSTEM" | "PAYMENT",
  title: string,
  body: string
): void {
  const db = getStore();
  db.notifications.unshift({
    id: crypto.randomUUID(),
    userId: null,
    type,
    title,
    body,
    readAt: null,
    createdAt: new Date().toISOString(),
  });
  if (db.notifications.length > 100) db.notifications.length = 100;
}
