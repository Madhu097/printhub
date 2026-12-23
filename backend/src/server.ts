import "./types.js";
import express, { type Request, type Response, type NextFunction } from "express";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import cors from "cors";
import argon2 from "argon2";
import QRCode from "qrcode";
import { Server } from "socket.io";
import { createServer } from "node:http";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { env } from "./env.js";
import { requireAdmin, requireAuth } from "./auth.js";
import {
  UPLOADS_DIR,
  addAudit,
  addNotification,
  ensureItemSheets,
  getPaperItemForSize,
  getStore,
  getUnitMultiplier,
  initStore,
  nextToken,
  saveStore,
} from "./store.js";
import { calculateOrderQuote, detectPdfPageCount, round2 } from "./pricing.js";
import type {
  FulfillmentType,
  OrderItemInput,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PrinterStatus,
  Role,
} from "./models.js";

await initStore();

let postgresConnected = false;
if (env.databaseUrl) {
  try {
    const { prisma } = await import("./prisma.js");
    await prisma.$queryRaw`SELECT 1`;
    postgresConnected = true;
    console.log("PostgreSQL connection verified.");
  } catch (err) {
    console.warn("PostgreSQL unreachable; running on persistent local JSON store.", (err as Error).message);
  }
} else {
  console.log(`Running on persistent local store: ${env.dataDir}`);
}

const allowedOrigins = env.frontendOrigin
  .split(",")
  .map((s) => s.trim().replace(/\/$/, ""))
  .filter(Boolean);

const corsOriginCheck = (
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void
) => {
  if (!origin) return callback(null, true);
  const clean = origin.replace(/\/$/, "");
  if (allowedOrigins.includes(clean) || allowedOrigins.includes("*")) {
    return callback(null, true);
  }
  return callback(null, false);
};

const app = express();
app.set("trust proxy", 1);
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: corsOriginCheck, credentials: true },
});

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
    frameguard: false,
  })
);
app.use(cors({ origin: corsOriginCheck, credentials: true }));
app.use(express.json({ limit: "25mb" }));
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 600,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  })
);

const isHttpsCookie = process.env.FORCE_SECURE_COOKIE === "true";

const sessionConfig: session.SessionOptions = {
  secret: env.sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: isHttpsCookie ? "none" : "lax",
    secure: isHttpsCookie,
    maxAge: 12 * 60 * 60 * 1000,
  },
};

if (postgresConnected && env.databaseUrl) {
  const PgStore = connectPgSimple(session);
  sessionConfig.store = new PgStore({ conString: env.databaseUrl, createTableIfMissing: true });
}

app.use(session(sessionConfig));

// Hydrate req.session.user from Authorization: Bearer token when cookies are blocked
app.use((req, _res, next) => {
  if (!req.session.user) {
    const auth = req.headers.authorization;
    if (auth && auth.startsWith("Bearer ")) {
      const parsed = verifyAuthToken(auth.slice(7).trim());
      if (parsed) {
        req.session.user = {
          id: parsed.id,
          role: parsed.role,
          email: parsed.email,
          displayName: parsed.displayName,
        };
      }
    }
  }
  next();
});

const safeHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

function sanitizeUser(u: {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
}) {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    role: u.role,
    isActive: u.isActive,
    createdAt: u.createdAt,
  };
}

// Signed stateless auth token fallback so cross-origin Vercel -> Render logins
// work reliably even when browsers block third-party cookies.
interface TokenPayload {
  id: string;
  role: Role;
  email: string;
  displayName: string;
  exp: number;
}

function signAuthToken(user: { id: string; role: Role; email: string; displayName: string }): string {
  const payload: TokenPayload = { ...user, exp: Date.now() + 12 * 60 * 60 * 1000 };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", env.sessionSecret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verifyAuthToken(token: string): TokenPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expected = crypto.createHmac("sha256", env.sessionSecret).update(body).digest("base64url");
    if (sig.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TokenPayload;
    if (!data.exp || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

function buildUpiLink(upiId: string, merchantName: string, amount: number, token: string): string {
  const params = new URLSearchParams({
    pa: upiId,
    pn: merchantName,
    am: amount.toFixed(2),
    cu: "INR",
    tn: `PrintFlow Order ${token}`,
  });
  return `upi://pay?${params.toString()}`;
}

// ---------------------------------------------------------------------------
// Health & Public Config
// ---------------------------------------------------------------------------
app.get(
  "/api/health",
  safeHandler((_req, res) => {
    const db = getStore();
    res.json({
      status: "ok",
      storageMode: postgresConnected ? "POSTGRESQL" : "LOCAL_STORE",
      database: postgresConnected ? "connected" : "local-persistent-json",
      ordersCount: db.orders.length,
      activeQueue: db.orders.filter((o) => ["PENDING", "PRINTING", "READY"].includes(o.status)).length,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  })
);

app.get(
  "/api/public/config",
  safeHandler((_req, res) => {
    const db = getStore();
    res.json({
      shopName: db.settings.shopName,
      tagline: db.settings.tagline,
      phone: db.settings.phone,
      address: db.settings.address,
      merchantName: db.settings.merchantName,
      merchantUpiId: db.settings.merchantUpiId,
      deliveryRadiusKm: db.settings.deliveryRadiusKm,
      currencySymbol: db.settings.currencySymbol || "₹",
      isOpen: db.settings.isOpen !== false,
      closedMessage:
        db.settings.closedMessage || "Shop is currently closed. Please check back during working hours.",
      shopImageUrl: db.settings.shopImageUrl || "",
      showWelcomePopup: db.settings.showWelcomePopup !== false,
      priceRules: db.priceRules,
      printersOnline: db.printers.filter((p) => p.status !== "OFFLINE").length,
      activeQueue: db.orders.filter((o) => ["PENDING", "PRINTING"].includes(o.status)).length,
    });
  })
);

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
app.post(
  "/api/auth/login",
  rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }),
  safeHandler(async (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }
    const db = getStore();
    const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || !user.isActive || !(await argon2.verify(user.passwordHash, password))) {
      return res.status(401).json({ error: "Invalid email or password" });
    }
    req.session.user = {
      id: user.id,
      role: user.role,
      email: user.email,
      displayName: user.displayName,
    };
    const token = signAuthToken(req.session.user);
    addAudit(user.id, user.displayName, "LOGIN", "session", { email: user.email });
    saveStore();
    res.json({ user: req.session.user, token });
  })
);

app.post(
  "/api/auth/logout",
  safeHandler((req, res) => {
    const user = req.session.user;
    if (user) {
      addAudit(user.id, user.displayName, "LOGOUT", "session");
      saveStore();
    }
    req.session.destroy(() => res.status(204).end());
  })
);

app.get("/api/auth/me", (req, res) => {
  res.json({ user: req.session.user ?? null });
});

app.post(
  "/api/auth/change-password",
  requireAuth,
  rateLimit({ windowMs: 15 * 60 * 1000, limit: 15 }),
  safeHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: "Current password and new password are required" });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: "New password must be at least 8 characters" });
    }
    const db = getStore();
    const user = db.users.find((u) => u.id === req.session.user!.id);
    if (!user) return res.status(404).json({ error: "Account not found" });

    const ok = await argon2.verify(user.passwordHash, currentPassword);
    if (!ok) {
      return res.status(401).json({ error: "Current password is incorrect" });
    }

    user.passwordHash = await argon2.hash(newPassword);
    user.updatedAt = new Date().toISOString();
    addAudit(user.id, user.displayName, "PASSWORD_CHANGE", "account", { email: user.email });
    saveStore();
    res.json({ ok: true });
  })
);

