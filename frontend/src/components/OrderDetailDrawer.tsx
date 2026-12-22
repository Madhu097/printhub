import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Printer,
  QrCode,
  Truck,
  X,
  Zap,
} from "lucide-react";
import {
  apiFetch,
  apiUrl,
  fmtMoney,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  timeAgo,
} from "../api";
import type { Order, OrderItem, OrderStatus, PaymentMethod, PaymentStatus } from "../types";

export async function printUploadedFile(item: OrderItem) {
  if (!item.documentId) return;
  const url = apiUrl(`/api/uploads/${item.documentId}`);
  const isImage =
    item.mimeType?.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif|bmp)$/i.test(item.fileName);

  if (isImage) {
    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) {
      window.open(url, "_blank");
      return;
    }
    win.document.write(
      `<!doctype html><html><head><title>Print - ${item.fileName}</title>` +
        `<style>body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#fff}img{max-width:100%;max-height:100vh;object-fit:contain}@media print{body{margin:0}}</style>` +
        `</head><body><img src="${url}" onload="setTimeout(()=>{window.print();},250)" /></body></html>`
    );
    win.document.close();
    return;
  }

  // Fetch cross-origin file as a same-origin Blob URL so Chrome/Edge allow printing in an iframe
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.src = blobUrl;
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.open(url, "_blank");
      }
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        URL.revokeObjectURL(blobUrl);
      }, 60_000);
    };
    document.body.appendChild(iframe);
  } catch {
    window.open(url, "_blank");
  }
}

interface Props {
  order: Order;
  symbol: string;
  onClose: () => void;
  onStatusChange: (id: string, status: OrderStatus) => Promise<void>;
  onPaymentChange: (
    id: string,
    payload: { paymentStatus: PaymentStatus; paymentMethod?: PaymentMethod; paymentRef?: string }
  ) => Promise<void>;
}

