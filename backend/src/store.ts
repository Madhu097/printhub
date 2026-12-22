import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import argon2 from "argon2";
import { env } from "./env.js";
import { calculateOrderQuote } from "./pricing.js";
import type { DatabaseState, OrderRecord, PriceRuleRecord } from "./models.js";

export const DB_FILE = path.join(env.dataDir, "printflow-db.json");
export const UPLOADS_DIR = path.join(env.dataDir, "uploads");

let state: DatabaseState | null = null;

function isoHoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

function isoDaysAgo(days: number, hourOffset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(10 + hourOffset, Math.floor((days * 17 + hourOffset * 13) % 55), 0, 0);
  return d.toISOString();
}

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

  const makeOrder = (
    token: string,
    customerName: string,
    customerPhone: string,
    source: "CUSTOMER" | "WALK_IN",
    status: OrderRecord["status"],
    paymentStatus: OrderRecord["paymentStatus"],
    paymentMethod: OrderRecord["paymentMethod"],
    paymentRef: string,
    createdAt: string,
    items: Parameters<typeof calculateOrderQuote>[0],
    opts: Parameters<typeof calculateOrderQuote>[2] & { notes?: string; deliveryAddress?: string } = {}
  ): OrderRecord => {
    const q = calculateOrderQuote(items, priceRules, opts);
    return {
      id: crypto.randomUUID(),
      token,
      source,
      customerName,
      customerPhone,
      status,
      fulfillment: opts.fulfillment ?? "PICKUP",
      deliveryAddress: opts.deliveryAddress ?? "",
      deliveryKm: q.deliveryKm,
      deliveryFee: q.deliveryFee,
      isExpress: Boolean(opts.isExpress),
      expressFee: q.expressFee,
      discount: q.discount,
      subtotal: q.subtotal,
      totalAmount: q.totalAmount,
      notes: opts.notes ?? "",
      paymentStatus,
      paymentMethod,
      paymentRef,
      items: q.items,
      createdAt,
      updatedAt: createdAt,
    };
  };

  const orders: OrderRecord[] = [
    makeOrder(
      "PF-108",
      "Rohan Kulkarni",
      "9845011223",
      "CUSTOMER",
      "PENDING",
      "SUBMITTED",
      "UPI",
      "435892110442",
      isoHoursAgo(0.25),
      [
        {
          fileName: "Final_Year_Project_Report.pdf",
          pageCount: 64,
          pageRange: "All",
          copies: 2,
          colorMode: "COLOR",
          sides: "SINGLE",
          paperSize: "A4",
          binding: "SPIRAL",
          lamination: "NONE",
        },
      ],
      { isExpress: true, notes: "Blue transparent front cover please" }
    ),
    makeOrder(
      "PF-107",
      "Ananya Sharma",
      "9900223344",
      "CUSTOMER",
      "PRINTING",
      "VERIFIED",
      "UPI",
      "435891882019",
      isoHoursAgo(0.6),
      [
        {
          fileName: "Semester5_OS_Notes.pdf",
          pageCount: 42,
          pageRange: "All",
          copies: 1,
          colorMode: "BW",
          sides: "DOUBLE",
          paperSize: "A4",
          binding: "STAPLED",
          lamination: "NONE",
        },
      ],
      { notes: "Print 2 slides per page if possible" }
    ),
    makeOrder(
      "PF-106",
      "Vikram Nair",
      "9741155667",
      "CUSTOMER",
      "READY",
      "VERIFIED",
      "UPI",
      "435891405928",
      isoHoursAgo(1.4),
      [
        {
          fileName: "ID_Cards_Set.jpg",
          pageCount: 2,
          pageRange: "All",
          copies: 3,
          colorMode: "COLOR",
          sides: "SINGLE",
          paperSize: "A4",
          binding: "NONE",
          lamination: "DOUBLE",
        },
      ],
      { fulfillment: "PICKUP", notes: "Laminate neatly with trim" }
    ),
    makeOrder(
      "PF-105",
      "Priya Deshmukh",
      "9886712340",
      "WALK_IN",
      "COMPLETED",
      "VERIFIED",
      "CASH",
      "CASH-COUNTER",
      isoHoursAgo(2.8),
      [
        {
          fileName: "Passport_Visa_Forms.pdf",
          pageCount: 6,
          pageRange: "All",
          copies: 2,
          colorMode: "BW",
          sides: "SINGLE",
          paperSize: "A4",
          binding: "NONE",
          lamination: "NONE",
        },
        {
          fileName: "Family_Photo_4x6.png",
          pageCount: 2,
          pageRange: "All",
          copies: 2,
          colorMode: "COLOR",
          sides: "SINGLE",
          paperSize: "PHOTO_4X6",
          binding: "NONE",
          lamination: "NONE",
        },
      ]
    ),
    makeOrder(
      "PF-104",
      "Karthik Reddy",
      "9611229900",
      "CUSTOMER",
      "COMPLETED",
      "VERIFIED",
      "UPI",
      "435812901122",
      isoDaysAgo(1, 2),
      [
        {
          fileName: "Architectural_Poster.pdf",
          pageCount: 4,
          pageRange: "All",
          copies: 5,
          colorMode: "COLOR",
          sides: "SINGLE",
          paperSize: "A3",
          binding: "NONE",
          lamination: "SINGLE",
        },
      ],
      { fulfillment: "DELIVERY", deliveryKm: 3.5, deliveryAddress: "14, MG Road, Indiranagar" }
    ),
    makeOrder(
      "PF-103",
      "Meera Iyer",
      "9448001122",
      "CUSTOMER",
      "COMPLETED",
      "VERIFIED",
      "UPI",
      "435789001234",
      isoDaysAgo(2, 1),
      [
        {
          fileName: "MSc_Thesis_Hardbound.pdf",
          pageCount: 112,
          pageRange: "All",
          copies: 2,
          colorMode: "BW",
          sides: "DOUBLE",
          paperSize: "A4",
          binding: "HARDBOUND",
          lamination: "NONE",
        },
      ]
    ),
    makeOrder(
      "PF-102",
      "Suresh Babu",
      "9844098765",
      "WALK_IN",
      "COMPLETED",
      "VERIFIED",
      "CASH",
      "CASH-COUNTER",
      isoDaysAgo(3, 4),
      [
        {
          fileName: "Legal_Agreement_Draft.pdf",
          pageCount: 28,
          pageRange: "All",
          copies: 3,
          colorMode: "BW",
          sides: "SINGLE",
          paperSize: "LEGAL",
          binding: "STAPLED",
          lamination: "NONE",
        },
      ]
    ),
    makeOrder(
      "PF-101",
      "Neha Verma",
      "9980112288",
      "CUSTOMER",
      "COMPLETED",
      "VERIFIED",
      "UPI",
      "435611223344",
      isoDaysAgo(4, 3),
      [
        {
          fileName: "Event_Flyers_Batch.pdf",
          pageCount: 10,
          pageRange: "All",
          copies: 8,
          colorMode: "COLOR",
          sides: "DOUBLE",
          paperSize: "A4",
          binding: "NONE",
          lamination: "NONE",
        },
      ]
    ),
    makeOrder(
      "PF-100",
      "Arjun Rao",
      "9740998877",
      "WALK_IN",
      "COMPLETED",
      "VERIFIED",
      "CARD",
      "POS-8821",
      isoDaysAgo(5, 2),
      [
        {
          fileName: "Exam_Question_Bank.pdf",
          pageCount: 80,
          pageRange: "All",
          copies: 2,
          colorMode: "BW",
          sides: "DOUBLE",
          paperSize: "A4",
          binding: "SPIRAL",
          lamination: "NONE",
        },
      ]
    ),
    makeOrder(
      "PF-099",
      "Deepika Menon",
      "9880554433",
      "CUSTOMER",
      "COMPLETED",
      "VERIFIED",
      "UPI",
      "435400991122",
      isoDaysAgo(6, 1),
      [
        {
          fileName: "Resume_Portfolio.pdf",
          pageCount: 12,
          pageRange: "All",
          copies: 4,
          colorMode: "COLOR",
          sides: "SINGLE",
          paperSize: "A4",
          binding: "NONE",
          lamination: "NONE",
        },
      ]
    ),
  ];

  const adminId = crypto.randomUUID();
  const staffId = crypto.randomUUID();

  return {
    nextTokenNum: 109,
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
      phone: "+91 98450 12345",
      address: "Shop #12, College Road, Near Bus Stand",
      localUrl: env.shopLocalUrl,
      publicUrl: "",
      storagePath: env.dataDir,
      merchantName: "Vinayaka PrintHub",
      merchantUpiId: "vinayakaprinthub@upi",
      deliveryRadiusKm: 10,
      voiceNotifications: true,
      currencySymbol: "₹",
      isOpen: true,
      closedMessage: "Shop is currently closed. Please check back during working hours.",
      updatedAt: now,
    },
    priceRules,
    orders,
    documents: [],
    printers: [
      {
        id: crypto.randomUUID(),
        name: "Xerox AltaLink B8145",
        model: "High-Speed Mono Laser",
        type: "MONO_LASER",
        status: "PRINTING",
        tonerPct: 78,
        paperPct: 62,
        pagesToday: 428,
        updatedAt: now,
      },
      {
        id: crypto.randomUUID(),
        name: "Canon imageRUNNER C3226",
        model: "Color Laser MFP",
        type: "COLOR_LASER",
        status: "ONLINE",
        tonerPct: 54,
        paperPct: 88,
        pagesToday: 196,
        updatedAt: now,
      },
      {
        id: crypto.randomUUID(),
        name: "HP DesignJet T250",
        model: "A3 / Wide Format Plotter",
        type: "WIDE_FORMAT",
        status: "LOW_PAPER",
        tonerPct: 66,
        paperPct: 18,
        pagesToday: 24,
        updatedAt: now,
      },
      {
        id: crypto.randomUUID(),
        name: "Epson EcoTank L8050",
        model: "6-Color Photo Printer",
        type: "PHOTO",
        status: "ONLINE",
        tonerPct: 91,
        paperPct: 74,
        pagesToday: 32,
        updatedAt: now,
      },
    ],
    inventory: [
      {
        id: crypto.randomUUID(),
        name: "A4 75 GSM Copier Paper",
        category: "Paper",
        unit: "Reams (500 sheets)",
        quantity: 28,
        minLevel: 10,
        unitCost: 265,
        updatedAt: now,
      },
      {
        id: crypto.randomUUID(),
        name: "A3 100 GSM Paper",
        category: "Paper",
        unit: "Reams (500 sheets)",
        quantity: 4,
        minLevel: 5,
        unitCost: 540,
        updatedAt: now,
      },
      {
        id: crypto.randomUUID(),
        name: "Black Laser Toner Cartridge",
        category: "Toner & Ink",
        unit: "Cartridges",
        quantity: 6,
        minLevel: 3,
        unitCost: 1450,
        updatedAt: now,
      },
      {
        id: crypto.randomUUID(),
        name: "CMY Color Toner Set",
        category: "Toner & Ink",
        unit: "Sets",
        quantity: 2,
        minLevel: 3,
        unitCost: 3900,
        updatedAt: now,
      },
      {
        id: crypto.randomUUID(),
        name: "Spiral Binding Coils (Mixed)",
        category: "Finishing",
        unit: "Packs (50 pcs)",
        quantity: 12,
        minLevel: 4,
        unitCost: 210,
        updatedAt: now,
      },
      {
        id: crypto.randomUUID(),
        name: "A4 Lamination Pouches 125mic",
        category: "Finishing",
        unit: "Boxes (100 pcs)",
        quantity: 7,
        minLevel: 3,
        unitCost: 380,
        updatedAt: now,
      },
      {
        id: crypto.randomUUID(),
        name: "4x6 Glossy Photo Paper",
        category: "Paper",
        unit: "Packs (100 sheets)",
        quantity: 5,
        minLevel: 3,
        unitCost: 290,
        updatedAt: now,
      },
    ],
    expenses: [
      {
        id: crypto.randomUUID(),
        title: "JK Copier A4 Paper (10 Reams)",
        category: "Paper",
        amount: 2650,
        note: "Monthly wholesale stock",
        date: isoDaysAgo(1, 0),
        createdAt: isoDaysAgo(1, 0),
      },
      {
        id: crypto.randomUUID(),
        title: "Canon Color Toner Refill",
        category: "Toner & Ink",
        amount: 1850,
        note: "Cyan & Magenta cartridges",
        date: isoDaysAgo(3, 0),
        createdAt: isoDaysAgo(3, 0),
      },
      {
        id: crypto.randomUUID(),
        title: "Spiral Coils & Cover Sheets",
        category: "Finishing",
        amount: 640,
        note: "Clear + blue covers",
        date: isoDaysAgo(4, 0),
        createdAt: isoDaysAgo(4, 0),
      },
      {
        id: crypto.randomUUID(),
        title: "Electricity Bill (Shop Meter)",
        category: "Utilities",
        amount: 1420,
        note: "Monthly power usage",
        date: isoDaysAgo(6, 0),
        createdAt: isoDaysAgo(6, 0),
      },
    ],
    auditLogs: [
      {
        id: crypto.randomUUID(),
        userId: adminId,
        actorName: "Shop Administrator",
        action: "SYSTEM_INIT",
        resource: "database",
        detail: { message: "Initial PrintFlow workspace seeded" },
        createdAt: isoHoursAgo(3),
      },
      {
        id: crypto.randomUUID(),
        userId: staffId,
        actorName: "Counter Operator",
        action: "PAYMENT_VERIFY",
        resource: "order:PF-107",
        detail: { method: "UPI", ref: "435891882019" },
        createdAt: isoHoursAgo(0.5),
      },
    ],
    notifications: [
      {
        id: crypto.randomUUID(),
        userId: null,
        type: "ORDER",
        title: "New Express Order PF-108",
        body: "Rohan Kulkarni uploaded Final_Year_Project_Report.pdf (64 pages, 2 copies).",
        readAt: null,
        createdAt: isoHoursAgo(0.25),
      },
      {
        id: crypto.randomUUID(),
        userId: null,
        type: "PAYMENT",
        title: "UPI Reference Submitted",
        body: "Order PF-108 submitted UTR 435892110442 for manual verification.",
        readAt: null,
        createdAt: isoHoursAgo(0.2),
      },
      {
        id: crypto.randomUUID(),
        userId: null,
        type: "SYSTEM",
        title: "Low Stock Alert: A3 Paper",
        body: "Only 4 reams remaining (minimum threshold: 5).",
        readAt: null,
        createdAt: isoHoursAgo(1.8),
      },
    ],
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