// ---------------------------------------------------------------------------
// File Uploads & Previews (local private storage)
// ---------------------------------------------------------------------------
const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
]);

app.post(
  "/api/uploads",
  safeHandler((req, res) => {
    const { fileName, mimeType, dataBase64 } = req.body as {
      fileName?: string;
      mimeType?: string;
      dataBase64?: string;
    };
    if (!fileName || !dataBase64) {
      return res.status(400).json({ error: "fileName and dataBase64 are required" });
    }
    const cleanMime = mimeType && ALLOWED_MIME.has(mimeType) ? mimeType : "application/octet-stream";
    const stripped = dataBase64.includes(",") ? dataBase64.split(",")[1] : dataBase64;
    const buffer = Buffer.from(stripped, "base64");
    if (buffer.length === 0) {
      return res.status(400).json({ error: "Uploaded file is empty" });
    }
    if (buffer.length > 20 * 1024 * 1024) {
      return res.status(413).json({ error: "File exceeds 20 MB limit" });
    }

    const id = crypto.randomUUID();
    const safeExt = path.extname(fileName).replace(/[^a-zA-Z0-9.]/g, "").slice(0, 10) || ".bin";
    const storedName = `${id}${safeExt}`;
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    fs.writeFileSync(path.join(UPLOADS_DIR, storedName), buffer);

    const isPdf = cleanMime === "application/pdf" || safeExt.toLowerCase() === ".pdf";
    const pageCount = isPdf ? detectPdfPageCount(buffer) : 1;

    const db = getStore();
    const doc = {
      id,
      originalName: path.basename(fileName),
      storedName,
      mimeType: cleanMime,
      sizeBytes: buffer.length,
      pageCount,
      createdAt: new Date().toISOString(),
    };
    db.documents.unshift(doc);
    saveStore();

    res.status(201).json({
      ...doc,
      previewUrl: `/api/uploads/${doc.id}`,
    });
  })
);

app.get(
  "/api/uploads/:id",
  safeHandler((req, res) => {
    const db = getStore();
    const doc = db.documents.find((d) => d.id === req.params.id);
    if (!doc) return res.status(404).json({ error: "Document not found" });
    const filePath = path.join(UPLOADS_DIR, doc.storedName);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: "File missing on disk" });
    res.setHeader("Content-Type", doc.mimeType);
    const disp = req.query.download === "1" ? "attachment" : "inline";
    res.setHeader("Content-Disposition", `${disp}; filename="${doc.originalName.replace(/"/g, "")}"`);
    res.sendFile(filePath);
  })
);

// ---------------------------------------------------------------------------
// Pricing Engine
// ---------------------------------------------------------------------------
app.post(
  "/api/pricing/calculate",
  safeHandler((req, res) => {
    const { items, isExpress, fulfillment, deliveryKm } = req.body as {
      items?: OrderItemInput[];
      isExpress?: boolean;
      fulfillment?: FulfillmentType;
      deliveryKm?: number;
    };
    if (!Array.isArray(items) || items.length === 0) {
      return res.json({
        items: [],
        totalPages: 0,
        subtotal: 0,
        discount: 0,
        bulkApplied: false,
        expressFee: 0,
        deliveryKm: 0,
        deliveryFee: 0,
        totalAmount: 0,
      });
    }
    const db = getStore();
    res.json(calculateOrderQuote(items, db.priceRules, { isExpress, fulfillment, deliveryKm }));
  })
);