export function OrderDetailDrawer({
  order,
  symbol,
  onClose,
  onStatusChange,
  onPaymentChange,
}: Props) {
  const [previewItemId, setPreviewItemId] = useState<string | null>(() => {
    const firstWithDoc = order.items.find((i) => i.documentId);
    return firstWithDoc ? firstWithDoc.id : null;
  });

  const qrQ = useQuery({
    queryKey: ["order-upi-qr", order.id],
    queryFn: () => apiFetch<{ image: string; upiLink: string }>(`/api/orders/${order.id}/upi-qr`),
    enabled: order.paymentStatus !== "VERIFIED" && order.totalAmount > 0,
    retry: false,
  });

  const meta = ORDER_STATUS_META[order.status];
  const payMeta = PAYMENT_STATUS_META[order.paymentStatus];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono-num text-xl font-bold text-blue-700">{order.token}</span>
              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${meta.badge}`}>
                {meta.label}
              </span>
              {order.isExpress && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                  <Zap className="h-3 w-3" /> Express
                </span>
              )}
            </div>
            <p className="mt-1 text-sm font-medium text-slate-900">{order.customerName}</p>
            <p className="text-xs text-slate-500">
              {order.customerPhone || "No phone"} · {order.source === "WALK_IN" ? "Walk-in POS" : "Customer Portal"} ·{" "}
              {timeAgo(order.createdAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Status Workflow */}
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Workflow Status</p>
            <div className="flex flex-wrap gap-2">
              {(["PENDING", "PRINTING", "READY", "COMPLETED", "CANCELLED"] as OrderStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onStatusChange(order.id, st)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    order.status === st
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {ORDER_STATUS_META[st].label}
                </button>
              ))}
            </div>
          </div>

          {/* Fulfillment & Notes */}
          {(order.fulfillment === "DELIVERY" || order.notes) && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              {order.fulfillment === "DELIVERY" && (
                <div className="mb-2 flex items-start gap-2">
                  <Truck className="mt-0.5 h-4 w-4 text-blue-600" />
                  <div>
                    <p className="font-semibold text-slate-900">Home Delivery ({order.deliveryKm} km)</p>
                    <p className="text-xs text-slate-600">{order.deliveryAddress || "Address pending"}</p>
                  </div>
                </div>
              )}
              {order.notes && (
                <p className="text-xs text-slate-700">
                  <strong>Note:</strong> {order.notes}
                </p>
              )}
            </div>
          )}

          {/* Print Items with File Preview & Print Controls */}
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Files & Print Items ({order.items.length})
            </p>
            <div className="space-y-3">
              {order.items.map((item) => {
                const fileUrl = item.documentId ? apiUrl(`/api/uploads/${item.documentId}`) : "";
                const isImage =
                  item.mimeType?.startsWith("image/") ||
                  /\.(png|jpe?g|webp|gif|bmp)$/i.test(item.fileName);
                const isPreviewOpen = previewItemId === item.id && Boolean(item.documentId);

                return (
                  <div key={item.id} className="rounded-xl border border-slate-200 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <FileText className="h-4 w-4 shrink-0 text-blue-600" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">{item.fileName}</p>
                          <p className="text-xs text-slate-500">
                            {item.effectivePages} pg (range: {item.pageRange}) × {item.copies} copies
                          </p>
                        </div>
                      </div>
                      <span className="font-mono-num text-sm font-bold text-slate-900">
                        {fmtMoney(item.lineTotal, symbol)}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-600">
                      <span className="rounded bg-slate-100 px-2 py-0.5">{item.colorMode === "COLOR" ? "Color" : "B&W"}</span>
                      <span className="rounded bg-slate-100 px-2 py-0.5">{item.sides}</span>
                      <span className="rounded bg-slate-100 px-2 py-0.5">{item.paperSize}</span>
                      {item.binding !== "NONE" && (
                        <span className="rounded bg-blue-50 px-2 py-0.5 text-blue-700">{item.binding}</span>
                      )}
                      {item.lamination !== "NONE" && (
                        <span className="rounded bg-emerald-50 px-2 py-0.5 text-emerald-700">
                          Lam: {item.lamination}
                        </span>
                      )}
                    </div>

                    {/* File Actions */}
                    {item.documentId ? (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          onClick={() => printUploadedFile(item)}
                          className="pf-btn-primary px-3 py-1.5 text-xs"
                        >
                          <Printer className="h-3.5 w-3.5" /> Print File
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewItemId(isPreviewOpen ? null : item.id)}
                          className="pf-btn-secondary px-3 py-1.5 text-xs"
                        >
                          {isPreviewOpen ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          {isPreviewOpen ? "Hide Preview" : "Preview"}
                        </button>
                        <a
                          href={fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="pf-btn-secondary px-3 py-1.5 text-xs"
                        >
                          <ExternalLink className="h-3.5 w-3.5" /> Open
                        </a>
                        <a
                          href={`${fileUrl}?download=1`}
                          download={item.fileName}
                          className="pf-btn-secondary px-3 py-1.5 text-xs"
                        >
                          <Download className="h-3.5 w-3.5" /> Download
                        </a>
                      </div>
                    ) : (
                      <p className="mt-2.5 border-t border-slate-100 pt-2 text-[11px] text-slate-400">
                        Manual / sample entry — no uploaded file attached.
                      </p>
                    )}

                    {/* Inline File Preview */}
                    {isPreviewOpen && (
                      <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                        {isImage ? (
                          <img
                            src={fileUrl}
                            alt={item.fileName}
                            className="mx-auto max-h-72 w-full object-contain bg-white"
                          />
                        ) : (
                          <iframe
                            src={fileUrl}
                            title={item.fileName}
                            className="h-72 w-full bg-white"
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pricing Breakdown */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm">
            <div className="space-y-1.5">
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
                  <span>Express surcharge</span>
                  <span className="font-mono-num">{fmtMoney(order.expressFee, symbol)}</span>
                </div>
              )}
              {order.deliveryFee > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Delivery fee</span>
                  <span className="font-mono-num">{fmtMoney(order.deliveryFee, symbol)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                <span>Total</span>
                <span className="font-mono-num text-blue-700">{fmtMoney(order.totalAmount, symbol)}</span>
              </div>
            </div>
          </div>

          {/* Payment Verification */}
          <div className="rounded-xl border border-slate-200 p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Payment</p>
              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${payMeta.badge}`}>
                {payMeta.label} · {order.paymentMethod}
              </span>
            </div>
            {order.paymentRef && (
              <p className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                Reference / UTR: <strong className="font-mono-num">{order.paymentRef}</strong>
              </p>
            )}
            {order.paymentStatus !== "VERIFIED" && (
              <>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="pf-btn-primary text-xs"
                    onClick={() =>
                      onPaymentChange(order.id, {
                        paymentStatus: "VERIFIED",
                        paymentMethod: "UPI",
                      })
                    }
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verify UPI Paid
                  </button>
                  <button
                    type="button"
                    className="pf-btn-secondary text-xs"
                    onClick={() =>
                      onPaymentChange(order.id, {
                        paymentStatus: "VERIFIED",
                        paymentMethod: "CASH",
                        paymentRef: "CASH-COUNTER",
                      })
                    }
                  >
                    Mark Cash Paid
                  </button>
                  <button
                    type="button"
                    className="pf-btn-danger"
                    onClick={() => onPaymentChange(order.id, { paymentStatus: "REJECTED" })}
                  >
                    Reject
                  </button>
                </div>
                {qrQ.data?.image && (
                  <div className="mt-4 flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <img src={qrQ.data.image} alt="Order UPI QR" className="h-20 w-20 rounded bg-white p-1" />
                    <div className="text-xs text-slate-600">
                      <p className="flex items-center gap-1 font-semibold text-slate-900">
                        <QrCode className="h-3.5 w-3.5 text-blue-600" /> Counter UPI QR
                      </p>
                      <p className="mt-0.5">Show this QR to the customer for instant payment.</p>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button type="button" className="pf-btn-secondary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print Receipt
          </button>
          {meta.next && (
            <button
              type="button"
              className="pf-btn-primary"
              onClick={() => onStatusChange(order.id, meta.next!)}
            >
              {meta.nextLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
