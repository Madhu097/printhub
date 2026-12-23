import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  MapPin,
  Phone,
  Plus,
  Printer,
  QrCode,
  Search,
  Sparkles,
  Trash2,
  Truck,
  UploadCloud,
  Zap,
} from "lucide-react";
import { apiFetch, apiUrl, fileToBase64, fmtMoney, ORDER_STATUS_META, PAYMENT_STATUS_META } from "../api";
import { BrandLogo } from "./BrandLogo";
import type { FulfillmentType, Order, OrderItemInput, OrderQuote, PublicConfig } from "../types";

interface Props {
  initialMode?: "order" | "track";
}

export function CustomerPortal({ initialMode = "order" }: Props) {
  const [mode, setMode] = useState<"order" | "track" | "done">(initialMode);
  const [items, setItems] = useState<OrderItemInput[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [fulfillment, setFulfillment] = useState<FulfillmentType>("PICKUP");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryKm, setDeliveryKm] = useState(2);
  const [isExpress, setIsExpress] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [upiQrImage, setUpiQrImage] = useState("");
  const [utr, setUtr] = useState("");
  const [utrMessage, setUtrMessage] = useState("");

  const [trackInput, setTrackInput] = useState("");
  const [trackError, setTrackError] = useState("");
  const [trackedOrder, setTrackedOrder] = useState<Order | null>(null);
  const [trackedQr, setTrackedQr] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showPopup, setShowPopup] = useState(false);
  const popupShownRef = useRef(false);

  const configQ = useQuery({
    queryKey: ["public-config"],
    queryFn: () => apiFetch<PublicConfig>("/api/public/config"),
    refetchInterval: 5000,
  });

  useEffect(() => {
    if (!configQ.data || popupShownRef.current || mode !== "order") return;
    popupShownRef.current = true;
    if (configQ.data.showWelcomePopup === false) return;
    setShowPopup(true);
    const timer = setTimeout(() => setShowPopup(false), 2000);
    return () => clearTimeout(timer);
  }, [configQ.data, mode]);

  const isShopOpen = configQ.data?.isOpen !== false;

  const symbol = configQ.data?.currencySymbol || "₹";

  const quoteQ = useQuery({
    queryKey: ["quote", items, isExpress, fulfillment, deliveryKm],
    queryFn: () =>
      apiFetch<OrderQuote>("/api/pricing/calculate", {
        method: "POST",
        body: JSON.stringify({ items, isExpress, fulfillment, deliveryKm }),
      }),
    enabled: items.length > 0,
  });

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  async function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setUploading(true);
    setUploadError("");
    try {
      const added: OrderItemInput[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setUploadProgress(`Uploading ${i + 1} of ${files.length}: ${file.name}`);
        const dataBase64 = await fileToBase64(file);
        const doc = await apiFetch<{
          id: string;
          originalName: string;
          pageCount: number;
          mimeType: string;
          previewUrl: string;
        }>("/api/uploads", {
          method: "POST",
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type,
            dataBase64,
          }),
        });
        added.push({
          id: doc.id,
          documentId: doc.id,
          fileName: doc.originalName,
          mimeType: doc.mimeType,
          previewUrl: doc.previewUrl,
          pageCount: doc.pageCount || 1,
          pageRange: "All",
          copies: 1,
          colorMode: "BW",
          sides: "SINGLE",
          paperSize: "A4",
          binding: "NONE",
          lamination: "NONE",
        });
      }
      setItems((prev) => [...prev, ...added]);
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setUploading(false);
      setUploadProgress("");
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function addManualItem() {
    setItems((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        fileName: `Document_${prev.length + 1}.pdf`,
        pageCount: 5,
        pageRange: "All",
        copies: 1,
        colorMode: "BW",
        sides: "SINGLE",
        paperSize: "A4",
        binding: "NONE",
        lamination: "NONE",
      },
    ]);
  }

  function updateItem(idx: number, patch: Partial<OrderItemInput>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  function removeItem(idx: number) {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  }

  async function placeOrder(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError("");
    if (!customerName.trim()) return setSubmitError("Please enter your name.");
    if (fulfillment === "DELIVERY" && !customerPhone.trim()) {
      return setSubmitError("Phone number is required for home delivery.");
    }
    if (items.length === 0) return setSubmitError("Upload at least one file to print.");
    setSubmitting(true);
    try {
      const res = await apiFetch<{ order: Order; upiQrImage: string }>("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          customerName,
          customerPhone,
          source: "CUSTOMER",
          fulfillment,
          deliveryAddress,
          deliveryKm,
          isExpress,
          notes,
          paymentMethod: "UPI",
          items,
        }),
      });
      setCreatedOrder(res.order);
      setUpiQrImage(res.upiQrImage);
      setUtr("");
      setUtrMessage("");
      setMode("done");
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function submitUtr(orderId: string, isTracker = false) {
    if (!utr.trim()) return;
    setUtrMessage("");
    try {
      const res = await apiFetch<{ order: Order }>(`/api/orders/${orderId}/submit-payment`, {
        method: "POST",
        body: JSON.stringify({ paymentRef: utr }),
      });
      if (isTracker) setTrackedOrder(res.order);
      else setCreatedOrder(res.order);
      setUtrMessage("Reference submitted! Our staff will verify it shortly.");
    } catch (err) {
      setUtrMessage((err as Error).message);
    }
  }

  async function lookupOrder(e: React.FormEvent) {
    e.preventDefault();
    setTrackError("");
    setTrackedOrder(null);
    if (!trackInput.trim()) return;
    try {
      const res = await apiFetch<{ order: Order; upiQrImage: string }>(
        `/api/orders/track/${encodeURIComponent(trackInput.trim())}`
      );
      setTrackedOrder(res.order);
      setTrackedQr(res.upiQrImage);
    } catch (err) {
      setTrackError((err as Error).message);
    }
  }

  const steps: Array<{ key: Order["status"]; label: string }> = [
    { key: "PENDING", label: "Received" },
    { key: "PRINTING", label: "Printing" },
    { key: "READY", label: "Ready" },
    { key: "COMPLETED", label: "Completed" },
  ];

  function renderTrackerCard(order: Order, qrImg: string, isTracker: boolean) {
    const activeIndex = steps.findIndex((s) => s.key === order.status);
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="pf-card overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-6 py-5 sm:flex sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Order Token</p>
              <p className="font-mono-num mt-0.5 text-3xl font-bold text-blue-700">{order.token}</p>
              <p className="mt-1 text-sm text-slate-600">{order.customerName}</p>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 sm:mt-0">
              <span
                className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${ORDER_STATUS_META[order.status].badge}`}
              >
                {ORDER_STATUS_META[order.status].label}
              </span>
              <span
                className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${PAYMENT_STATUS_META[order.paymentStatus].badge}`}
              >
                {PAYMENT_STATUS_META[order.paymentStatus].label}
              </span>
            </div>
          </div>

          <div className="px-6 py-6">
            <div className="mb-6 grid grid-cols-4 gap-2">
              {steps.map((s, idx) => {
                const done = activeIndex >= idx;
                return (
                  <div key={s.key} className="text-center">
                    <div
                      className={`mx-auto mb-2 h-2 w-full rounded-full ${done ? "bg-blue-600" : "bg-slate-200"}`}
                    />
                    <span className={`text-xs font-medium ${done ? "text-slate-900" : "text-slate-400"}`}>
                      {s.label}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <h3 className="mb-3 text-sm font-semibold text-slate-900">Print Items</h3>
                <div className="space-y-2.5">
                  {order.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-sm"
                    >
                      <div className="min-w-0 pr-3">
                        <p className="truncate font-medium text-slate-900">{item.fileName}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {item.effectivePages} pg × {item.copies} · {item.colorMode} · {item.sides} · {item.paperSize}
                          {item.binding !== "NONE" ? ` · ${item.binding}` : ""}
                        </p>
                      </div>
                      <span className="font-mono-num shrink-0 font-semibold text-slate-900">
                        {fmtMoney(item.lineTotal, symbol)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 space-y-1.5 border-t border-slate-200 pt-3 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span className="font-mono-num">{fmtMoney(order.subtotal, symbol)}</span>
                  </div>
                  {order.discount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Bulk discount</span>
                      <span className="font-mono-num">−{fmtMoney(order.discount, symbol)}</span>
                    </div>
                  )}
                  {order.expressFee > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Express priority</span>
                      <span className="font-mono-num">{fmtMoney(order.expressFee, symbol)}</span>
                    </div>
                  )}
                  {order.deliveryFee > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Delivery ({order.deliveryKm} km)</span>
                      <span className="font-mono-num">{fmtMoney(order.deliveryFee, symbol)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                    <span>Total Payable</span>
                    <span className="font-mono-num">{fmtMoney(order.totalAmount, symbol)}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-center">
                <div className="mb-2 flex items-center justify-center gap-1.5 text-sm font-semibold text-slate-900">
                  <QrCode className="h-4 w-4 text-blue-600" />
                  Scan to Pay via UPI
                </div>
                {qrImg ? (
                  <img src={qrImg} alt="UPI Payment QR" className="mx-auto h-44 w-44 rounded-lg border border-slate-200 bg-white p-2" />
                ) : (
                  <p className="py-6 text-xs text-slate-500">Pay at counter when collecting your prints.</p>
                )}
                {order.paymentStatus !== "VERIFIED" && (
                  <div className="mt-4 text-left">
                    <label className="pf-label">Submit UPI Transaction / UTR Reference</label>
                    <div className="flex gap-2">
                      <input
                        className="pf-input font-mono-num"
                        placeholder="e.g. 435892110442"
                        value={utr}
                        onChange={(e) => setUtr(e.target.value)}
                      />
                      <button
                        type="button"
                        className="pf-btn-primary shrink-0"
                        onClick={() => submitUtr(order.id, isTracker)}
                      >
                        Submit
                      </button>
                    </div>
                    {utrMessage && <p className="mt-1.5 text-xs font-medium text-emerald-700">{utrMessage}</p>}
                  </div>
                )}
                {order.paymentStatus === "VERIFIED" && (
                  <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Payment Verified
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3 no-print">
              <button
                type="button"
                className="pf-btn-primary"
                onClick={() => {
                  setItems([]);
                  setNotes("");
                  setMode("order");
                }}
              >
                Place Another Order
              </button>
              <button type="button" className="pf-btn-secondary" onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> Print Token Receipt
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7F9]">
      {/* 2-Second Welcome Shop Popup (shown when customer scans QR) */}
      {showPopup && (
        <div
          onClick={() => setShowPopup(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm overflow-hidden rounded-2xl bg-white text-center shadow-2xl"
          >
            {configQ.data?.shopImageUrl ? (
              <div className="h-44 w-full bg-slate-100">
                <img
                  src={apiUrl(configQ.data.shopImageUrl)}
                  alt={configQ.data.shopName}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="flex h-36 items-center justify-center bg-gradient-to-br from-blue-900 to-blue-600">
                <BrandLogo size={76} className="shadow-lg" />
              </div>
            )}
            <div className="px-6 py-5">
              <span
                className={`mb-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  isShopOpen ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${isShopOpen ? "bg-emerald-500" : "bg-rose-500"}`} />
                {isShopOpen ? "OPEN NOW" : "CURRENTLY CLOSED"}
              </span>
              <h2 className="text-xl font-bold text-slate-900">
                {configQ.data?.shopName || "Vinayaka PrintHub"}
              </h2>
              {configQ.data?.tagline && (
                <p className="mt-0.5 text-xs text-slate-500">{configQ.data.tagline}</p>
              )}
              {configQ.data?.address && (
                <p className="mt-2.5 inline-flex items-center justify-center gap-1 text-xs font-medium text-slate-700">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                  {configQ.data.address}
                </p>
              )}
              {configQ.data?.phone && (
                <p className="mt-1 inline-flex items-center justify-center gap-1 text-xs text-slate-500">
                  <Phone className="h-3 w-3 text-slate-400" /> {configQ.data.phone}
                </p>
              )}
              <button
                type="button"
                onClick={() => setShowPopup(false)}
                className="mt-4 block w-full rounded-lg bg-slate-100 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200"
              >
                Continue to Upload
              </button>
            </div>
            <div className="h-1 w-full bg-slate-100">
              <div className="h-full animate-pulse bg-blue-600" />
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur no-print">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <BrandLogo size={38} className="shadow-sm" />
            <div>
              <h1 className="text-base font-bold leading-tight text-slate-900">
                {configQ.data?.shopName || "Vinayaka PrintHub"}
              </h1>
              <p className="text-xs text-slate-500">
                {configQ.data?.tagline || "Smart Printing & Xerox Center"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                mode === "order" || mode === "done"
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
              onClick={() => setMode("order")}
            >
              Order Print
            </button>
            <button
              type="button"
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                mode === "track" ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-100"
              }`}
              onClick={() => setMode("track")}
            >
              Track Order
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {mode === "done" && createdOrder ? (
          renderTrackerCard(createdOrder, upiQrImage, false)
        ) : mode === "track" ? (
          <div className="mx-auto max-w-3xl space-y-6">
            <div className="pf-card p-6">
              <h2 className="text-xl font-bold text-slate-900">Track your print order</h2>
              <p className="mt-1 text-sm text-slate-500">
                Enter your token number (try <span className="font-mono-num font-semibold text-slate-700">PF-108</span> or{" "}
                <span className="font-mono-num font-semibold text-slate-700">PF-106</span>).
              </p>
              <form className="mt-4 flex gap-2" onSubmit={lookupOrder}>
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    className="pf-input font-mono-num pl-9 uppercase"
                    placeholder="PF-108"
                    value={trackInput}
                    onChange={(e) => setTrackInput(e.target.value)}
                  />
                </div>
                <button type="submit" className="pf-btn-primary">
                  Track Status
                </button>
              </form>
              {trackError && <p className="mt-2 text-sm text-rose-600">{trackError}</p>}
            </div>
            {trackedOrder && renderTrackerCard(trackedOrder, trackedQr, true)}
          </div>
        ) : (
          <>
            {/* Shop Promotion Hero Card (seen immediately on QR scan) */}
            <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="bg-gradient-to-r from-blue-900 via-blue-700 to-blue-600 px-5 py-6 text-white sm:px-7">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="max-w-xl">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      {isShopOpen ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-100 ring-1 ring-inset ring-emerald-300/40">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                          Open Now · {configQ.data?.printersOnline ?? 1} Printers Ready
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/90 px-2.5 py-0.5 text-xs font-semibold text-white">
                          <span className="h-1.5 w-1.5 rounded-full bg-white" />
                          Currently Closed
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-medium text-blue-50">
                        <Clock className="h-3 w-3" /> Queue: {configQ.data?.activeQueue ?? 0}
                      </span>
                    </div>
                    <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                      {configQ.data?.shopName || "Vinayaka PrintHub"}
                    </h2>
                    <p className="mt-1 text-sm text-blue-100">
                      {configQ.data?.tagline ||
                        "Fast, crisp Xerox, color printing, binding & lamination right from your phone."}
                    </p>
                  </div>

                  {configQ.data?.priceRules && (
                    <div className="rounded-xl bg-white/10 px-4 py-2.5 text-right backdrop-blur-sm">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-blue-100">
                        Starting from
                      </p>
                      <p className="font-mono-num text-2xl font-bold text-white">
                        {symbol}
                        {configQ.data.priceRules.bwSingleA4}
                        <span className="text-xs font-normal text-blue-100"> / page</span>
                      </p>
                      <p className="text-[11px] text-emerald-200">
                        {configQ.data.priceRules.bulkDiscountPct}% off {configQ.data.priceRules.bulkThreshold}+ pages
                      </p>
                    </div>
                  )}
                </div>

                {/* Shop Contact & Address Bar */}
                {(configQ.data?.phone || configQ.data?.address) && (
                  <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-white/15 pt-3 text-xs text-blue-50">
                    {configQ.data?.phone && (
                      <a
                        href={`tel:${configQ.data.phone}`}
                        className="inline-flex items-center gap-1.5 font-medium hover:text-white hover:underline"
                      >
                        <Phone className="h-3.5 w-3.5 text-blue-200" /> {configQ.data.phone}
                      </a>
                    )}
                    {configQ.data?.address && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-blue-200" /> {configQ.data.address}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Services Highlight Grid */}
              <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 bg-white sm:grid-cols-4 sm:divide-y-0">
                <div className="p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Printer className="h-3.5 w-3.5 text-blue-600" /> Xerox &amp; Prints
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    B&amp;W {symbol}
                    {configQ.data?.priceRules?.bwSingleA4 ?? 2} · Color {symbol}
                    {configQ.data?.priceRules?.colorSingleA4 ?? 10}/pg
                  </p>
                </div>
                <div className="p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <BookOpen className="h-3.5 w-3.5 text-blue-600" /> Binding
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Spiral from {symbol}
                    {configQ.data?.priceRules?.bindingSpiral ?? 35} &amp; Hardbound
                  </p>
                </div>
                <div className="p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Sparkles className="h-3.5 w-3.5 text-blue-600" /> Lamination
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    ID Cards, Certs &amp; 4×6 Photos
                  </p>
                </div>
                <div className="p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Truck className="h-3.5 w-3.5 text-blue-600" /> Pickup &amp; Delivery
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Instant token · Up to {configQ.data?.deliveryRadiusKm ?? 10} km
                  </p>
                </div>
              </div>
            </section>

            {/* Closed Alert Banner */}
            {!isShopOpen && (
              <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-5 py-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-white">
                    <span className="h-2 w-2 rounded-full bg-white" />
                    SHOP CLOSED
                  </span>
                  <p className="text-sm font-medium text-rose-900">
                    {configQ.data?.closedMessage ||
                      "Shop is currently closed. Please check back during working hours."}
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={placeOrder} className="grid gap-6 lg:grid-cols-3">
              {/* Left 2 columns */}
              <div className="space-y-6 lg:col-span-2">
                {/* 1. Upload */}
                <section className="pf-card p-5 sm:p-6">
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">1. Upload Documents</h2>
                      <p className="text-xs text-slate-500">PDF, JPG, PNG, DOCX or TXT up to 20 MB each</p>
                    </div>
                    <button type="button" className="pf-btn-secondary text-xs" onClick={addManualItem}>
                      + Add Walk-in / Manual Entry
                    </button>
                  </div>

                  <div
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleFilesSelected(e.dataTransfer.files);
                    }}
                    className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-8 text-center transition hover:border-blue-500 hover:bg-blue-50/40"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.doc,.docx"
                      className="hidden"
                      onChange={(e) => handleFilesSelected(e.target.files)}
                    />
                    <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-blue-100 text-blue-600">
                      <UploadCloud className="h-5 w-5" />
                    </div>
                    <p className="text-sm font-semibold text-slate-900">
                      {uploading
                        ? uploadProgress || "Uploading & detecting pages…"
                        : "Tap to select one or multiple files"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Hold Ctrl / tap multiple items to upload PDFs, photos &amp; docs together
                    </p>
                    {items.length > 0 && (
                      <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800">
                        <Plus className="h-3.5 w-3.5" /> Add more files ({items.length} added)
                      </span>
                    )}
                  </div>

                  {uploadError && <p className="mt-3 text-sm text-rose-600">{uploadError}</p>}

                  {/* Items List Header */}
                  {items.length > 0 && (
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-700">
                        {items.length} file{items.length > 1 ? "s" : ""} selected for printing
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="pf-btn-secondary px-3 py-1 text-xs"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add More Files
                        </button>
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setItems([])}
                            className="text-xs font-medium text-rose-600 hover:underline"
                          >
                            Clear all
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Items List */}
                  {items.length > 0 && (
                    <div className="mt-3 space-y-4">
                      {items.map((item, idx) => {
                        const quoted = quoteQ.data?.items[idx];
                        return (
                          <div key={item.id ?? idx} className="rounded-xl border border-slate-200 bg-white p-4">
                            <div className="mb-3 flex items-start justify-between gap-3">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                                  <FileText className="h-4 w-4" />
                                </div>
                                <div className="min-w-0">
                                  <input
                                    className="w-full bg-transparent text-sm font-semibold text-slate-900 focus:outline-none"
                                    value={item.fileName}
                                    onChange={(e) => updateItem(idx, { fileName: e.target.value })}
                                  />
                                  <p className="text-xs text-slate-500">
                                    {quoted ? `${quoted.effectivePages} effective pg × ${item.copies} = ${fmtMoney(quoted.lineTotal, symbol)}` : "Calculating…"}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeItem(idx)}
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                                title="Remove file"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>

                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                              <div>
                                <label className="pf-label">Total Pages</label>
                                <input
                                  type="number"
                                  min={1}
                                  className="pf-input font-mono-num"
                                  value={item.pageCount}
                                  onChange={(e) => updateItem(idx, { pageCount: Math.max(1, Number(e.target.value) || 1) })}
                                />
                              </div>
                              <div>
                                <label className="pf-label">Page Range</label>
                                <input
                                  className="pf-input"
                                  placeholder="All or 1-5"
                                  value={item.pageRange}
                                  onChange={(e) => updateItem(idx, { pageRange: e.target.value })}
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
                                <label className="pf-label">Paper Size</label>
                                <select
                                  className="pf-select"
                                  value={item.paperSize}
                                  onChange={(e) =>
                                    updateItem(idx, { paperSize: e.target.value as OrderItemInput["paperSize"] })
                                  }
                                >
                                  <option value="A4">A4 Standard</option>
                                  <option value="A3">A3 Large</option>
                                  <option value="LEGAL">Legal</option>
                                  <option value="PHOTO_4X6">Photo 4×6</option>
                                </select>
                              </div>
                              <div>
                                <label className="pf-label">Color Mode</label>
                                <select
                                  className="pf-select"
                                  value={item.colorMode}
                                  onChange={(e) =>
                                    updateItem(idx, { colorMode: e.target.value as "BW" | "COLOR" })
                                  }
                                >
                                  <option value="BW">Black & White</option>
                                  <option value="COLOR">Full Color</option>
                                </select>
                              </div>
                              <div>
                                <label className="pf-label">Sides</label>
                                <select
                                  className="pf-select"
                                  value={item.sides}
                                  onChange={(e) =>
                                    updateItem(idx, { sides: e.target.value as "SINGLE" | "DOUBLE" })
                                  }
                                >
                                  <option value="SINGLE">Single-Sided</option>
                                  <option value="DOUBLE">Double-Sided</option>
                                </select>
                              </div>
                              <div>
                                <label className="pf-label">Binding</label>
                                <select
                                  className="pf-select"
                                  value={item.binding}
                                  onChange={(e) =>
                                    updateItem(idx, { binding: e.target.value as OrderItemInput["binding"] })
                                  }
                                >
                                  <option value="NONE">None</option>
                                  <option value="STAPLED">Stapled</option>
                                  <option value="SPIRAL">Spiral Binding</option>
                                  <option value="HARDBOUND">Hardbound</option>
                                </select>
                              </div>
                              <div>
                                <label className="pf-label">Lamination</label>
                                <select
                                  className="pf-select"
                                  value={item.lamination}
                                  onChange={(e) =>
                                    updateItem(idx, { lamination: e.target.value as OrderItemInput["lamination"] })
                                  }
                                >
                                  <option value="NONE">None</option>
                                  <option value="SINGLE">Single Side</option>
                                  <option value="DOUBLE">Both Sides</option>
                                </select>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* 2. Customer Details */}
                <section className="pf-card p-5 sm:p-6">
                  <h2 className="mb-4 text-base font-bold text-slate-900">2. Your Details & Delivery</h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="pf-label">Full Name *</label>
                      <input
                        className="pf-input"
                        placeholder="e.g. Rohan Kulkarni"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="pf-label">
                        Phone Number{" "}
                        {fulfillment === "DELIVERY" ? (
                          <span className="text-rose-600">* (required for delivery)</span>
                        ) : (
                          <span className="text-slate-400">(optional for pickup)</span>
                        )}
                      </label>
                      <input
                        className="pf-input"
                        placeholder={fulfillment === "DELIVERY" ? "Required for delivery updates" : "Optional"}
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setFulfillment("PICKUP")}
                      className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition ${
                        fulfillment === "PICKUP"
                          ? "border-blue-600 bg-blue-50/60 ring-1 ring-blue-600"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <Layers className={`h-5 w-5 ${fulfillment === "PICKUP" ? "text-blue-600" : "text-slate-400"}`} />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">Counter Pickup</p>
                        <p className="text-xs text-slate-500">Free · Ready in minutes</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFulfillment("DELIVERY")}
                      className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition ${
                        fulfillment === "DELIVERY"
                          ? "border-blue-600 bg-blue-50/60 ring-1 ring-blue-600"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <Truck className={`h-5 w-5 ${fulfillment === "DELIVERY" ? "text-blue-600" : "text-slate-400"}`} />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">Home Delivery</p>
                        <p className="text-xs text-slate-500">
                          Up to {configQ.data?.deliveryRadiusKm ?? 10} km radius
                        </p>
                      </div>
                    </button>
                  </div>

                  {fulfillment === "DELIVERY" && (
                    <div className="mt-4 grid gap-4 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label className="pf-label">Delivery Address</label>
                        <input
                          className="pf-input"
                          placeholder="House/Flat, Street, Landmark"
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="pf-label">Distance (km)</label>
                        <input
                          type="number"
                          min={0.5}
                          step={0.5}
                          max={configQ.data?.deliveryRadiusKm ?? 10}
                          className="pf-input font-mono-num"
                          value={deliveryKm}
                          onChange={(e) => setDeliveryKm(Number(e.target.value) || 0)}
                        />
                      </div>
                    </div>
                  )}

                  <div className="mt-4">
                    <label className="pf-label">Special Instructions (optional)</label>
                    <textarea
                      rows={2}
                      className="pf-input"
                      placeholder="e.g. Blue front cover, call when ready, 2 pages per sheet…"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </div>
                </section>
              </div>

              {/* Sticky Order Summary */}
              <div>
                <div className="pf-card sticky top-20 p-5 sm:p-6">
                  <h2 className="text-base font-bold text-slate-900">Order Summary</h2>
                  <p className="mt-0.5 text-xs text-slate-500">Live calculated by shop pricing rules</p>

                  <label className="mt-4 flex cursor-pointer items-center justify-between rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2.5">
                    <span className="flex items-center gap-2 text-sm font-medium text-amber-900">
                      <Zap className="h-4 w-4 text-amber-600" /> Express Priority
                    </span>
                    <input
                      type="checkbox"
                      checked={isExpress}
                      onChange={(e) => setIsExpress(e.target.checked)}
                      className="h-4 w-4 rounded border-amber-400 text-blue-600"
                    />
                  </label>

                  <div className="mt-5 space-y-2.5 text-sm">
                    <div className="flex justify-between text-slate-600">
                      <span>Documents</span>
                      <span className="font-mono-num font-medium text-slate-900">{items.length}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Total Pages</span>
                      <span className="font-mono-num font-medium text-slate-900">
                        {quoteQ.data?.totalPages ?? 0}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal</span>
                      <span className="font-mono-num font-medium text-slate-900">
                        {fmtMoney(quoteQ.data?.subtotal ?? 0, symbol)}
                      </span>
                    </div>
                    {(quoteQ.data?.discount ?? 0) > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>Bulk Discount ({quoteQ.data?.bulkDiscountPct}%)</span>
                        <span className="font-mono-num font-medium">
                          −{fmtMoney(quoteQ.data?.discount ?? 0, symbol)}
                        </span>
                      </div>
                    )}
                    {(quoteQ.data?.expressFee ?? 0) > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>Express Fee</span>
                        <span className="font-mono-num font-medium text-slate-900">
                          {fmtMoney(quoteQ.data?.expressFee ?? 0, symbol)}
                        </span>
                      </div>
                    )}
                    {(quoteQ.data?.deliveryFee ?? 0) > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>Delivery Fee</span>
                        <span className="font-mono-num font-medium text-slate-900">
                          {fmtMoney(quoteQ.data?.deliveryFee ?? 0, symbol)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-slate-200 pt-3 text-lg font-bold text-slate-900">
                      <span>Total</span>
                      <span className="font-mono-num text-blue-700">
                        {fmtMoney(quoteQ.data?.totalAmount ?? 0, symbol)}
                      </span>
                    </div>
                  </div>

                  {submitError && (
                    <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                      {submitError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={!isShopOpen || submitting || uploading || items.length === 0}
                    className="pf-btn-primary mt-5 w-full py-2.5"
                  >
                    {!isShopOpen
                      ? "Shop is Currently Closed"
                      : submitting
                        ? "Placing Order…"
                        : "Place Print Order"}
                    {isShopOpen && <ArrowRight className="h-4 w-4" />}
                  </button>

                  <p className="mt-3 text-center text-xs text-slate-500">
                    UPI QR & token number generated immediately after placing order.
                  </p>
                </div>
              </div>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