// ---------------------------------------------------------------------------
// Orders (Public creation & tracking + Staff queue management)
// ---------------------------------------------------------------------------
app.post(
  "/api/orders",
  safeHandler(async (req, res) => {
    const body = req.body as {
      customerName?: string;
      customerPhone?: string;
      source?: "CUSTOMER" | "WALK_IN";
      fulfillment?: FulfillmentType;
      deliveryAddress?: string;
      deliveryKm?: number;
      isExpress?: boolean;
      notes?: string;
      paymentMethod?: PaymentMethod;
      paymentStatus?: PaymentStatus;
      paymentRef?: string;
      items?: OrderItemInput[];
    };

    if (!body.customerName?.trim()) {
      return res.status(400).json({ error: "Customer name is required" });
    }
    if (!Array.isArray(body.items) || body.items.length === 0) {
      return res.status(400).json({ error: "Add at least one document or print item" });
    }

    const db = getStore();
    const isWalkIn = body.source === "WALK_IN" && Boolean(req.session.user);
    if (!isWalkIn && db.settings.isOpen === false) {
      return res.status(400).json({
        error:
          db.settings.closedMessage ||
          "Shop is currently closed. Please check back during working hours.",
      });
    }
    const quote = calculateOrderQuote(body.items, db.priceRules, {
      isExpress: body.isExpress,
      fulfillment: body.fulfillment,
      deliveryKm: body.deliveryKm,
    });

    const token = nextToken();
    const now = new Date().toISOString();
    const paymentMethod: PaymentMethod =
      body.paymentMethod === "CASH" || body.paymentMethod === "CARD" ? body.paymentMethod : "UPI";
    const paymentStatus: PaymentStatus =
      isWalkIn && body.paymentStatus === "VERIFIED"
        ? "VERIFIED"
        : body.paymentRef?.trim()
          ? "SUBMITTED"
          : "UNPAID";

    const order = {
      id: crypto.randomUUID(),
      token,
      source: isWalkIn ? ("WALK_IN" as const) : ("CUSTOMER" as const),
      customerName: body.customerName.trim(),
      customerPhone: (body.customerPhone ?? "").trim(),
      status: "PENDING" as OrderStatus,
      fulfillment: (body.fulfillment === "DELIVERY" ? "DELIVERY" : "PICKUP") as FulfillmentType,
      deliveryAddress: (body.deliveryAddress ?? "").trim(),
      deliveryKm: quote.deliveryKm,
      deliveryFee: quote.deliveryFee,
      isExpress: Boolean(body.isExpress),
      expressFee: quote.expressFee,
      discount: quote.discount,
      subtotal: quote.subtotal,
      totalAmount: quote.totalAmount,
      notes: (body.notes ?? "").trim(),
      paymentStatus,
      paymentMethod,
      paymentRef: (body.paymentRef ?? "").trim(),
      items: quote.items,
      createdAt: now,
      updatedAt: now,
    };

    db.orders.unshift(order);
    addNotification(
      "ORDER",
      `New ${order.isExpress ? "Express " : ""}Order ${order.token}`,
      `${order.customerName} — ${quote.totalPages} pages · ${db.settings.currencySymbol}${order.totalAmount.toFixed(2)}`
    );
    if (req.session.user) {
      addAudit(req.session.user.id, req.session.user.displayName, "CREATE_ORDER", `order:${order.token}`, {
        totalAmount: order.totalAmount,
        source: order.source,
      });
    }
    saveStore();
    io.emit("order:created", order);

    let upiQrImage = "";
    let upiLink = "";
    if (db.settings.merchantUpiId && order.totalAmount > 0) {
      upiLink = buildUpiLink(
        db.settings.merchantUpiId,
        db.settings.merchantName || db.settings.shopName,
        order.totalAmount,
        order.token
      );
      upiQrImage = await QRCode.toDataURL(upiLink, { errorCorrectionLevel: "M", margin: 2, width: 280 });
    }

    res.status(201).json({ order, upiLink, upiQrImage });
  })
);

app.get(
  "/api/orders/track/:token",
  safeHandler(async (req, res) => {
    const db = getStore();
    const t = req.params.token.trim().toUpperCase();
    const order = db.orders.find((o) => o.token.toUpperCase() === t);
    if (!order) return res.status(404).json({ error: `Order ${t} not found` });

    let upiQrImage = "";
    let upiLink = "";
    if (db.settings.merchantUpiId && order.totalAmount > 0) {
      upiLink = buildUpiLink(
        db.settings.merchantUpiId,
        db.settings.merchantName || db.settings.shopName,
        order.totalAmount,
        order.token
      );
      upiQrImage = await QRCode.toDataURL(upiLink, { errorCorrectionLevel: "M", margin: 2, width: 280 });
    }
    res.json({ order, upiLink, upiQrImage });
  })
);

app.post(
  "/api/orders/:id/submit-payment",
  safeHandler((req, res) => {
    const { paymentRef } = req.body as { paymentRef?: string };
    if (!paymentRef?.trim()) {
      return res.status(400).json({ error: "Enter a valid UPI transaction / UTR reference" });
    }
    const db = getStore();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) return res.status(404).json({ error: "Order not found" });

    order.paymentRef = paymentRef.trim();
    order.paymentMethod = "UPI";
    order.paymentStatus = "SUBMITTED";
    order.updatedAt = new Date().toISOString();

    addNotification(
      "PAYMENT",
      `UPI Reference Submitted (${order.token})`,
      `${order.customerName} submitted UTR ${order.paymentRef} for manual verification.`
    );
    saveStore();
    io.emit("order:updated", order);
    res.json({ order });
  })
);

app.get(
  "/api/orders/:id/upi-qr",
  safeHandler(async (req, res) => {
    const db = getStore();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) return res.status(404).json({ error: "Order not found" });
    if (!db.settings.merchantUpiId) {
      return res.status(400).json({ error: "Configure a Merchant UPI ID in Settings first" });
    }
    const upiLink = buildUpiLink(
      db.settings.merchantUpiId,
      db.settings.merchantName || db.settings.shopName,
      order.totalAmount,
      order.token
    );
    const image = await QRCode.toDataURL(upiLink, { errorCorrectionLevel: "M", margin: 2, width: 320 });
    res.json({ upiLink, image });
  })
);

app.get(
  "/api/orders",
  requireAuth,
  safeHandler((req, res) => {
    const db = getStore();
    const status = typeof req.query.status === "string" ? req.query.status.toUpperCase() : "";
    const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    let list = db.orders;
    if (status && status !== "ALL") {
      list = list.filter((o) => o.status === status);
    }
    if (q) {
      list = list.filter(
        (o) =>
          o.token.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.customerPhone.toLowerCase().includes(q) ||
          o.items.some((i) => i.fileName.toLowerCase().includes(q))
      );
    }
    res.json(
      list.map((o) => ({
        ...o,
        items: o.items.map((item) => {
          const doc = item.documentId ? db.documents.find((d) => d.id === item.documentId) : undefined;
          return doc ? { ...item, mimeType: doc.mimeType, previewUrl: `/api/uploads/${doc.id}` } : item;
        }),
      }))
    );
  })
);

