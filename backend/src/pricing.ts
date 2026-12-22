import crypto from "node:crypto";
import type {
  FulfillmentType,
  OrderItemInput,
  OrderItemRecord,
  PriceRuleRecord,
} from "./models.js";

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Parses a page range like "1-3, 5, 8-10" against total pages.
 * Falls back to totalPages if empty or "All".
 */
export function parsePageRange(range: string | undefined, totalPages: number): number {
  const safeTotal = Math.max(1, Math.floor(totalPages || 1));
  if (!range || !range.trim() || range.trim().toLowerCase() === "all") {
    return safeTotal;
  }
  const pages = new Set<number>();
  const parts = range.split(",");
  for (const raw of parts) {
    const part = raw.trim();
    if (!part) continue;
    if (part.includes("-")) {
      const [aStr, bStr] = part.split("-").map((s) => s.trim());
      const a = Math.max(1, Number.parseInt(aStr, 10));
      const b = Math.min(safeTotal, Number.parseInt(bStr, 10));
      if (Number.isFinite(a) && Number.isFinite(b) && b >= a) {
        for (let p = a; p <= b; p++) pages.add(p);
      }
    } else {
      const p = Number.parseInt(part, 10);
      if (Number.isFinite(p) && p >= 1 && p <= safeTotal) pages.add(p);
    }
  }
  return pages.size > 0 ? pages.size : safeTotal;
}

/**
 * Best-effort pure Node PDF page counter (no native binaries needed).
 */
export function detectPdfPageCount(buffer: Buffer): number {
  try {
    const text = buffer.toString("latin1");
    const countMatches = text.match(/\/Type\s*\/Page\b(?!s)/g);
    if (countMatches && countMatches.length > 0) {
      return countMatches.length;
    }
    const pagesCount = text.match(/\/Count\s+(\d+)/);
    if (pagesCount) {
      const n = Number.parseInt(pagesCount[1], 10);
      if (Number.isFinite(n) && n > 0) return n;
    }
  } catch {
    // Fallback below
  }
  return 1;
}

export function calculateItemPrice(input: OrderItemInput, rules: PriceRuleRecord): OrderItemRecord {
  const pageCount = Math.max(1, Math.floor(Number(input.pageCount) || 1));
  const copies = Math.max(1, Math.floor(Number(input.copies) || 1));
  const pageRange = input.pageRange?.trim() || "All";
  const effectivePages = parsePageRange(pageRange, pageCount);

  let perPageRate = 0;
  if (input.paperSize === "PHOTO_4X6") {
    perPageRate = rules.photo4x6;
  } else {
    if (input.colorMode === "COLOR") {
      perPageRate = input.sides === "DOUBLE" ? rules.colorDoubleA4 / 2 : rules.colorSingleA4;
    } else {
      perPageRate = input.sides === "DOUBLE" ? rules.bwDoubleA4 / 2 : rules.bwSingleA4;
    }
    if (input.paperSize === "A3") perPageRate *= rules.a3Multiplier;
    if (input.paperSize === "LEGAL") perPageRate *= rules.legalMultiplier;
  }

  let finishingPerCopy = 0;
  if (input.binding === "STAPLED") finishingPerCopy += rules.bindingStapled;
  if (input.binding === "SPIRAL") finishingPerCopy += rules.bindingSpiral;
  if (input.binding === "HARDBOUND") finishingPerCopy += rules.bindingHardbound;
  if (input.lamination === "SINGLE") finishingPerCopy += rules.laminationSingle;
  if (input.lamination === "DOUBLE") finishingPerCopy += rules.laminationDouble;

  const printCostPerCopy = effectivePages * perPageRate;
  const unitPrice = round2(printCostPerCopy + finishingPerCopy);
  const lineTotal = round2(unitPrice * copies);

  return {
    id: crypto.randomUUID(),
    fileName: input.fileName || "Document.pdf",
    documentId: input.documentId,
    pageCount,
    pageRange,
    effectivePages,
    copies,
    colorMode: input.colorMode,
    sides: input.sides,
    paperSize: input.paperSize,
    binding: input.binding,
    lamination: input.lamination,
    unitPrice,
    lineTotal,
  };
}

export function calculateOrderQuote(
  items: OrderItemInput[],
  rules: PriceRuleRecord,
  options: {
    isExpress?: boolean;
    fulfillment?: FulfillmentType;
    deliveryKm?: number;
  } = {}
) {
  const calculatedItems = items.map((item) => calculateItemPrice(item, rules));
  const totalPages = calculatedItems.reduce((sum, i) => sum + i.effectivePages * i.copies, 0);
  const subtotal = round2(calculatedItems.reduce((sum, i) => sum + i.lineTotal, 0));

  const qualifiesBulk = totalPages >= rules.bulkThreshold;
  const discount = qualifiesBulk ? round2((subtotal * rules.bulkDiscountPct) / 100) : 0;

  const isExpress = Boolean(options.isExpress);
  const expressFee = isExpress ? round2(rules.expressFee) : 0;

  const fulfillment: FulfillmentType = options.fulfillment === "DELIVERY" ? "DELIVERY" : "PICKUP";
  const deliveryKm = fulfillment === "DELIVERY" ? Math.max(0, Number(options.deliveryKm) || 0) : 0;
  const deliveryFee =
    fulfillment === "DELIVERY"
      ? round2(rules.deliveryBaseFee + deliveryKm * rules.deliveryPerKm)
      : 0;

  const totalAmount = round2(Math.max(0, subtotal - discount + expressFee + deliveryFee));

  return {
    items: calculatedItems,
    totalPages,
    subtotal,
    discount,
    bulkApplied: qualifiesBulk,
    bulkThreshold: rules.bulkThreshold,
    bulkDiscountPct: rules.bulkDiscountPct,
    expressFee,
    deliveryKm,
    deliveryFee,
    totalAmount,
  };
}
