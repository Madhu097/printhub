import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Plus, Trash2, Zap } from "lucide-react";
import { apiFetch, fmtMoney } from "../api";
import type { Order, OrderItemInput, OrderQuote, PaymentMethod } from "../types";

interface Props {
  symbol: string;
  onOrderCreated: (order: Order) => void;
}

const DEFAULT_ITEM = (): OrderItemInput => ({
  id: crypto.randomUUID(),
  fileName: "Walk-in Xerox / Print",
  pageCount: 1,
  pageRange: "All",
  copies: 1,
  colorMode: "BW",
  sides: "SINGLE",
  paperSize: "A4",
  binding: "NONE",
  lamination: "NONE",
});

export function WalkInPos({ symbol, onOrderCreated }: Props) {
  const [customerName, setCustomerName] = useState("Walk-in Customer");
  const [customerPhone, setCustomerPhone] = useState("");
  const [items, setItems] = useState<OrderItemInput[]>([DEFAULT_ITEM()]);
  const [isExpress, setIsExpress] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [markPaid, setMarkPaid] = useState(true);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [lastToken, setLastToken] = useState("");
  const [error, setError] = useState("");

  const quoteQ = useQuery({
    queryKey: ["pos-quote", items, isExpress],
    queryFn: () =>
      apiFetch<OrderQuote>("/api/pricing/calculate", {
        method: "POST",
        body: JSON.stringify({ items, isExpress, fulfillment: "PICKUP" }),
      }),
    enabled: items.length > 0,
  });

  function updateItem(idx: number, patch: Partial<OrderItemInput>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  function applyPreset(name: string, patch: Partial<OrderItemInput>) {
    setItems((prev) => [...prev, { ...DEFAULT_ITEM(), fileName: name, ...patch }]);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await apiFetch<{ order: Order }>("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          customerName: customerName.trim() || "Walk-in Customer",
          customerPhone,
          source: "WALK_IN",
          fulfillment: "PICKUP",
          isExpress,
          paymentMethod,
          paymentStatus: markPaid ? "VERIFIED" : "UNPAID",
          paymentRef: markPaid && paymentMethod === "CASH" ? "CASH-COUNTER" : "",
          notes,
          items,
        }),
      });
      setLastToken(res.order.token);
      setItems([DEFAULT_ITEM()]);
      setCustomerPhone("");
      setNotes("");
      onOrderCreated(res.order);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Walk-in POS</h2>
          <p className="text-sm text-slate-500">Quick counter billing for Xerox, printing, binding & lamination</p>
        </div>
        {lastToken && (
          <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4" /> Created token{" "}
            <span className="font-mono-num">{lastToken}</span>
          </div>
        )}
      </div>

      {/* Quick Presets */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="pf-btn-secondary text-xs"
          onClick={() => applyPreset("A4 B&W Xerox", { pageCount: 1, colorMode: "BW", sides: "SINGLE" })}
        >
          + A4 B&W Xerox
        </button>
        <button
          type="button"
          className="pf-btn-secondary text-xs"
          onClick={() => applyPreset("A4 Double-Side Notes", { pageCount: 20, colorMode: "BW", sides: "DOUBLE" })}
        >
          + Notes (Double-Side)
        </button>
        <button
          type="button"
          className="pf-btn-secondary text-xs"
          onClick={() => applyPreset("A4 Color Print", { pageCount: 1, colorMode: "COLOR", sides: "SINGLE" })}
        >
          + Color Print
        </button>
        <button
          type="button"
          className="pf-btn-secondary text-xs"
          onClick={() => applyPreset("Spiral Binding", { pageCount: 40, colorMode: "BW", sides: "DOUBLE", binding: "SPIRAL" })}
        >
          + Spiral Binding
        </button>
        <button
          type="button"
          className="pf-btn-secondary text-xs"
          onClick={() => applyPreset("ID Lamination", { pageCount: 1, colorMode: "COLOR", lamination: "DOUBLE" })}
        >
          + ID Lamination
        </button>
        <button
          type="button"
          className="pf-btn-secondary text-xs"
          onClick={() => applyPreset("4×6 Photo Print", { pageCount: 1, colorMode: "COLOR", paperSize: "PHOTO_4X6" })}
        >
          + 4×6 Photo
        </button>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {items.map((item, idx) => (
            <div key={item.id ?? idx} className="pf-card p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <input
                  className="w-full text-sm font-semibold text-slate-900 focus:outline-none"
                  value={item.fileName}
                  onChange={(e) => updateItem(idx, { fileName: e.target.value })}
                />
                <span className="font-mono-num shrink-0 text-sm font-bold text-blue-700">
                  {fmtMoney(quoteQ.data?.items[idx]?.lineTotal ?? 0, symbol)}
                </span>
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="pf-label">Pages</label>
                  <input
                    type="number"
                    min={1}
                    className="pf-input font-mono-num"
                    value={item.pageCount}
                    onChange={(e) => updateItem(idx, { pageCount: Math.max(1, Number(e.target.value) || 1) })}
                  />
                </div>
                <div>
                  <label className="pf-label">Copies</label>
                  <input
                    type="number"
                    min={1}
                    className="pf-input font-mono-num"
                    value={item.copies}
                    onChange={(e) => updateItem(idx, { copies: Math.max(1, Number(e.target.value) || 1) })}
                  />
                </div>
                <div>
                  <label className="pf-label">Mode</label>
                  <select
                    className="pf-select"
                    value={item.colorMode}
                    onChange={(e) => updateItem(idx, { colorMode: e.target.value as "BW" | "COLOR" })}
                  >
                    <option value="BW">B&W</option>
                    <option value="COLOR">Color</option>
                  </select>
                </div>
                <div>
                  <label className="pf-label">Sides</label>
                  <select
                    className="pf-select"
                    value={item.sides}
                    onChange={(e) => updateItem(idx, { sides: e.target.value as "SINGLE" | "DOUBLE" })}
                  >
                    <option value="SINGLE">Single</option>
                    <option value="DOUBLE">Double</option>
                  </select>
                </div>
                <div>
                  <label className="pf-label">Paper</label>
                  <select
                    className="pf-select"
                    value={item.paperSize}
                    onChange={(e) => updateItem(idx, { paperSize: e.target.value as OrderItemInput["paperSize"] })}
                  >
                    <option value="A4">A4</option>
                    <option value="A3">A3</option>
                    <option value="LEGAL">Legal</option>
                    <option value="PHOTO_4X6">Photo 4×6</option>
                  </select>
                </div>
                <div>
                  <label className="pf-label">Binding</label>
                  <select
                    className="pf-select"
                    value={item.binding}
                    onChange={(e) => updateItem(idx, { binding: e.target.value as OrderItemInput["binding"] })}
                  >
                    <option value="NONE">None</option>
                    <option value="STAPLED">Stapled</option>
                    <option value="SPIRAL">Spiral</option>
                    <option value="HARDBOUND">Hardbound</option>
                  </select>
                </div>
                <div>
                  <label className="pf-label">Lamination</label>
                  <select
                    className="pf-select"
                    value={item.lamination}
                    onChange={(e) => updateItem(idx, { lamination: e.target.value as OrderItemInput["lamination"] })}
                  >
                    <option value="NONE">None</option>
                    <option value="SINGLE">Single</option>
                    <option value="DOUBLE">Double</option>
                  </select>
                </div>
                <div>
                  <label className="pf-label">Range</label>
                  <input
                    className="pf-input"
                    value={item.pageRange}
                    onChange={(e) => updateItem(idx, { pageRange: e.target.value })}
                  />
                </div>
              </div>
            </div>
          ))}
          <button
            type="button"
            className="pf-btn-secondary w-full border-dashed"
            onClick={() => setItems((prev) => [...prev, DEFAULT_ITEM()])}
          >
            <Plus className="h-4 w-4" /> Add Another Item
          </button>
        </div>

        <div className="pf-card h-fit space-y-4 p-5">
          <h3 className="text-base font-bold text-slate-900">Counter Checkout</h3>
          <div>
            <label className="pf-label">Customer Name</label>
            <input
              className="pf-input"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
          </div>
          <div>
            <label className="pf-label">Phone (optional)</label>
            <input
              className="pf-input"
              placeholder="98450..."
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(["CASH", "UPI", "CARD"] as PaymentMethod[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPaymentMethod(m)}
                className={`rounded-lg border py-2 text-xs font-semibold transition ${
                  paymentMethod === m
                    ? "border-blue-600 bg-blue-50 text-blue-700"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={markPaid}
              onChange={(e) => setMarkPaid(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            Mark payment received now
          </label>
          <label className="flex items-center gap-2 text-sm text-amber-800">
            <input
              type="checkbox"
              checked={isExpress}
              onChange={(e) => setIsExpress(e.target.checked)}
              className="h-4 w-4 rounded border-amber-400 text-blue-600"
            />
            <Zap className="h-3.5 w-3.5" /> Express Priority
          </label>
          <div>
            <label className="pf-label">Notes</label>
            <input
              className="pf-input"
              placeholder="Optional counter note"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="space-y-1.5 border-t border-slate-200 pt-3 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Pages</span>
              <span className="font-mono-num">{quoteQ.data?.totalPages ?? 0}</span>
            </div>
            {(quoteQ.data?.discount ?? 0) > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Bulk Discount</span>
                <span className="font-mono-num">−{fmtMoney(quoteQ.data?.discount ?? 0, symbol)}</span>
              </div>
            )}
            <div className="flex justify-between text-lg font-bold text-slate-900">
              <span>Total</span>
              <span className="font-mono-num text-blue-700">
                {fmtMoney(quoteQ.data?.totalAmount ?? 0, symbol)}
              </span>
            </div>
          </div>

          {error && <p className="text-xs text-rose-600">{error}</p>}

          <button type="submit" disabled={submitting} className="pf-btn-primary w-full py-2.5">
            {submitting ? "Creating Bill…" : "Create Order & Bill"}
          </button>
        </div>
      </form>
    </div>
  );
}