app.patch(
  "/api/orders/:id/status",
  requireAuth,
  safeHandler((req, res) => {
    const { status } = req.body as { status?: OrderStatus };
    const allowed: OrderStatus[] = ["PENDING", "PRINTING", "READY", "COMPLETED", "CANCELLED"];
    if (!status || !allowed.includes(status)) {
      return res.status(400).json({ error: "Invalid order status" });
    }
    const db = getStore();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) return res.status(404).json({ error: "Order not found" });

    const prev = order.status;
    order.status = status;
    order.updatedAt = new Date().toISOString();

    if (status === "COMPLETED" && prev !== "COMPLETED") {
      const totalPages = order.items.reduce((s, i) => s + i.effectivePages * i.copies, 0);
      const primaryPrinter = db.printers.find((p) => p.status !== "OFFLINE");
      if (primaryPrinter) {
        primaryPrinter.pagesToday += totalPages;
        const trayCap =
          primaryPrinter.type === "MONO_LASER"
            ? 550
            : primaryPrinter.type === "COLOR_LASER"
              ? 500
              : primaryPrinter.type === "WIDE_FORMAT"
                ? 150
                : 100;
        const sheetsTotalForPrinter = order.items.reduce((s, i) => {
          const perCopy = i.sides === "DOUBLE" ? Math.ceil(i.effectivePages / 2) : i.effectivePages;
          return s + perCopy * i.copies;
        }, 0);
        const pctDrop = Math.max(1, Math.round((sheetsTotalForPrinter / trayCap) * 100));
        primaryPrinter.paperPct = Math.max(0, primaryPrinter.paperPct - pctDrop);
        primaryPrinter.tonerPct = Math.max(0, primaryPrinter.tonerPct - Math.max(1, Math.round(totalPages / 50)));
        if (primaryPrinter.paperPct <= 20 && primaryPrinter.status !== "OFFLINE") {
          primaryPrinter.status = "LOW_PAPER";
        }
        primaryPrinter.updatedAt = new Date().toISOString();
      }

      // Deduct exact sheets used per paper type from inventory
      if (!Array.isArray(db.paperUsageLog)) db.paperUsageLog = [];
      const usageSummary: string[] = [];
      for (const item of order.items) {
        const sheetsUsed =
          (item.sides === "DOUBLE" ? Math.ceil(item.effectivePages / 2) : item.effectivePages) *
          item.copies;
        const paperItem = getPaperItemForSize(item.paperSize);
        if (paperItem && sheetsUsed > 0) {
          const mult = getUnitMultiplier(paperItem.unit);
          const beforeSheets = ensureItemSheets(paperItem);
          const afterSheets = Math.max(0, beforeSheets - sheetsUsed);
          paperItem.sheetsRemaining = afterSheets;
          paperItem.quantity = Math.floor(afterSheets / mult);
          paperItem.updatedAt = new Date().toISOString();
          db.paperUsageLog.unshift({
            id: crypto.randomUUID(),
            token: order.token,
            customerName: order.customerName,
            itemName: paperItem.name,
            sheetsUsed,
            sheetsLeftAfter: afterSheets,
            createdAt: new Date().toISOString(),
          });
          usageSummary.push(`${sheetsUsed} sheets used (${afterSheets.toLocaleString("en-IN")} ${paperItem.name} left)`);
        }
      }
      if (db.paperUsageLog.length > 50) db.paperUsageLog.length = 50;
      if (usageSummary.length > 0) {
        addNotification("SYSTEM", `Printed ${order.token} — Stock Updated`, usageSummary.join(" · "));
      }
      io.emit("inventory:updated");
      io.emit("printer:updated");
    }

    addAudit(req.session.user!.id, req.session.user!.displayName, "ORDER_STATUS", `order:${order.token}`, {
      from: prev,
      to: status,
    });
    saveStore();
    io.emit("order:updated", order);
    res.json(order);
  })
);

app.patch(
  "/api/orders/:id/payment",
  requireAuth,
  safeHandler((req, res) => {
    const { paymentStatus, paymentMethod, paymentRef } = req.body as {
      paymentStatus?: PaymentStatus;
      paymentMethod?: PaymentMethod;
      paymentRef?: string;
    };
    const db = getStore();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) return res.status(404).json({ error: "Order not found" });

    if (paymentStatus) order.paymentStatus = paymentStatus;
    if (paymentMethod) order.paymentMethod = paymentMethod;
    if (typeof paymentRef === "string") order.paymentRef = paymentRef.trim();
    order.updatedAt = new Date().toISOString();

    addAudit(req.session.user!.id, req.session.user!.displayName, "PAYMENT_UPDATE", `order:${order.token}`, {
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod,
      paymentRef: order.paymentRef,
    });
    saveStore();
    io.emit("order:updated", order);
    res.json(order);
  })
);

