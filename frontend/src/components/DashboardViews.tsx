import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  ImagePlus,
  IndianRupee,
  Layers,
  Minus,
  Pencil,
  Plus,
  Printer as PrinterIcon,
  QrCode,
  Search,
  Trash2,
  TrendingUp,
  UserPlus,
  Zap,
} from "lucide-react";
import { printUploadedFile } from "./OrderDetailDrawer";
import {
  apiFetch,
  apiUrl,
  fileToBase64,
  fmtMoney,
  getTonerYieldPages,
  getTrayCapacity,
  getUnitMultiplier,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  PRINTER_STATUS_META,
  timeAgo,
} from "../api";
import type {
  AnalyticsSummary,
  AuditLog,
  Expense,
  HealthInfo,
  InventoryItem,
  Order,
  OrderStatus,
  PaperUsageRecord,
  PriceRule,
  Printer,
  PrinterStatus,
  Role,
  ShopSetting,
  UserItem,
} from "../types";

// ---------------------------------------------------------------------------
// 1. Overview Dashboard
// ---------------------------------------------------------------------------
export function OverviewView({
  symbol,
  analytics,
  orders,
  printers,
  inventory,
  onSelectOrder,
  onNavigate,
}: {
  symbol: string;
  analytics?: AnalyticsSummary;
  orders: Order[];
  printers: Printer[];
  inventory: InventoryItem[];
  onSelectOrder: (o: Order) => void;
  onNavigate: (tab: string) => void;
}) {
  const maxRev = Math.max(100, ...(analytics?.dailyTrend.map((d) => d.revenue) ?? [100]));
  const totalPay =
    (analytics?.paymentBreakdown.UPI ?? 0) +
    (analytics?.paymentBreakdown.CASH ?? 0) +
    (analytics?.paymentBreakdown.CARD ?? 0);

  const paperItems = inventory.filter((i) => i.category.toLowerCase().includes("paper"));
  const tonerItems = inventory.filter(
    (i) => i.category.toLowerCase().includes("toner") || i.category.toLowerCase().includes("ink")
  );
  const finishingItems = inventory.filter((i) => i.category.toLowerCase().includes("finishing"));

  const totalPaperSheets = paperItems.reduce((sum, i) => {
    const exact =
      typeof i.sheetsRemaining === "number"
        ? i.sheetsRemaining
        : i.quantity * getUnitMultiplier(i.unit).multiplier;
    return sum + exact;
  }, 0);
  const totalTraySheets = printers.reduce(
    (sum, p) => sum + Math.round((getTrayCapacity(p.type) * p.paperPct) / 100),
    0
  );
  const queueSheetsNeeded = orders
    .filter((o) => o.status === "PENDING" || o.status === "PRINTING")
    .reduce(
      (sum, o) =>
        sum +
        o.items.reduce((s, item) => {
          const perCopySheets =
            item.sides === "DOUBLE"
              ? Math.ceil(item.effectivePages / 2)
              : item.effectivePages;
          return s + perCopySheets * item.copies;
        }, 0),
      0
    );
  const totalInventoryValue = inventory.reduce((sum, i) => sum + i.quantity * i.unitCost, 0);
  const pagesTodayTotal = printers.reduce((sum, p) => sum + p.pagesToday, 0);
  const totalTonerUnits = tonerItems.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Shop Overview</h2>
          <p className="text-sm text-slate-500">Live summary of print queue, sales, machines & stock</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="pf-btn-secondary text-xs" onClick={() => onNavigate("queue")}>
            View Full Queue
          </button>
          <button type="button" className="pf-btn-primary text-xs" onClick={() => onNavigate("pos")}>
            <Plus className="h-3.5 w-3.5" /> New Walk-in Order
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="pf-card p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Today&apos;s Revenue</span>
            <IndianRupee className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
            {fmtMoney(analytics?.todayRevenue ?? 0, symbol)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {analytics?.todayOrders ?? 0} orders today · Total {fmtMoney(analytics?.totalRevenue ?? 0, symbol)}
          </p>
        </div>

        <div className="pf-card p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active Queue</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
            {analytics?.activeQueue ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {analytics?.statusCounts.PENDING ?? 0} pending · {analytics?.statusCounts.PRINTING ?? 0} printing ·{" "}
            {analytics?.statusCounts.READY ?? 0} ready
          </p>
        </div>

        <div className="pf-card p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Pages Printed</span>
            <Layers className="h-4 w-4 text-blue-600" />
          </div>
          <p className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
            {(analytics?.totalPagesPrinted ?? 0).toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {analytics?.printersOnline ?? 0}/{analytics?.printersTotal ?? 0} printers online
          </p>
        </div>

        <div className="pf-card p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Net Profit (7d)</span>
            <TrendingUp className="h-4 w-4 text-blue-600" />
          </div>
          <p
            className={`font-mono-num mt-2 text-2xl font-bold ${
              (analytics?.netProfit ?? 0) >= 0 ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {fmtMoney(analytics?.netProfit ?? 0, symbol)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            After {fmtMoney(analytics?.totalExpenses ?? 0, symbol)} shop expenses
          </p>
        </div>
      </div>

      {/* Paper Remaining & Stock Details Strip */}
      <div className="pf-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Paper Remaining &amp; Consumables</h3>
            <p className="text-xs text-slate-500">
              Live sheet count from stock + printer trays vs. active queue demand
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("inventory")}
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            Manage Stock →
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
              Stock Paper Remaining
            </p>
            <p className="font-mono-num mt-1 text-xl font-bold text-slate-900">
              {totalPaperSheets.toLocaleString("en-IN")} <span className="text-xs font-medium text-slate-500">sheets</span>
            </p>
            <p className="mt-1 text-[11px] text-slate-600">
              {paperItems.map((i) => `${i.name.split(" ")[0]}: ${i.quantity}`).join(" · ") || "No paper stock"}
            </p>
          </div>

          <div className="rounded-lg border border-emerald-100 bg-emerald-50/60 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
              In Printer Trays
            </p>
            <p className="font-mono-num mt-1 text-xl font-bold text-slate-900">
              ~{totalTraySheets.toLocaleString("en-IN")} <span className="text-xs font-medium text-slate-500">sheets</span>
            </p>
            <p className="mt-1 text-[11px] text-slate-600">
              {pagesTodayTotal.toLocaleString("en-IN")} pages printed today
            </p>
          </div>

          <div className="rounded-lg border border-amber-100 bg-amber-50/60 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
              Queue Sheets Needed
            </p>
            <p className="font-mono-num mt-1 text-xl font-bold text-slate-900">
              {queueSheetsNeeded.toLocaleString("en-IN")} <span className="text-xs font-medium text-slate-500">sheets</span>
            </p>
            <p className="mt-1 text-[11px] text-slate-600">
              {totalPaperSheets + totalTraySheets >= queueSheetsNeeded
                ? "Sufficient paper available"
                : "Low paper for current queue!"}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              Toners &amp; Stock Value
            </p>
            <p className="font-mono-num mt-1 text-xl font-bold text-slate-900">
              {fmtMoney(totalInventoryValue, symbol)}
            </p>
            <p className="mt-1 text-[11px] text-slate-600">
              {totalTonerUnits} toner/ink units · {finishingItems.length} finishing items
            </p>
          </div>
        </div>

        {paperItems.length > 0 && (
          <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
            {paperItems.map((item) => {
              const { multiplier, pieceLabel } = getUnitMultiplier(item.unit);
              const totalPieces =
                typeof item.sheetsRemaining === "number"
                  ? item.sheetsRemaining
                  : item.quantity * multiplier;
              const fullPacks = Math.floor(totalPieces / multiplier);
              const loose = totalPieces % multiplier;
              const low = item.quantity <= item.minLevel;
              const maxRef = Math.max(item.minLevel * 4, item.quantity, 10);
              const pct = Math.min(100, Math.round((fullPacks / maxRef) * 100));
              return (
                <div key={item.id} className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-semibold text-slate-800">{item.name}</span>
                    <span
                      className={`font-mono-num shrink-0 font-bold ${
                        low ? "text-amber-700" : "text-emerald-700"
                      }`}
                    >
                      {totalPieces.toLocaleString("en-IN")} {pieceLabel}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${low ? "bg-amber-500" : "bg-blue-600"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="mt-1 flex justify-between text-[11px] text-slate-500">
                    <span>
                      {fullPacks} full {item.unit.split(" ")[0].toLowerCase()}
                      {loose > 0 ? ` + ${loose} ${pieceLabel}` : ""}
                    </span>
                    <span className={low ? "font-semibold text-amber-700" : "text-emerald-700"}>
                      {low ? "Running Low" : "Good Stock"}
                    </span>
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Chart + Payment Breakdown */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="pf-card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">7-Day Revenue Trend</h3>
              <p className="text-xs text-slate-500">Daily gross billing across portal & walk-in POS</p>
            </div>
            <span className="font-mono-num rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
              {analytics?.totalOrders ?? 0} total orders
            </span>
          </div>
          <div className="grid h-48 grid-cols-7 items-end gap-2 pt-4">
            {(analytics?.dailyTrend ?? []).map((day) => {
              const pct = Math.max(6, Math.round((day.revenue / maxRev) * 100));
              return (
                <div key={day.date} className="flex h-full flex-col items-center justify-end gap-1.5">
                  <span className="font-mono-num text-[10px] font-medium text-slate-500">
                    {day.revenue > 0 ? `${symbol}${Math.round(day.revenue)}` : "—"}
                  </span>
                  <div className="flex w-full max-w-[44px] flex-1 items-end">
                    <div
                      className="w-full rounded-t-md bg-blue-600/90 transition-all hover:bg-blue-700"
                      style={{ height: `${pct}%` }}
                      title={`${day.label}: ${fmtMoney(day.revenue, symbol)} (${day.orders} orders)`}
                    />
                  </div>
                  <span className="text-xs font-medium text-slate-600">{day.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pf-card flex flex-col justify-between p-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Payment Mix</h3>
            <p className="text-xs text-slate-500">Revenue split by payment mode</p>
            <div className="mt-5 space-y-4">
              {(
                [
                  { label: "UPI QR", value: analytics?.paymentBreakdown.UPI ?? 0, color: "bg-blue-600" },
                  { label: "Cash Counter", value: analytics?.paymentBreakdown.CASH ?? 0, color: "bg-emerald-600" },
                  { label: "Card / POS", value: analytics?.paymentBreakdown.CARD ?? 0, color: "bg-slate-600" },
                ] as const
              ).map((p) => {
                const pct = totalPay > 0 ? Math.round((p.value / totalPay) * 100) : 0;
                return (
                  <div key={p.label}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="font-medium text-slate-700">{p.label}</span>
                      <span className="font-mono-num font-semibold text-slate-900">
                        {fmtMoney(p.value, symbol)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className={`h-full rounded-full ${p.color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {(analytics?.pendingPayments ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => onNavigate("queue")}
              className="mt-5 flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              <span>{analytics?.pendingPayments} orders awaiting payment verification</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Bottom Grid: Recent Queue + Alerts & Printers */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="pf-card overflow-hidden lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-bold text-slate-900">Recent Print Orders</h3>
            <button
              type="button"
              onClick={() => onNavigate("queue")}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Open queue →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-2.5">Token</th>
                  <th className="px-3 py-2.5">Customer</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Payment</th>
                  <th className="px-5 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.slice(0, 6).map((o) => (
                  <tr
                    key={o.id}
                    onClick={() => onSelectOrder(o)}
                    className="cursor-pointer transition hover:bg-slate-50"
                  >
                    <td className="px-5 py-3 font-mono-num text-xs font-bold text-blue-700">
                      {o.token}
                      {o.isExpress && <Zap className="ml-1 inline h-3 w-3 text-amber-500" />}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium text-slate-900">{o.customerName}</p>
                      <p className="text-xs text-slate-500">{timeAgo(o.createdAt)}</p>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${ORDER_STATUS_META[o.status].badge}`}>
                        {ORDER_STATUS_META[o.status].label}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${PAYMENT_STATUS_META[o.paymentStatus].badge}`}>
                        {PAYMENT_STATUS_META[o.paymentStatus].label}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right font-mono-num font-semibold text-slate-900">
                      {fmtMoney(o.totalAmount, symbol)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4">
          <div className="pf-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Printer Health</h3>
              <button
                type="button"
                onClick={() => onNavigate("printers")}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Manage
              </button>
            </div>
            <div className="space-y-3">
              {printers.map((p) => {
                const cap = getTrayCapacity(p.type);
                const estSheets = Math.round((cap * p.paperPct) / 100);
                return (
                  <div key={p.id} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${PRINTER_STATUS_META[p.status].dot}`} />
                        <span className="truncate font-medium text-slate-800">{p.name}</span>
                      </div>
                      <span className="font-mono-num shrink-0 text-slate-600">
                        ~{estSheets} sheets ({p.paperPct}%)
                      </span>
                    </div>
                    <div className="flex items-center justify-between pl-4 text-[11px] text-slate-400">
                      <span>Toner {p.tonerPct}%</span>
                      <span className="font-mono-num">{p.pagesToday} pgs today</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pf-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <AlertTriangle className="h-4 w-4 text-amber-500" /> Low Stock Alerts
              </h3>
              <button
                type="button"
                onClick={() => onNavigate("inventory")}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Restock
              </button>
            </div>
            {(analytics?.lowStockItems.length ?? 0) === 0 ? (
              <p className="text-xs text-emerald-700">All consumables are well stocked.</p>
            ) : (
              <div className="space-y-2">
                {analytics?.lowStockItems.map((i) => (
                  <div
                    key={i.id}
                    className="flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-amber-900">{i.name}</span>
                    <span className="font-mono-num font-bold text-amber-700">
                      {i.quantity} / {i.minLevel}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Live Print Queue
// ---------------------------------------------------------------------------
export function OrdersQueueView({
  symbol,
  orders,
  onSelectOrder,
  onQuickStatus,
}: {
  symbol: string;
  orders: Order[];
  onSelectOrder: (o: Order) => void;
  onQuickStatus: (id: string, status: OrderStatus) => Promise<void>;
}) {
  const [statusFilter, setStatusFilter] = useState<"ALL" | OrderStatus>("ALL");
  const [search, setSearch] = useState("");

  const filtered = orders.filter((o) => {
    if (statusFilter !== "ALL" && o.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        o.token.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.items.some((i) => i.fileName.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const tabs: Array<{ key: "ALL" | OrderStatus; label: string }> = [
    { key: "ALL", label: `All (${orders.length})` },
    { key: "PENDING", label: `Pending (${orders.filter((o) => o.status === "PENDING").length})` },
    { key: "PRINTING", label: `Printing (${orders.filter((o) => o.status === "PRINTING").length})` },
    { key: "READY", label: `Ready (${orders.filter((o) => o.status === "READY").length})` },
    { key: "COMPLETED", label: `Completed (${orders.filter((o) => o.status === "COMPLETED").length})` },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Print Queue</h2>
          <p className="text-sm text-slate-500">Click any order to view files, verify UPI & print receipt</p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            className="pf-input pl-9"
            placeholder="Search token, name, file…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setStatusFilter(t.key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              statusFilter === t.key
                ? "bg-blue-600 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="pf-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-5 py-3">Token</th>
                <th className="px-3 py-3">Customer</th>
                <th className="px-3 py-3">Documents</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Payment</th>
                <th className="px-3 py-3 text-right">Total</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-500">
                    No orders match your filter.
                  </td>
                </tr>
              ) : (
                filtered.map((o) => {
                  const meta = ORDER_STATUS_META[o.status];
                  const pages = o.items.reduce((s, i) => s + i.effectivePages * i.copies, 0);
                  const firstDoc = o.items.find((i) => i.documentId);
                  const docCount = o.items.filter((i) => i.documentId).length;
                  return (
                    <tr
                      key={o.id}
                      onClick={() => onSelectOrder(o)}
                      className="cursor-pointer transition hover:bg-slate-50"
                    >
                      <td className="px-5 py-3.5 font-mono-num text-xs font-bold text-blue-700">
                        {o.token}
                        {o.isExpress && <Zap className="ml-1 inline h-3.5 w-3.5 text-amber-500" />}
                      </td>
                      <td className="px-3 py-3.5">
                        <p className="font-medium text-slate-900">{o.customerName}</p>
                        <p className="text-xs text-slate-500">
                          {o.source === "WALK_IN" ? "Walk-in" : "Portal"} · {timeAgo(o.createdAt)}
                        </p>
                      </td>
                      <td className="px-3 py-3.5 text-xs text-slate-600">
                        <p className="max-w-[200px] truncate font-medium text-slate-800">
                          {o.items[0]?.fileName}
                        </p>
                        <p className="flex items-center gap-1.5">
                          <span>{o.items.length} file(s) · {pages} pgs</span>
                          {docCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                              <FileText className="h-2.5 w-2.5" /> {docCount} ready
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="px-3 py-3.5">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${meta.badge}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-3 py-3.5">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${PAYMENT_STATUS_META[o.paymentStatus].badge}`}>
                          {PAYMENT_STATUS_META[o.paymentStatus].label}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono-num font-semibold text-slate-900">
                        {fmtMoney(o.totalAmount, symbol)}
                      </td>
                      <td className="px-5 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          {firstDoc && (
                            <button
                              type="button"
                              onClick={() => printUploadedFile(firstDoc)}
                              title={`Print ${firstDoc.fileName}`}
                              className="pf-btn-primary px-2.5 py-1 text-xs"
                            >
                              <PrinterIcon className="h-3.5 w-3.5" /> Print
                            </button>
                          )}
                          {meta.next ? (
                            <button
                              type="button"
                              className="pf-btn-secondary px-2.5 py-1 text-xs"
                              onClick={() => onQuickStatus(o.id, meta.next!)}
                            >
                              {meta.nextLabel}
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">Done</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Printers & Devices (Full CRUD)
// ---------------------------------------------------------------------------
export function PrintersView({ isAdmin }: { isAdmin: boolean }) {
  const qc = useQueryClient();
  const printersQ = useQuery({ queryKey: ["printers"], queryFn: () => apiFetch<Printer[]>("/api/printers") });
  const [name, setName] = useState("");
  const [model, setModel] = useState("");
  const [type, setType] = useState<Printer["type"]>("MONO_LASER");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<Printer>>({});

  async function updatePrinter(id: string, patch: Partial<Printer>) {
    await apiFetch(`/api/printers/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
    qc.invalidateQueries({ queryKey: ["printers"] });
    qc.invalidateQueries({ queryKey: ["analytics"] });
  }

  async function saveEdit(id: string) {
    await updatePrinter(id, {
      name: editForm.name,
      model: editForm.model,
      type: editForm.type,
      status: editForm.status,
      tonerPct: Number(editForm.tonerPct ?? 0),
      paperPct: Number(editForm.paperPct ?? 0),
    });
    setEditingId(null);
    setEditForm({});
  }

  async function deletePrinter(id: string, printerName: string) {
    if (!window.confirm(`Delete printer "${printerName}"?`)) return;
    await apiFetch(`/api/printers/${id}`, { method: "DELETE" });
    qc.invalidateQueries({ queryKey: ["printers"] });
    qc.invalidateQueries({ queryKey: ["analytics"] });
  }

  async function addPrinter(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    await apiFetch("/api/printers", {
      method: "POST",
      body: JSON.stringify({ name: name.trim(), model: model.trim() || "Laser Printer", type }),
    });
    setName("");
    setModel("");
    setType("MONO_LASER");
    qc.invalidateQueries({ queryKey: ["printers"] });
    qc.invalidateQueries({ queryKey: ["analytics"] });
  }

  const printers = printersQ.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Printers &amp; Devices</h2>
        <p className="text-sm text-slate-500">Add, edit, monitor toner/paper trays, or remove shop printers</p>
      </div>

      {isAdmin && (
        <form onSubmit={addPrinter} className="pf-card grid gap-3 p-5 sm:grid-cols-4">
          <div>
            <label className="pf-label">Printer Name *</label>
            <input className="pf-input" placeholder="e.g. Xerox AltaLink B8145" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <label className="pf-label">Model / Description</label>
            <input className="pf-input" placeholder="Duplex Mono Laser" value={model} onChange={(e) => setModel(e.target.value)} />
          </div>
          <div>
            <label className="pf-label">Printer Type</label>
            <select className="pf-select" value={type} onChange={(e) => setType(e.target.value as Printer["type"])}>
              <option value="MONO_LASER">Mono Laser (B&amp;W)</option>
              <option value="COLOR_LASER">Color Laser</option>
              <option value="WIDE_FORMAT">Wide Format / A3</option>
              <option value="PHOTO">Photo Printer</option>
            </select>
          </div>
          <div className="flex items-end">
            <button type="submit" className="pf-btn-primary w-full">
              <Plus className="h-4 w-4" /> Add Printer
            </button>
          </div>
        </form>
      )}

      {printers.length === 0 ? (
        <div className="pf-card p-8 text-center text-sm text-slate-500">
          No printers added yet. {isAdmin ? "Add your first shop printer above." : "Ask an admin to add printers."}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {printers.map((p) => {
            const meta = PRINTER_STATUS_META[p.status];
            const trayCap = getTrayCapacity(p.type);
            const sheetsInTray = Math.round((trayCap * p.paperPct) / 100);
            const tonerYield = Math.round((getTonerYieldPages(p.type) * p.tonerPct) / 100);
            const isEditing = editingId === p.id;

            return (
              <div key={p.id} className="pf-card p-5">
                {isEditing ? (
                  <div className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="pf-label">Name</label>
                        <input
                          className="pf-input"
                          value={editForm.name ?? ""}
                          onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="pf-label">Model</label>
                        <input
                          className="pf-input"
                          value={editForm.model ?? ""}
                          onChange={(e) => setEditForm({ ...editForm, model: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="pf-label">Type</label>
                        <select
                          className="pf-select"
                          value={editForm.type ?? p.type}
                          onChange={(e) => setEditForm({ ...editForm, type: e.target.value as Printer["type"] })}
                        >
                          <option value="MONO_LASER">Mono Laser</option>
                          <option value="COLOR_LASER">Color Laser</option>
                          <option value="WIDE_FORMAT">Wide Format</option>
                          <option value="PHOTO">Photo</option>
                        </select>
                      </div>
                      <div>
                        <label className="pf-label">Status</label>
                        <select
                          className="pf-select"
                          value={editForm.status ?? p.status}
                          onChange={(e) => setEditForm({ ...editForm, status: e.target.value as PrinterStatus })}
                        >
                          <option value="ONLINE">Online</option>
                          <option value="PRINTING">Printing</option>
                          <option value="LOW_PAPER">Low Paper</option>
                          <option value="OFFLINE">Offline</option>
                        </select>
                      </div>
                      <div>
                        <label className="pf-label">Toner %</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          className="pf-input font-mono-num"
                          value={editForm.tonerPct ?? p.tonerPct}
                          onChange={(e) => setEditForm({ ...editForm, tonerPct: Number(e.target.value) })}
                        />
                      </div>
                      <div>
                        <label className="pf-label">Paper Tray %</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          className="pf-input font-mono-num"
                          value={editForm.paperPct ?? p.paperPct}
                          onChange={(e) => setEditForm({ ...editForm, paperPct: Number(e.target.value) })}
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                      <button type="button" className="pf-btn-secondary text-xs" onClick={() => setEditingId(null)}>
                        Cancel
                      </button>
                      <button type="button" className="pf-btn-primary text-xs" onClick={() => saveEdit(p.id)}>
                        Save Changes
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                          <PrinterIcon className="h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">{p.name}</h3>
                          <p className="text-xs text-slate-500">
                            {p.model} · {p.type.replace("_", " ")}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${meta.badge}`}>
                          {meta.label}
                        </span>
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              title="Edit printer"
                              onClick={() => {
                                setEditingId(p.id);
                                setEditForm({ ...p });
                              }}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-blue-700"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Delete printer"
                              onClick={() => deletePrinter(p.id, p.name)}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-center text-xs">
                      <div>
                        <p className="text-[10px] font-medium uppercase text-slate-500">Sheets Left</p>
                        <p className="font-mono-num font-bold text-slate-900">~{sheetsInTray}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-medium uppercase text-slate-500">Toner Yield</p>
                        <p className="font-mono-num font-bold text-slate-900">~{tonerYield} pg</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-medium uppercase text-slate-500">Printed Today</p>
                        <p className="font-mono-num font-bold text-blue-700">{p.pagesToday}</p>
                      </div>
                    </div>

                    <div className="mt-4 space-y-3">
                      <div>
                        <div className="mb-1 flex justify-between text-xs text-slate-600">
                          <span>Toner / Ink (~{tonerYield.toLocaleString("en-IN")} pages left)</span>
                          <span className="font-mono-num font-semibold">{p.tonerPct}%</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${p.tonerPct < 25 ? "bg-rose-500" : "bg-blue-600"}`}
                            style={{ width: `${p.tonerPct}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="mb-1 flex justify-between text-xs text-slate-600">
                          <span>Paper Tray (~{sheetsInTray} / {trayCap} sheets)</span>
                          <span className="font-mono-num font-semibold">{p.paperPct}%</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${p.paperPct < 25 ? "bg-amber-500" : "bg-emerald-600"}`}
                            style={{ width: `${p.paperPct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                      {(["ONLINE", "PRINTING", "LOW_PAPER", "OFFLINE"] as PrinterStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => updatePrinter(p.id, { status: st })}
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                            p.status === st
                              ? "border-blue-600 bg-blue-50 text-blue-700"
                              : "border-slate-200 text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          {PRINTER_STATUS_META[st].label}
                        </button>
                      ))}
                      <div className="ml-auto flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => updatePrinter(p.id, { paperPct: 100, status: "ONLINE" })}
                          className="text-[11px] font-semibold text-emerald-700 hover:underline"
                        >
                          Refill Tray
                        </button>
                        <button
                          type="button"
                          onClick={() => updatePrinter(p.id, { tonerPct: 100 })}
                          className="text-[11px] font-semibold text-blue-700 hover:underline"
                        >
                          Replace Toner
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Inventory & Consumables
// ---------------------------------------------------------------------------
export function InventoryView({ symbol, isAdmin }: { symbol: string; isAdmin: boolean }) {
  const qc = useQueryClient();
  const invQ = useQuery({ queryKey: ["inventory"], queryFn: () => apiFetch<InventoryItem[]>("/api/inventory") });
  const usageQ = useQuery({
    queryKey: ["paper-usage"],
    queryFn: () => apiFetch<PaperUsageRecord[]>("/api/inventory/usage"),
    refetchInterval: 10000,
  });
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Paper");
  const [unit, setUnit] = useState("Reams (500 sheets)");
  const [quantity, setQuantity] = useState(10);
  const [minLevel, setMinLevel] = useState(5);
  const [unitCost, setUnitCost] = useState(250);

  async function adjust(id: string, newQty: number) {
    await apiFetch(`/api/inventory/${id}`, { method: "PATCH", body: JSON.stringify({ quantity: Math.max(0, newQty) }) });
    qc.invalidateQueries({ queryKey: ["inventory"] });
    qc.invalidateQueries({ queryKey: ["analytics"] });
  }

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    await apiFetch("/api/inventory", {
      method: "POST",
      body: JSON.stringify({ name, category, unit, quantity, minLevel, unitCost }),
    });
    setName("");
    qc.invalidateQueries({ queryKey: ["inventory"] });
    qc.invalidateQueries({ queryKey: ["analytics"] });
  }

  async function removeItem(id: string) {
    await apiFetch(`/api/inventory/${id}`, { method: "DELETE" });
    qc.invalidateQueries({ queryKey: ["inventory"] });
  }

  const allInv = invQ.data ?? [];
  const paperSheets = allInv
    .filter((i) => i.category.toLowerCase().includes("paper"))
    .reduce((sum, i) => {
      const exact =
        typeof i.sheetsRemaining === "number"
          ? i.sheetsRemaining
          : i.quantity * getUnitMultiplier(i.unit).multiplier;
      return sum + exact;
    }, 0);
  const totalValue = allInv.reduce((sum, i) => sum + i.quantity * i.unitCost, 0);
  const lowCount = allInv.filter((i) => i.quantity <= i.minLevel).length;
  const tonerCount = allInv
    .filter((i) => i.category.toLowerCase().includes("toner") || i.category.toLowerCase().includes("ink"))
    .reduce((sum, i) => sum + i.quantity, 0);
  const usageLog = usageQ.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Inventory &amp; Paper Remaining</h2>
        <p className="text-sm text-slate-500">
          Paper automatically updates every time you mark an order as <strong>Completed</strong>.
        </p>
      </div>

      {/* Simple Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="pf-card p-4">
          <p className="text-xs font-medium text-slate-500">Total Paper Left</p>
          <p className="font-mono-num mt-1 text-2xl font-bold text-blue-700">
            {paperSheets.toLocaleString("en-IN")} <span className="text-sm font-medium text-slate-500">sheets</span>
          </p>
          <p className="text-[11px] text-slate-500">Ready to print right now</p>
        </div>
        <div className="pf-card p-4">
          <p className="text-xs font-medium text-slate-500">Toner &amp; Ink Left</p>
          <p className="font-mono-num mt-1 text-2xl font-bold text-slate-900">
            {tonerCount} <span className="text-sm font-medium text-slate-500">units</span>
          </p>
          <p className="text-[11px] text-slate-500">Cartridges &amp; color sets</p>
        </div>
        <div className="pf-card p-4">
          <p className="text-xs font-medium text-slate-500">Needs Reorder</p>
          <p className={`font-mono-num mt-1 text-2xl font-bold ${lowCount > 0 ? "text-amber-700" : "text-emerald-700"}`}>
            {lowCount} <span className="text-sm font-medium text-slate-500">items</span>
          </p>
          <p className="text-[11px] text-slate-500">
            {lowCount > 0 ? "Order more soon" : "Everything is stocked well"}
          </p>
        </div>
        <div className="pf-card p-4">
          <p className="text-xs font-medium text-slate-500">Total Stock Value</p>
          <p className="font-mono-num mt-1 text-2xl font-bold text-slate-900">
            {fmtMoney(totalValue, symbol)}
          </p>
          <p className="text-[11px] text-slate-500">{allInv.length} shop supplies tracked</p>
        </div>
      </div>

      {/* Add Stock Form */}
      <form onSubmit={addItem} className="pf-card grid gap-3 p-5 sm:grid-cols-6">
        <div className="sm:col-span-2">
          <label className="pf-label">Add New Stock Item</label>
          <input className="pf-input" placeholder="e.g. A4 100 GSM Paper" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="pf-label">Type</label>
          <select
            className="pf-select"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              if (e.target.value === "Paper") setUnit("Reams (500 sheets)");
              else if (e.target.value === "Toner & Ink") setUnit("Cartridges");
              else setUnit("Packs");
            }}
          >
            <option>Paper</option>
            <option>Toner & Ink</option>
            <option>Finishing</option>
            <option>Other</option>
          </select>
        </div>
        <div>
          <label className="pf-label">Packs / Reams</label>
          <input type="number" min={0} className="pf-input font-mono-num" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} />
        </div>
        <div>
          <label className="pf-label">Cost Each ({symbol})</label>
          <input type="number" min={0} className="pf-input font-mono-num" value={unitCost} onChange={(e) => setUnitCost(Number(e.target.value))} />
        </div>
        <div className="flex items-end">
          <button type="submit" className="pf-btn-primary w-full">
            <Plus className="h-4 w-4" /> Add Item
          </button>
        </div>
      </form>

      {/* Clean, Easy-to-Read Stock Table */}
      <div className="pf-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-5 py-3">Item</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Remaining Right Now</th>
                <th className="px-3 py-3">Value</th>
                <th className="px-5 py-3 text-right">Quick Update</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {allInv.map((item) => {
                const { multiplier, pieceLabel } = getUnitMultiplier(item.unit);
                const exactSheets =
                  typeof item.sheetsRemaining === "number"
                    ? item.sheetsRemaining
                    : item.quantity * multiplier;
                const fullPacks = Math.floor(exactSheets / multiplier);
                const loose = exactSheets % multiplier;
                const packName = item.unit.split(" ")[0];
                const low = fullPacks <= item.minLevel;

                return (
                  <tr key={item.id}>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-500">
                        {item.category} · {fmtMoney(item.unitCost, symbol)} per {packName.toLowerCase()}
                      </p>
                    </td>
                    <td className="px-3 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          low
                            ? "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {low ? "Running Low" : "Good Stock"}
                      </span>
                    </td>
                    <td className="px-3 py-3.5">
                      <p className="font-mono-num text-sm font-bold text-slate-900">
                        {multiplier > 1
                          ? `${exactSheets.toLocaleString("en-IN")} ${pieceLabel}`
                          : `${fullPacks} ${item.unit.toLowerCase()}`}
                      </p>
                      {multiplier > 1 && (
                        <p className="text-xs text-slate-500">
                          {fullPacks} full {packName.toLowerCase()}
                          {loose > 0 ? ` + ${loose} extra ${pieceLabel}` : ""}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3.5 font-mono-num text-xs text-slate-700">
                      {fmtMoney(fullPacks * item.unitCost, symbol)}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          title={`Remove 1 ${packName}`}
                          className="pf-btn-secondary px-2.5 py-1 text-xs"
                          onClick={() => adjust(item.id, fullPacks - 1)}
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          title={`Add 1 ${packName}`}
                          className="pf-btn-secondary px-2.5 py-1 text-xs"
                          onClick={() => adjust(item.id, fullPacks + 1)}
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          title={`Add 5 ${packName}`}
                          className="pf-btn-primary px-2.5 py-1 text-xs"
                          onClick={() => adjust(item.id, fullPacks + 5)}
                        >
                          +5
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            className="ml-1 rounded p-1 text-slate-400 hover:text-rose-600"
                            title="Delete item"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Paper Usage After Printing */}
      <div className="pf-card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-bold text-slate-900">Recent Paper Used After Printing</h3>
          <p className="text-xs text-slate-500">
            Shows exactly how many sheets each completed order used and how many remain
          </p>
        </div>
        {usageLog.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-slate-500">
            Mark any order as <strong>Completed</strong> in the Print Queue to see automatic paper deduction here.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {usageLog.slice(0, 15).map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
                <div>
                  <span className="font-mono-num font-bold text-blue-700">{u.token}</span>
                  <span className="mx-1.5 text-slate-400">·</span>
                  <span className="font-medium text-slate-900">{u.customerName}</span>
                  <span className="mx-1.5 text-slate-400">·</span>
                  <span className="text-slate-600">{u.itemName}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono-num rounded bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
                    -{u.sheetsUsed} sheets used
                  </span>
                  <span className="font-mono-num rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                    {u.sheetsLeftAfter.toLocaleString("en-IN")} left
                  </span>
                  <span className="text-slate-400">{timeAgo(u.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Expenses & Finance
// ---------------------------------------------------------------------------
export function ExpensesView({
  symbol,
  analytics,
  isAdmin,
}: {
  symbol: string;
  analytics?: AnalyticsSummary;
  isAdmin: boolean;
}) {
  const qc = useQueryClient();
  const expQ = useQuery({ queryKey: ["expenses"], queryFn: () => apiFetch<Expense[]>("/api/expenses") });
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Paper");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  async function addExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !Number(amount)) return;
    await apiFetch("/api/expenses", {
      method: "POST",
      body: JSON.stringify({ title, category, amount: Number(amount), note }),
    });
    setTitle("");
    setAmount("");
    setNote("");
    qc.invalidateQueries({ queryKey: ["expenses"] });
    qc.invalidateQueries({ queryKey: ["analytics"] });
  }

  async function removeExpense(id: string) {
    await apiFetch(`/api/expenses/${id}`, { method: "DELETE" });
    qc.invalidateQueries({ queryKey: ["expenses"] });
    qc.invalidateQueries({ queryKey: ["analytics"] });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Expenses & Finance</h2>
        <p className="text-sm text-slate-500">Track operating costs and net shop profit</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="pf-card p-5">
          <p className="text-xs font-medium text-slate-500">Gross Revenue</p>
          <p className="font-mono-num mt-1 text-2xl font-bold text-slate-900">
            {fmtMoney(analytics?.totalRevenue ?? 0, symbol)}
          </p>
        </div>
        <div className="pf-card p-5">
          <p className="text-xs font-medium text-slate-500">Total Expenses</p>
          <p className="font-mono-num mt-1 text-2xl font-bold text-rose-700">
            {fmtMoney(analytics?.totalExpenses ?? 0, symbol)}
          </p>
        </div>
        <div className="pf-card p-5">
          <p className="text-xs font-medium text-slate-500">Net Profit</p>
          <p className="font-mono-num mt-1 text-2xl font-bold text-emerald-700">
            {fmtMoney(analytics?.netProfit ?? 0, symbol)}
          </p>
        </div>
      </div>

      <form onSubmit={addExpense} className="pf-card grid gap-3 p-5 sm:grid-cols-5">
        <div className="sm:col-span-2">
          <label className="pf-label">Expense Title</label>
          <input className="pf-input" placeholder="e.g. Toner Refill" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <label className="pf-label">Category</label>
          <select className="pf-select" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option>Paper</option>
            <option>Toner & Ink</option>
            <option>Finishing</option>
            <option>Utilities</option>
            <option>Maintenance</option>
            <option>Rent</option>
          </select>
        </div>
        <div>
          <label className="pf-label">Amount ({symbol})</label>
          <input type="number" min={1} className="pf-input font-mono-num" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="flex items-end">
          <button type="submit" className="pf-btn-primary w-full">
            <Plus className="h-4 w-4" /> Record
          </button>
        </div>
      </form>

      <div className="pf-card overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-medium text-slate-500">
            <tr>
              <th className="px-5 py-3">Title</th>
              <th className="px-3 py-3">Category</th>
              <th className="px-3 py-3">Date</th>
              <th className="px-5 py-3 text-right">Amount</th>
              {isAdmin && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(expQ.data ?? []).map((e) => (
              <tr key={e.id}>
                <td className="px-5 py-3">
                  <p className="font-medium text-slate-900">{e.title}</p>
                  {e.note && <p className="text-xs text-slate-500">{e.note}</p>}
                </td>
                <td className="px-3 py-3 text-xs text-slate-600">{e.category}</td>
                <td className="px-3 py-3 text-xs text-slate-500">
                  {new Date(e.date).toLocaleDateString("en-IN")}
                </td>
                <td className="px-5 py-3 text-right font-mono-num font-semibold text-rose-700">
                  {fmtMoney(e.amount, symbol)}
                </td>
                {isAdmin && (
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => removeExpense(e.id)} className="text-slate-400 hover:text-rose-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. Pricing Rules
// ---------------------------------------------------------------------------
export function PricingRulesView({ symbol, isAdmin }: { symbol: string; isAdmin: boolean }) {
  const qc = useQueryClient();
  const rulesQ = useQuery({ queryKey: ["pricing-rules"], queryFn: () => apiFetch<PriceRule>("/api/pricing-rules") });
  const [form, setForm] = useState<PriceRule | null>(null);
  const [saved, setSaved] = useState(false);

  const data = form ?? rulesQ.data;
  if (!data) return <p className="text-sm text-slate-500">Loading pricing rules…</p>;

  const fields: Array<{ key: keyof PriceRule; label: string }> = [
    { key: "bwSingleA4", label: `B&W Single A4 (${symbol}/pg)` },
    { key: "bwDoubleA4", label: `B&W Double A4 (${symbol}/sheet)` },
    { key: "colorSingleA4", label: `Color Single A4 (${symbol}/pg)` },
    { key: "colorDoubleA4", label: `Color Double A4 (${symbol}/sheet)` },
    { key: "a3Multiplier", label: "A3 Size Multiplier (×)" },
    { key: "legalMultiplier", label: "Legal Size Multiplier (×)" },
    { key: "photo4x6", label: `4×6 Photo Print (${symbol})` },
    { key: "bindingStapled", label: `Stapled Binding (${symbol})` },
    { key: "bindingSpiral", label: `Spiral Binding (${symbol})` },
    { key: "bindingHardbound", label: `Hardbound Binding (${symbol})` },
    { key: "laminationSingle", label: `Single Lamination (${symbol})` },
    { key: "laminationDouble", label: `Double Lamination (${symbol})` },
    { key: "bulkThreshold", label: "Bulk Discount Threshold (pages)" },
    { key: "bulkDiscountPct", label: "Bulk Discount (%)" },
    { key: "expressFee", label: `Express Priority Fee (${symbol})` },
    { key: "deliveryBaseFee", label: `Delivery Base Fee (${symbol})` },
    { key: "deliveryPerKm", label: `Delivery Per Km (${symbol}/km)` },
  ];

  async function save() {
    if (!data) return;
    await apiFetch("/api/pricing-rules", { method: "PUT", body: JSON.stringify(data) });
    setForm(null);
    setSaved(true);
    qc.invalidateQueries({ queryKey: ["pricing-rules"] });
    qc.invalidateQueries({ queryKey: ["public-config"] });
    setTimeout(() => setSaved(false), 2500);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Pricing Rules</h2>
          <p className="text-sm text-slate-500">All customer quotes & walk-in POS bills use these live rates</p>
        </div>
        {saved && (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4" /> Saved
          </span>
        )}
      </div>

      <div className="pf-card p-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map((f) => (
            <div key={f.key}>
              <label className="pf-label">{f.label}</label>
              <input
                type="number"
                step="any"
                disabled={!isAdmin}
                className="pf-input font-mono-num"
                value={Number(data[f.key] ?? 0)}
                onChange={(e) => setForm({ ...data, [f.key]: Number(e.target.value) })}
              />
            </div>
          ))}
        </div>
        {isAdmin ? (
          <button type="button" className="pf-btn-primary mt-6" onClick={save}>
            Save Pricing Rules
          </button>
        ) : (
          <p className="mt-4 text-xs text-slate-500">Only administrators can edit pricing rules.</p>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 7. Settings & Customer QR
// ---------------------------------------------------------------------------
export function SettingsQrView({ health }: { health?: HealthInfo }) {
  const qc = useQueryClient();
  const settingsQ = useQuery({ queryKey: ["settings"], queryFn: () => apiFetch<ShopSetting>("/api/settings") });
  const qrQ = useQuery({
    queryKey: ["customer-qr"],
    queryFn: () => apiFetch<{ url: string; image: string }>("/api/settings/customer-qr"),
  });
  const storageQ = useQuery({
    queryKey: ["storage-stats"],
    queryFn: () =>
      apiFetch<{
        source: "POSTGRESQL" | "LOCAL_STORE";
        database: { usedMb: number; limitMb: number; remainingMb: number; usedPct: number; usedBytes: number };
        uploads: { filesCount: number; usedMb: number; limitMb: number; remainingMb: number; usedPct: number };
        counts: {
          orders: number;
          documents: number;
          printers: number;
          inventory: number;
          expenses: number;
          users: number;
          auditLogs: number;
          notifications: number;
        };
      }>("/api/admin/storage-stats"),
    refetchInterval: 30000,
  });
  const filesQ = useQuery({
    queryKey: ["admin-files"],
    queryFn: () =>
      apiFetch<
        Array<{
          id: string;
          originalName: string;
          mimeType: string;
          sizeBytes: number;
          pageCount: number;
          createdAt: string;
          linkedOrderToken: string | null;
          linkedOrderStatus: OrderStatus | null;
        }>
      >("/api/admin/files"),
  });
  const [cleanupMsg, setCleanupMsg] = useState("");
  const [cleaning, setCleaning] = useState(false);

  async function deleteSingleFile(id: string, fileName: string) {
    if (!window.confirm(`Delete uploaded file "${fileName}" to free up storage? (Order history is kept.)`)) {
      return;
    }
    const res = await apiFetch<{ freedMb: number }>(`/api/admin/files/${id}`, { method: "DELETE" });
    setCleanupMsg(`Deleted "${fileName}" — freed ${res.freedMb.toFixed(2)} MB.`);
    qc.invalidateQueries({ queryKey: ["admin-files"] });
    qc.invalidateQueries({ queryKey: ["storage-stats"] });
    qc.invalidateQueries({ queryKey: ["orders"] });
  }

  async function cleanupCompletedFiles() {
    if (
      !window.confirm(
        "Delete all uploaded files from Completed / Cancelled orders? Active queue files and your shop photo will NOT be deleted."
      )
    ) {
      return;
    }
    setCleaning(true);
    try {
      const res = await apiFetch<{ deletedCount: number; freedMb: number }>(
        "/api/admin/files/cleanup-completed",
        { method: "POST" }
      );
      setCleanupMsg(
        res.deletedCount > 0
          ? `Deleted ${res.deletedCount} file(s) — freed ${res.freedMb.toFixed(2)} MB.`
          : "No completed or unused files to delete."
      );
      qc.invalidateQueries({ queryKey: ["admin-files"] });
      qc.invalidateQueries({ queryKey: ["storage-stats"] });
      qc.invalidateQueries({ queryKey: ["orders"] });
    } finally {
      setCleaning(false);
    }
  }
  const [form, setForm] = useState<ShopSetting | null>(null);
  const [saved, setSaved] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [previewPopup, setPreviewPopup] = useState(false);

  const data = form ?? settingsQ.data;
  if (!data) return <p className="text-sm text-slate-500">Loading settings…</p>;

  async function handleShopImageUpload(file: File | undefined) {
    if (!file || !data) return;
    setUploadingImg(true);
    try {
      const dataBase64 = await fileToBase64(file);
      const doc = await apiFetch<{ previewUrl: string }>("/api/uploads", {
        method: "POST",
        body: JSON.stringify({ fileName: file.name, mimeType: file.type, dataBase64 }),
      });
      setForm({ ...data, shopImageUrl: doc.previewUrl });
    } finally {
      setUploadingImg(false);
    }
  }

  function triggerPreview() {
    setPreviewPopup(true);
    setTimeout(() => setPreviewPopup(false), 2000);
  }

  async function save() {
    if (!data) return;
    await apiFetch("/api/settings", { method: "PUT", body: JSON.stringify(data) });
    setForm(null);
    setSaved(true);
    qc.invalidateQueries({ queryKey: ["settings"] });
    qc.invalidateQueries({ queryKey: ["customer-qr"] });
    qc.invalidateQueries({ queryKey: ["public-config"] });
    setTimeout(() => setSaved(false), 2500);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Settings & Customer QR</h2>
          <p className="text-sm text-slate-500">Configure shop identity, UPI ID, storage & customer Wi-Fi QR poster</p>
        </div>
        {saved && (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4" /> Settings saved
          </span>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="pf-card space-y-4 p-6 lg:col-span-2">
          {/* Shop Open / Closed Status Box */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div>
              <p className="text-sm font-bold text-slate-900">Shop Open / Closed Status</p>
              <p className="text-xs text-slate-500">
                When closed, customers see a closed banner and cannot place new portal orders.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setForm({ ...data, isOpen: data.isOpen === false ? true : false })}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-bold transition ${
                data.isOpen !== false
                  ? "border-emerald-300 bg-emerald-100 text-emerald-800"
                  : "border-rose-300 bg-rose-100 text-rose-800"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${data.isOpen !== false ? "bg-emerald-600" : "bg-rose-600"}`}
              />
              {data.isOpen !== false ? "OPEN FOR ORDERS" : "CLOSED"}
            </button>
          </div>

          {/* QR Welcome Popup Editor */}
          <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900">QR Welcome Popup (2 Seconds)</p>
                <p className="text-xs text-slate-600">
                  Shows your shop photo, name &amp; address for 2 seconds when customers scan the QR code.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={triggerPreview} className="pf-btn-secondary px-3 py-1 text-xs">
                  <Eye className="h-3.5 w-3.5" /> Preview Popup
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...data, showWelcomePopup: data.showWelcomePopup === false ? true : false })}
                  className={`rounded-full border px-3 py-1 text-xs font-bold ${
                    data.showWelcomePopup !== false
                      ? "border-blue-300 bg-blue-100 text-blue-800"
                      : "border-slate-300 bg-white text-slate-600"
                  }`}
                >
                  {data.showWelcomePopup !== false ? "ON" : "OFF"}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {data.shopImageUrl ? (
                <img
                  src={apiUrl(data.shopImageUrl)}
                  alt="Shop preview"
                  className="h-16 w-24 rounded-lg border border-slate-200 object-cover bg-white"
                />
              ) : (
                <div className="flex h-16 w-24 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-[11px] text-slate-400">
                  No Photo
                </div>
              )}
              <div className="flex-1 min-w-[200px] space-y-2">
                <div className="flex flex-wrap gap-2">
                  <label className="pf-btn-secondary cursor-pointer px-3 py-1.5 text-xs">
                    <ImagePlus className="h-3.5 w-3.5" />
                    {uploadingImg ? "Uploading…" : "Upload Shop Photo"}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleShopImageUpload(e.target.files?.[0])}
                    />
                  </label>
                  {data.shopImageUrl && (
                    <button
                      type="button"
                      className="text-xs font-medium text-rose-600 hover:underline"
                      onClick={() => setForm({ ...data, shopImageUrl: "" })}
                    >
                      Remove Photo
                    </button>
                  )}
                </div>
                <input
                  className="pf-input text-xs"
                  placeholder="Or paste image URL (https://...)"
                  value={String(data.shopImageUrl ?? "")}
                  onChange={(e) => setForm({ ...data, shopImageUrl: e.target.value })}
                />
              </div>
            </div>
          </div>

          {previewPopup && (
            <div
              onClick={() => setPreviewPopup(false)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
            >
              <div className="w-full max-w-sm overflow-hidden rounded-2xl bg-white text-center shadow-2xl">
                {data.shopImageUrl ? (
                  <img src={apiUrl(data.shopImageUrl)} alt={data.shopName} className="h-44 w-full object-cover" />
                ) : (
                  <div className="flex h-36 items-center justify-center bg-gradient-to-br from-blue-900 to-blue-600 text-lg font-bold text-white">
                    {data.shopName}
                  </div>
                )}
                <div className="px-6 py-5">
                  <h3 className="text-xl font-bold text-slate-900">{data.shopName}</h3>
                  <p className="mt-1 text-xs text-slate-500">{data.tagline}</p>
                  {data.address && <p className="mt-2 text-xs font-medium text-slate-700">{data.address}</p>}
                  <p className="mt-3 text-[11px] text-slate-400">Auto-closes in 2 seconds…</p>
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ["shopName", "Shop Name"],
                ["tagline", "Tagline"],
                ["phone", "Shop Phone"],
                ["address", "Shop Address"],
                ["merchantName", "UPI Merchant Name"],
                ["merchantUpiId", "Merchant UPI ID"],
                ["localUrl", "Local Customer URL"],
                ["publicUrl", "Optional Public URL"],
                ["storagePath", "Private Storage Path"],
              ] as const
            ).map(([k, label]) => (
              <div key={k}>
                <label className="pf-label">{label}</label>
                <input
                  className="pf-input"
                  value={String(data[k] ?? "")}
                  onChange={(e) => setForm({ ...data, [k]: e.target.value })}
                />
              </div>
            ))}
            <div>
              <label className="pf-label">Delivery Radius (km)</label>
              <input
                type="number"
                className="pf-input font-mono-num"
                value={Number(data.deliveryRadiusKm ?? 10)}
                onChange={(e) => setForm({ ...data, deliveryRadiusKm: Number(e.target.value) })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="pf-label">Message Shown When Shop Is Closed</label>
              <input
                className="pf-input"
                placeholder="Shop is currently closed. Please check back during working hours."
                value={String(data.closedMessage ?? "")}
                onChange={(e) => setForm({ ...data, closedMessage: e.target.value })}
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            <strong>Active Storage Engine:</strong>{" "}
            {health?.storageMode === "POSTGRESQL" ? "PostgreSQL (Prisma)" : "Local Persistent Store (JSON + local disk)"}
            . To switch to PostgreSQL, add <code className="font-mono-num">DATABASE_URL</code> to{" "}
            <code className="font-mono-num">backend/.env</code> and run Prisma migrate.
          </div>

          <button type="button" className="pf-btn-primary" onClick={save}>
            Save Shop Settings
          </button>
        </div>

        <div className="pf-card flex flex-col items-center p-6 text-center">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
            <QrCode className="h-4 w-4 text-blue-600" /> Customer Upload QR
          </div>
          {qrQ.data?.image && (
            <img
              src={qrQ.data.image}
              alt="Customer Portal QR"
              className="w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-sm"
            />
          )}
          <p className="mt-3 break-all font-mono-num text-xs text-slate-500">{qrQ.data?.url}</p>
          <p className="mt-2 text-xs text-slate-500">
            Customers scan this poster on your shop counter to upload files straight from their phone.
          </p>
          <div className="mt-4 flex w-full gap-2">
            {qrQ.data?.image && (
              <a
                download="printflow-customer-qr.png"
                href={qrQ.data.image}
                className="pf-btn-primary flex-1 text-xs"
              >
                <Download className="h-3.5 w-3.5" /> Download PNG
              </a>
            )}
            <button type="button" className="pf-btn-secondary flex-1 text-xs" onClick={() => window.print()}>
              Print Poster
            </button>
          </div>
        </div>
      </div>

      {/* Supabase Database & File Storage Usage Card */}
      {storageQ.data && (
        <div className="pf-card p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Database &amp; Storage Usage
              </h3>
              <p className="text-xs text-slate-500">
                {storageQ.data.source === "POSTGRESQL"
                  ? "Connected to Supabase PostgreSQL (500 MB Free Tier limit)"
                  : "Running on Local Persistent Store (measured against 500 MB Supabase Free Tier reference)"}
              </p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                storageQ.data.source === "POSTGRESQL"
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {storageQ.data.source === "POSTGRESQL" ? "Supabase Live" : "Local Store"}
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {/* Database Bar */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-slate-900">Database Space</span>
                <span className="font-mono-num text-xs font-bold text-blue-700">
                  {storageQ.data.database.usedMb.toFixed(2)} MB / {storageQ.data.database.limitMb} MB
                </span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full ${
                    storageQ.data.database.usedPct >= 90
                      ? "bg-rose-500"
                      : storageQ.data.database.usedPct >= 75
                        ? "bg-amber-500"
                        : "bg-emerald-600"
                  }`}
                  style={{ width: `${Math.max(2, storageQ.data.database.usedPct)}%` }}
                />
              </div>
              <div className="mt-2 flex justify-between text-xs text-slate-600">
                <span>
                  <strong className="font-mono-num text-slate-900">
                    {storageQ.data.database.remainingMb.toFixed(2)} MB
                  </strong>{" "}
                  remaining
                </span>
                <span className="font-mono-num">{storageQ.data.database.usedPct}% used</span>
              </div>
            </div>

            {/* Uploaded Files Bar */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-slate-900">
                  Uploaded Files ({storageQ.data.uploads.filesCount})
                </span>
                <span className="font-mono-num text-xs font-bold text-blue-700">
                  {storageQ.data.uploads.usedMb.toFixed(2)} MB / {storageQ.data.uploads.limitMb} MB
                </span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full ${
                    storageQ.data.uploads.usedPct >= 90
                      ? "bg-rose-500"
                      : storageQ.data.uploads.usedPct >= 75
                        ? "bg-amber-500"
                        : "bg-blue-600"
                  }`}
                  style={{ width: `${Math.max(2, storageQ.data.uploads.usedPct)}%` }}
                />
              </div>
              <div className="mt-2 flex justify-between text-xs text-slate-600">
                <span>
                  <strong className="font-mono-num text-slate-900">
                    {storageQ.data.uploads.remainingMb.toFixed(2)} MB
                  </strong>{" "}
                  remaining
                </span>
                <span className="font-mono-num">{storageQ.data.uploads.usedPct}% used</span>
              </div>
            </div>
          </div>

          {/* Record Counts */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
            {(
              [
                ["Orders", storageQ.data.counts.orders],
                ["Docs", storageQ.data.counts.documents],
                ["Printers", storageQ.data.counts.printers],
                ["Inventory", storageQ.data.counts.inventory],
                ["Expenses", storageQ.data.counts.expenses],
                ["Users", storageQ.data.counts.users],
                ["Audit Logs", storageQ.data.counts.auditLogs],
                ["Alerts", storageQ.data.counts.notifications],
              ] as const
            ).map(([label, val]) => (
              <div key={label} className="rounded-lg border border-slate-200 bg-white p-2.5 text-center">
                <p className="font-mono-num text-base font-bold text-slate-900">{val}</p>
                <p className="text-[11px] text-slate-500">{label}</p>
              </div>
            ))}
          </div>

          {/* Delete Files to Free Up Storage */}
          <div className="mt-6 border-t border-slate-200 pt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Manage Uploaded Files</h4>
                <p className="text-xs text-slate-500">
                  Delete old customer PDFs/images to free up storage. Billing &amp; order history stay intact.
                </p>
              </div>
              <button
                type="button"
                disabled={cleaning || (filesQ.data?.length ?? 0) === 0}
                onClick={cleanupCompletedFiles}
                className="pf-btn-danger text-xs"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {cleaning ? "Cleaning…" : "Delete Completed Files"}
              </button>
            </div>

            {cleanupMsg && (
              <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                {cleanupMsg}
              </p>
            )}

            {(filesQ.data?.length ?? 0) === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 py-5 text-center text-xs text-slate-500">
                No uploaded files stored right now.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 font-medium text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">File Name</th>
                      <th className="px-3 py-2.5">Order</th>
                      <th className="px-3 py-2.5">Size</th>
                      <th className="px-3 py-2.5">Uploaded</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {(filesQ.data ?? []).map((f) => {
                      const sizeMb = (f.sizeBytes / (1024 * 1024)).toFixed(2);
                      const isShopPhoto = Boolean(data.shopImageUrl?.includes(f.id));
                      return (
                        <tr key={f.id}>
                          <td className="max-w-[220px] truncate px-4 py-2.5 font-medium text-slate-900">
                            {f.originalName}
                            {isShopPhoto && (
                              <span className="ml-1.5 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                                Shop Photo
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            {f.linkedOrderToken ? (
                              <span>
                                <strong className="font-mono-num text-blue-700">{f.linkedOrderToken}</strong>{" "}
                                ({f.linkedOrderStatus})
                              </span>
                            ) : (
                              <span className="text-slate-400">Unlinked</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-mono-num text-slate-700">{sizeMb} MB</td>
                          <td className="px-3 py-2.5 text-slate-500">{timeAgo(f.createdAt)}</td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => deleteSingleFile(f.id, f.originalName)}
                              className="inline-flex items-center gap-1 rounded px-2 py-1 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 8. Audit Logs & Team
// ---------------------------------------------------------------------------
export function AuditAndUsersView() {
  const qc = useQueryClient();
  const logsQ = useQuery({ queryKey: ["audit-logs"], queryFn: () => apiFetch<AuditLog[]>("/api/audit-logs") });
  const usersQ = useQuery({ queryKey: ["users"], queryFn: () => apiFetch<UserItem[]>("/api/users") });

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("STAFF");
  const [userErr, setUserErr] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [pwSaving, setPwSaving] = useState(false);

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwErr("");
    setPwMsg("");
    if (newPassword.length < 8) {
      return setPwErr("New password must be at least 8 characters.");
    }
    if (newPassword !== confirmPassword) {
      return setPwErr("New password and confirmation do not match.");
    }
    setPwSaving(true);
    try {
      await apiFetch("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwMsg("Password updated successfully.");
      qc.invalidateQueries({ queryKey: ["audit-logs"] });
    } catch (err) {
      setPwErr((err as Error).message);
    } finally {
      setPwSaving(false);
    }
  }

  async function addUser(e: React.FormEvent) {
    e.preventDefault();
    setUserErr("");
    try {
      await apiFetch("/api/users", {
        method: "POST",
        body: JSON.stringify({ displayName, email, password, role }),
      });
      setDisplayName("");
      setEmail("");
      setPassword("");
      qc.invalidateQueries({ queryKey: ["users"] });
    } catch (err) {
      setUserErr((err as Error).message);
    }
  }

  async function toggleUser(u: UserItem) {
    await apiFetch(`/api/users/${u.id}`, {
      method: "PATCH",
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    qc.invalidateQueries({ queryKey: ["users"] });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Team &amp; Audit Logs</h2>
        <p className="text-sm text-slate-500">Change your admin password, manage staff accounts &amp; review activity</p>
      </div>

      {/* Change Admin Password Card */}
      <form onSubmit={handleChangePassword} autoComplete="off" className="pf-card p-5">
        <h3 className="mb-1 text-sm font-bold text-slate-900">Change Admin Password</h3>
        <p className="mb-4 text-xs text-slate-500">
          Update your password regularly (minimum 8 characters, stored securely with Argon2).
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="pf-label">Current Password</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              className="pf-input"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
            />
          </div>
          <div>
            <label className="pf-label">New Password</label>
            <input
              type="password"
              required
              autoComplete="new-password"
              className="pf-input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 8 characters"
            />
          </div>
          <div>
            <label className="pf-label">Confirm New Password</label>
            <input
              type="password"
              required
              autoComplete="new-password"
              className="pf-input"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
            />
          </div>
        </div>
        {pwErr && <p className="mt-2.5 text-xs font-medium text-rose-600">{pwErr}</p>}
        {pwMsg && (
          <p className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4" /> {pwMsg}
          </p>
        )}
        <div className="mt-4">
          <button type="submit" disabled={pwSaving} className="pf-btn-primary text-xs">
            {pwSaving ? "Updating…" : "Update Password"}
          </button>
        </div>
      </form>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="pf-card p-5">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Staff Accounts</h3>
          <div className="mb-4 space-y-2">
            {(usersQ.data ?? []).map((u) => (
              <div key={u.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 text-sm">
                <div>
                  <p className="font-semibold text-slate-900">
                    {u.displayName}{" "}
                    <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                      {u.role}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500">{u.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleUser(u)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                    u.isActive ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                  }`}
                >
                  {u.isActive ? "Active" : "Disabled"}
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={addUser} className="space-y-2.5 border-t border-slate-100 pt-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <UserPlus className="h-3.5 w-3.5 text-blue-600" /> Add Team Member
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <input className="pf-input" placeholder="Full Name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
              <input className="pf-input" type="email" placeholder="email@printflow.local" value={email} onChange={(e) => setEmail(e.target.value)} />
              <input className="pf-input" type="password" placeholder="Password (6+ chars)" value={password} onChange={(e) => setPassword(e.target.value)} />
              <select className="pf-select" value={role} onChange={(e) => setRole(e.target.value as Role)}>
                <option value="STAFF">Staff Operator</option>
                <option value="ADMIN">Administrator</option>
              </select>
            </div>
            {userErr && <p className="text-xs text-rose-600">{userErr}</p>}
            <button type="submit" className="pf-btn-primary text-xs">
              Create Account
            </button>
          </form>
        </div>

        <div className="pf-card overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-bold text-slate-900">Audit Activity</h3>
          </div>
          <div className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto">
            {(logsQ.data ?? []).slice(0, 40).map((log) => (
              <div key={log.id} className="px-5 py-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">{log.actorName}</span>
                  <span className="text-slate-400">{timeAgo(log.createdAt)}</span>
                </div>
                <p className="mt-0.5 text-slate-600">
                  <code className="font-mono-num rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                    {log.action}
                  </code>{" "}
                  on <span className="font-medium">{log.resource}</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