// ---------------------------------------------------------------------------
// Analytics Summary
// ---------------------------------------------------------------------------
app.get(
  "/api/analytics/summary",
  requireAuth,
  safeHandler((_req, res) => {
    const db = getStore();
    const todayStr = new Date().toISOString().slice(0, 10);

    const validOrders = db.orders.filter((o) => o.status !== "CANCELLED");
    const todayOrders = validOrders.filter((o) => o.createdAt.slice(0, 10) === todayStr);

    const totalRevenue = round2(validOrders.reduce((s, o) => s + o.totalAmount, 0));
    const todayRevenue = round2(todayOrders.reduce((s, o) => s + o.totalAmount, 0));
    const verifiedRevenue = round2(
      validOrders.filter((o) => o.paymentStatus === "VERIFIED").reduce((s, o) => s + o.totalAmount, 0)
    );
    const totalExpenses = round2(db.expenses.reduce((s, e) => s + e.amount, 0));
    const netProfit = round2(totalRevenue - totalExpenses);

    const totalPagesPrinted = validOrders.reduce(
      (s, o) => s + o.items.reduce((p, i) => p + i.effectivePages * i.copies, 0),
      0
    );

    const statusCounts: Record<OrderStatus, number> = {
      PENDING: 0,
      PRINTING: 0,
      READY: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    };
    for (const o of db.orders) {
      statusCounts[o.status] += 1;
    }

    // Last 7 days trend
    const dailyTrend: Array<{ date: string; label: string; revenue: number; orders: number }> = [];
    for (let d = 6; d >= 0; d--) {
      const dt = new Date();
      dt.setDate(dt.getDate() - d);
      const key = dt.toISOString().slice(0, 10);
      const label = dt.toLocaleDateString("en-IN", { weekday: "short" });
      const dayOrders = validOrders.filter((o) => o.createdAt.slice(0, 10) === key);
      dailyTrend.push({
        date: key,
        label,
        revenue: round2(dayOrders.reduce((s, o) => s + o.totalAmount, 0)),
        orders: dayOrders.length,
      });
    }

    const lowStockItems = db.inventory.filter((item) => item.quantity <= item.minLevel);
    const pendingPayments = validOrders.filter(
      (o) => o.paymentStatus === "SUBMITTED" || o.paymentStatus === "UNPAID"
    ).length;

    const paymentBreakdown = {
      UPI: round2(validOrders.filter((o) => o.paymentMethod === "UPI").reduce((s, o) => s + o.totalAmount, 0)),
      CASH: round2(validOrders.filter((o) => o.paymentMethod === "CASH").reduce((s, o) => s + o.totalAmount, 0)),
      CARD: round2(validOrders.filter((o) => o.paymentMethod === "CARD").reduce((s, o) => s + o.totalAmount, 0)),
    };

    res.json({
      todayOrders: todayOrders.length,
      todayRevenue,
      totalOrders: validOrders.length,
      totalRevenue,
      verifiedRevenue,
      totalExpenses,
      netProfit,
      totalPagesPrinted,
      activeQueue: statusCounts.PENDING + statusCounts.PRINTING + statusCounts.READY,
      pendingPayments,
      statusCounts,
      dailyTrend,
      lowStockCount: lowStockItems.length,
      lowStockItems,
      printersOnline: db.printers.filter((p) => p.status !== "OFFLINE").length,
      printersTotal: db.printers.length,
      paymentBreakdown,
    });
  })
);

// ---------------------------------------------------------------------------
// Printers
// ---------------------------------------------------------------------------
app.get("/api/printers", requireAuth, (_req, res) => {
  res.json(getStore().printers);
});

app.post(
  "/api/printers",
  requireAdmin,
  safeHandler((req, res) => {
    const { name, model, type } = req.body as {
      name?: string;
      model?: string;
      type?: "MONO_LASER" | "COLOR_LASER" | "WIDE_FORMAT" | "PHOTO";
    };
    if (!name?.trim()) return res.status(400).json({ error: "Printer name is required" });
    const db = getStore();
    const printer = {
      id: crypto.randomUUID(),
      name: name.trim(),
      model: (model ?? "Laser Printer").trim(),
      type: type ?? "MONO_LASER",
      status: "ONLINE" as PrinterStatus,
      tonerPct: 100,
      paperPct: 100,
      pagesToday: 0,
      updatedAt: new Date().toISOString(),
    };
    db.printers.push(printer);
    addAudit(req.session.user!.id, req.session.user!.displayName, "CREATE_PRINTER", printer.name);
    saveStore();
    io.emit("printer:updated", printer);
    res.status(201).json(printer);
  })
);

app.patch(
  "/api/printers/:id",
  requireAuth,
  safeHandler((req, res) => {
    const db = getStore();
    const printer = db.printers.find((p) => p.id === req.params.id);
    if (!printer) return res.status(404).json({ error: "Printer not found" });
    const { status, tonerPct, paperPct, name, model } = req.body as Partial<typeof printer>;
    if (status) printer.status = status;
    if (typeof tonerPct === "number") printer.tonerPct = Math.max(0, Math.min(100, Math.round(tonerPct)));
    if (typeof paperPct === "number") printer.paperPct = Math.max(0, Math.min(100, Math.round(paperPct)));
    if (name?.trim()) printer.name = name.trim();
    if (model?.trim()) printer.model = model.trim();
    printer.updatedAt = new Date().toISOString();
    saveStore();
    io.emit("printer:updated", printer);
    res.json(printer);
  })
);

app.delete(
  "/api/printers/:id",
  requireAdmin,
  safeHandler((req, res) => {
    const db = getStore();
    db.printers = db.printers.filter((p) => p.id !== req.params.id);
    saveStore();
    io.emit("printer:updated");
    res.status(204).end();
  })
);

// ---------------------------------------------------------------------------
// Inventory
// ---------------------------------------------------------------------------
app.get("/api/inventory", requireAuth, (_req, res) => {
  const db = getStore();
  res.json(
    db.inventory.map((i) => ({
      ...i,
      sheetsRemaining: ensureItemSheets(i),
    }))
  );
});

app.get("/api/inventory/usage", requireAuth, (_req, res) => {
  const db = getStore();
  res.json(db.paperUsageLog ?? []);
});

app.post(
  "/api/inventory",
  requireAuth,
  safeHandler((req, res) => {
    const { name, category, unit, quantity, minLevel, unitCost } = req.body as {
      name?: string;
      category?: string;
      unit?: string;
      quantity?: number;
      minLevel?: number;
      unitCost?: number;
    };
    if (!name?.trim()) return res.status(400).json({ error: "Item name is required" });
    const db = getStore();
    const item = {
      id: crypto.randomUUID(),
      name: name.trim(),
      category: (category ?? "Paper").trim(),
      unit: (unit ?? "Units").trim(),
      quantity: Math.max(0, Math.round(Number(quantity) || 0)),
      sheetsRemaining: Math.max(0, Math.round(Number(quantity) || 0)) * getUnitMultiplier((unit ?? "Units").trim()),
      minLevel: Math.max(0, Math.round(Number(minLevel) || 5)),
      unitCost: round2(Math.max(0, Number(unitCost) || 0)),
      updatedAt: new Date().toISOString(),
    };
    db.inventory.unshift(item);
    addAudit(req.session.user!.id, req.session.user!.displayName, "CREATE_INVENTORY", item.name);
    saveStore();
    io.emit("inventory:updated", item);
    res.status(201).json(item);
  })
);

app.patch(
  "/api/inventory/:id",
  requireAuth,
  safeHandler((req, res) => {
    const db = getStore();
    const item = db.inventory.find((i) => i.id === req.params.id);
    if (!item) return res.status(404).json({ error: "Inventory item not found" });
    const { quantity, minLevel, unitCost, name } = req.body as Partial<typeof item>;
    if (typeof quantity === "number") {
      item.quantity = Math.max(0, Math.round(quantity));
      item.sheetsRemaining = item.quantity * getUnitMultiplier(item.unit);
    }
    if (typeof minLevel === "number") item.minLevel = Math.max(0, Math.round(minLevel));
    if (typeof unitCost === "number") item.unitCost = round2(Math.max(0, unitCost));
    if (name?.trim()) item.name = name.trim();
    item.updatedAt = new Date().toISOString();
    saveStore();
    io.emit("inventory:updated", item);
    res.json(item);
  })
);

app.delete(
  "/api/inventory/:id",
  requireAdmin,
  safeHandler((req, res) => {
    const db = getStore();
    db.inventory = db.inventory.filter((i) => i.id !== req.params.id);
    saveStore();
    io.emit("inventory:updated");
    res.status(204).end();
  })
);

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------
app.get("/api/expenses", requireAuth, (_req, res) => {
  res.json(getStore().expenses);
});

app.post(
  "/api/expenses",
  requireAuth,
  safeHandler((req, res) => {
    const { title, category, amount, note, date } = req.body as {
      title?: string;
      category?: string;
      amount?: number;
      note?: string;
      date?: string;
    };
    if (!title?.trim() || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({ error: "Valid title and positive amount are required" });
    }
    const db = getStore();
    const now = new Date().toISOString();
    const expense = {
      id: crypto.randomUUID(),
      title: title.trim(),
      category: (category ?? "Supplies").trim(),
      amount: round2(Number(amount)),
      note: (note ?? "").trim(),
      date: date || now,
      createdAt: now,
    };
    db.expenses.unshift(expense);
    addAudit(req.session.user!.id, req.session.user!.displayName, "CREATE_EXPENSE", expense.title, {
      amount: expense.amount,
    });
    saveStore();
    res.status(201).json(expense);
  })
);

app.delete(
  "/api/expenses/:id",
  requireAdmin,
  safeHandler((req, res) => {
    const db = getStore();
    db.expenses = db.expenses.filter((e) => e.id !== req.params.id);
    saveStore();
    res.status(204).end();
  })
);

// ---------------------------------------------------------------------------
// Pricing Rules
// ---------------------------------------------------------------------------
app.get("/api/pricing-rules", requireAuth, (_req, res) => {
  res.json(getStore().priceRules);
});

app.put(
  "/api/pricing-rules",
  requireAdmin,
  safeHandler((req, res) => {
    const db = getStore();
    const body = req.body as Record<string, unknown>;
    const numericKeys = [
      "bwSingleA4",
      "bwDoubleA4",
      "colorSingleA4",
      "colorDoubleA4",
      "a3Multiplier",
      "legalMultiplier",
      "photo4x6",
      "bindingStapled",
      "bindingSpiral",
      "bindingHardbound",
      "laminationSingle",
      "laminationDouble",
      "bulkThreshold",
      "bulkDiscountPct",
      "expressFee",
      "deliveryBaseFee",
      "deliveryPerKm",
    ] as const;
    for (const key of numericKeys) {
      if (body[key] !== undefined && Number.isFinite(Number(body[key]))) {
        db.priceRules[key] = Math.max(0, Number(body[key]));
      }
    }
    db.priceRules.updatedAt = new Date().toISOString();
    addAudit(req.session.user!.id, req.session.user!.displayName, "UPDATE_PRICING", "price-rules");
    saveStore();
    io.emit("settings:updated");
    res.json(db.priceRules);
  })
);

// ---------------------------------------------------------------------------
// Shop Settings & Customer QR
// ---------------------------------------------------------------------------
app.get("/api/settings", requireAdmin, (_req, res) => {
  res.json(getStore().settings);
});

app.put(
  "/api/settings",
  requireAdmin,
  safeHandler((req, res) => {
    const db = getStore();
    const b = req.body as Partial<typeof db.settings>;
    if (typeof b.shopName === "string") db.settings.shopName = b.shopName;
    if (typeof b.tagline === "string") db.settings.tagline = b.tagline;
    if (typeof b.phone === "string") db.settings.phone = b.phone;
    if (typeof b.address === "string") db.settings.address = b.address;
    if (typeof b.localUrl === "string") db.settings.localUrl = b.localUrl;
    if (typeof b.publicUrl === "string") db.settings.publicUrl = b.publicUrl;
    if (typeof b.storagePath === "string") db.settings.storagePath = b.storagePath;
    if (typeof b.merchantName === "string") db.settings.merchantName = b.merchantName;
    if (typeof b.merchantUpiId === "string") db.settings.merchantUpiId = b.merchantUpiId;
    if (typeof b.deliveryRadiusKm === "number") db.settings.deliveryRadiusKm = b.deliveryRadiusKm;
    if (typeof b.voiceNotifications === "boolean") db.settings.voiceNotifications = b.voiceNotifications;
    if (typeof b.currencySymbol === "string" && b.currencySymbol.trim()) {
      db.settings.currencySymbol = b.currencySymbol.trim();
    }
    if (typeof b.isOpen === "boolean") db.settings.isOpen = b.isOpen;
    if (typeof b.closedMessage === "string") db.settings.closedMessage = b.closedMessage;
    if (typeof b.shopImageUrl === "string") db.settings.shopImageUrl = b.shopImageUrl.trim();
    if (typeof b.showWelcomePopup === "boolean") db.settings.showWelcomePopup = b.showWelcomePopup;
    db.settings.updatedAt = new Date().toISOString();
    addAudit(req.session.user!.id, req.session.user!.displayName, "UPDATE_SETTINGS", "shop-settings");
    saveStore();
    io.emit("settings:updated");
    res.json(db.settings);
  })
);

app.patch(
  "/api/settings/shop-status",
  requireAuth,
  safeHandler((req, res) => {
    const db = getStore();
    const { isOpen, closedMessage } = req.body as { isOpen?: boolean; closedMessage?: string };
    if (typeof isOpen !== "boolean") {
      return res.status(400).json({ error: "isOpen boolean is required" });
    }
    db.settings.isOpen = isOpen;
    if (typeof closedMessage === "string") {
      db.settings.closedMessage = closedMessage;
    }
    db.settings.updatedAt = new Date().toISOString();
    addAudit(
      req.session.user!.id,
      req.session.user!.displayName,
      isOpen ? "SHOP_OPENED" : "SHOP_CLOSED",
      "shop-settings",
      { isOpen }
    );
    saveStore();
    io.emit("settings:updated");
    res.json({ isOpen: db.settings.isOpen, closedMessage: db.settings.closedMessage });
  })
);

app.get(
  "/api/settings/customer-qr",
  requireAdmin,
  safeHandler(async (req, res) => {
    const db = getStore();
    const originHeader = typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
    const envHttpsOrigin = allowedOrigins.find((o) => /^https:\/\//i.test(o)) ?? "";
    const queryBase = typeof req.query.baseUrl === "string" ? req.query.baseUrl.trim() : "";
    const base =
      db.settings.publicUrl?.trim() ||
      queryBase ||
      originHeader ||
      envHttpsOrigin ||
      db.settings.localUrl?.trim() ||
      env.shopLocalUrl;
    const url = `${base.replace(/\/$/, "")}/#/order`;
    const image = await QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 2, width: 360 });
    res.json({ url, image });
  })
);

// ---------------------------------------------------------------------------
// Notifications, Audit Logs, Users
// ---------------------------------------------------------------------------
app.get("/api/notifications", requireAuth, (_req, res) => {
  res.json(getStore().notifications);
});

app.post(
  "/api/notifications/read-all",
  requireAuth,
  safeHandler((_req, res) => {
    const db = getStore();
    const now = new Date().toISOString();
    for (const n of db.notifications) {
      if (!n.readAt) n.readAt = now;
    }
    saveStore();
    res.json({ ok: true });
  })
);

app.get(
  "/api/admin/storage-stats",
  requireAdmin,
  safeHandler(async (_req, res) => {
    const db = getStore();
    const dbLimitMb = Number(process.env.SUPABASE_DB_LIMIT_MB ?? 500);
    const filesLimitMb = Number(process.env.STORAGE_FILES_LIMIT_MB ?? 1024);

    let dbUsedBytes = 0;
    let dbSource: "POSTGRESQL" | "LOCAL_STORE" = "LOCAL_STORE";
    if (postgresConnected) {
      try {
        const { prisma } = await import("./prisma.js");
        const rows = await prisma.$queryRaw<Array<{ size: bigint | number }>>`
          SELECT pg_database_size(current_database()) AS size
        `;
        if (rows?.[0]?.size !== undefined) {
          dbUsedBytes = Number(rows[0].size);
          dbSource = "POSTGRESQL";
        }
      } catch {
        dbSource = "LOCAL_STORE";
      }
    }

    if (dbSource === "LOCAL_STORE") {
      try {
        const dbFile = path.join(env.dataDir, "printflow-db.json");
        if (fs.existsSync(dbFile)) dbUsedBytes = fs.statSync(dbFile).size;
      } catch {
        dbUsedBytes = 0;
      }
    }

    let uploadsBytes = 0;
    let uploadsFiles = 0;
    try {
      if (fs.existsSync(UPLOADS_DIR)) {
        for (const name of fs.readdirSync(UPLOADS_DIR)) {
          const stat = fs.statSync(path.join(UPLOADS_DIR, name));
          if (stat.isFile()) {
            uploadsFiles += 1;
            uploadsBytes += stat.size;
          }
        }
      }
    } catch {
      // Ignore fs errors
    }

    const dbUsedMb = round2(dbUsedBytes / (1024 * 1024));
    const dbRemainingMb = round2(Math.max(0, dbLimitMb - dbUsedMb));
    const dbUsedPct = dbLimitMb > 0 ? round2(Math.min(100, (dbUsedMb / dbLimitMb) * 100)) : 0;

    const uploadsUsedMb = round2(uploadsBytes / (1024 * 1024));
    const uploadsRemainingMb = round2(Math.max(0, filesLimitMb - uploadsUsedMb));
    const uploadsUsedPct =
      filesLimitMb > 0 ? round2(Math.min(100, (uploadsUsedMb / filesLimitMb) * 100)) : 0;

    res.json({
      source: dbSource,
      database: {
        usedBytes: dbUsedBytes,
        usedMb: dbUsedMb,
        limitMb: dbLimitMb,
        remainingMb: dbRemainingMb,
        usedPct: dbUsedPct,
      },
      uploads: {
        filesCount: uploadsFiles,
        usedBytes: uploadsBytes,
        usedMb: uploadsUsedMb,
        limitMb: filesLimitMb,
        remainingMb: uploadsRemainingMb,
        usedPct: uploadsUsedPct,
      },
      counts: {
        orders: db.orders.length,
        documents: db.documents.length,
        printers: db.printers.length,
        inventory: db.inventory.length,
        expenses: db.expenses.length,
        users: db.users.length,
        auditLogs: db.auditLogs.length,
        notifications: db.notifications.length,
      },
    });
  })
);

app.get("/api/admin/files", requireAdmin, (_req, res) => {
  const db = getStore();
  const files = db.documents.map((d) => {
    const linkedOrder = db.orders.find((o) => o.items.some((i) => i.documentId === d.id));
    const filePath = path.join(UPLOADS_DIR, d.storedName);
    const existsOnDisk = fs.existsSync(filePath);
    return {
      id: d.id,
      originalName: d.originalName,
      mimeType: d.mimeType,
      sizeBytes: d.sizeBytes,
      pageCount: d.pageCount,
      createdAt: d.createdAt,
      existsOnDisk,
      linkedOrderToken: linkedOrder?.token ?? null,
      linkedOrderStatus: linkedOrder?.status ?? null,
    };
  });
  res.json(files);
});

app.delete(
  "/api/admin/files/:id",
  requireAdmin,
  safeHandler((req, res) => {
    const db = getStore();
    const doc = db.documents.find((d) => d.id === req.params.id);
    if (!doc) return res.status(404).json({ error: "File not found" });

    const filePath = path.join(UPLOADS_DIR, doc.storedName);
    let freedBytes = doc.sizeBytes;
    if (fs.existsSync(filePath)) {
      freedBytes = fs.statSync(filePath).size;
      fs.unlinkSync(filePath);
    }

    db.documents = db.documents.filter((d) => d.id !== doc.id);
    for (const o of db.orders) {
      for (const item of o.items) {
        if (item.documentId === doc.id) {
          item.documentId = undefined;
        }
      }
    }
    addAudit(req.session.user!.id, req.session.user!.displayName, "DELETE_FILE", doc.originalName, {
      freedBytes,
    });
    saveStore();
    res.json({ ok: true, freedBytes, freedMb: round2(freedBytes / (1024 * 1024)) });
  })
);

app.post(
  "/api/admin/files/cleanup-completed",
  requireAdmin,
  safeHandler((req, res) => {
    const db = getStore();
    const activeDocIds = new Set<string>();
    for (const o of db.orders) {
      if (o.status === "PENDING" || o.status === "PRINTING" || o.status === "READY") {
        for (const item of o.items) {
          if (item.documentId) activeDocIds.add(item.documentId);
        }
      }
    }

    let deletedCount = 0;
    let freedBytes = 0;
    const keptDocs = [];

    for (const doc of db.documents) {
      const linkedOrder = db.orders.find((o) => o.items.some((i) => i.documentId === doc.id));
      const isCompletedOrOrphan =
        !activeDocIds.has(doc.id) &&
        (!linkedOrder || linkedOrder.status === "COMPLETED" || linkedOrder.status === "CANCELLED");

      if (isCompletedOrOrphan && doc.id !== "shop-image") {
        // Never delete the currently active shop welcome image
        if (db.settings.shopImageUrl?.includes(doc.id)) {
          keptDocs.push(doc);
          continue;
        }
        const filePath = path.join(UPLOADS_DIR, doc.storedName);
        if (fs.existsSync(filePath)) {
          freedBytes += fs.statSync(filePath).size;
          fs.unlinkSync(filePath);
        } else {
          freedBytes += doc.sizeBytes;
        }
        deletedCount += 1;
        for (const o of db.orders) {
          for (const item of o.items) {
            if (item.documentId === doc.id) item.documentId = undefined;
          }
        }
      } else {
        keptDocs.push(doc);
      }
    }

    db.documents = keptDocs;
    if (deletedCount > 0) {
      addAudit(
        req.session.user!.id,
        req.session.user!.displayName,
        "CLEANUP_FILES",
        "uploads",
        { deletedCount, freedBytes }
      );
      saveStore();
    }
    res.json({ deletedCount, freedBytes, freedMb: round2(freedBytes / (1024 * 1024)) });
  })
);

app.get("/api/audit-logs", requireAdmin, (_req, res) => {
  res.json(getStore().auditLogs);
});

app.get("/api/users", requireAdmin, (_req, res) => {
  res.json(getStore().users.map(sanitizeUser));
});

app.post(
  "/api/users",
  requireAdmin,
  safeHandler(async (req, res) => {
    const { email, displayName, password, role } = req.body as {
      email?: string;
      displayName?: string;
      password?: string;
      role?: Role;
    };
    if (!email?.trim() || !displayName?.trim() || !password || password.length < 6) {
      return res.status(400).json({ error: "Name, email, and password (6+ chars) are required" });
    }
    const db = getStore();
    if (db.users.some((u) => u.email.toLowerCase() === email.trim().toLowerCase())) {
      return res.status(409).json({ error: "A user with that email already exists" });
    }
    const now = new Date().toISOString();
    const user = {
      id: crypto.randomUUID(),
      email: email.trim().toLowerCase(),
      displayName: displayName.trim(),
      passwordHash: await argon2.hash(password),
      role: (role === "ADMIN" ? "ADMIN" : "STAFF") as Role,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(user);
    addAudit(req.session.user!.id, req.session.user!.displayName, "CREATE_USER", user.email, {
      role: user.role,
    });
    saveStore();
    res.status(201).json(sanitizeUser(user));
  })
);

app.patch(
  "/api/users/:id",
  requireAdmin,
  safeHandler((req, res) => {
    const db = getStore();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) return res.status(404).json({ error: "User not found" });
    const { isActive, role } = req.body as { isActive?: boolean; role?: Role };
    if (typeof isActive === "boolean") user.isActive = isActive;
    if (role === "ADMIN" || role === "STAFF") user.role = role;
    user.updatedAt = new Date().toISOString();
    saveStore();
    res.json(sanitizeUser(user));
  })
);

// ---------------------------------------------------------------------------
// Production static serving
// ---------------------------------------------------------------------------
if (process.env.NODE_ENV === "production") {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, "../../../frontend/dist"),
    path.resolve(here, "../../frontend/dist"),
  ];
  const frontend = candidates.find((p) => fs.existsSync(path.join(p, "index.html")));
  if (frontend) {
    app.use(express.static(frontend));
    app.get("*", (_req, res) => res.sendFile(path.join(frontend, "index.html")));
  } else {
    app.get("/", (_req, res) =>
      res.json({
        status: "ok",
        service: "Vinayaka PrintHub API",
        health: "/api/health",
      })
    );
  }
}

// Central error handler (prevents unhandled crashes & Failed to fetch)
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("API error:", err);
  res.status(500).json({ error: err.message || "Internal server error" });
});

io.on("connection", (socket) => {
  socket.emit("connected", { at: new Date().toISOString() });
});

httpServer.listen(env.port, "0.0.0.0", () => {
  console.log(`PrintFlow API listening on http://localhost:${env.port}`);
});
