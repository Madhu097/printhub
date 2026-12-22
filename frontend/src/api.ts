import type { OrderStatus, PaymentStatus, PrinterStatus } from "./types";

/**
 * When deployed on Vercel separately from Render, set VITE_API_URL
 * (e.g. https://vinayaka-printhub-api.onrender.com).
 * Locally (dev proxy or single-origin deploy), leave it empty.
 */
export const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? "")
  .trim()
  .replace(/\/$/, "");

export function apiUrl(path: string): string {
  if (!path) return API_BASE;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

const TOKEN_KEY = "printflow_auth_token";

export function getAuthToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function apiFetch<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };
  const res = await fetch(apiUrl(path), {
    credentials: "include",
    ...init,
    headers,
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || `Request failed (${res.status})`);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export function fmtMoney(amount: number, symbol = "₹"): string {
  const val = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${val.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function timeAgo(iso: string): string {
  const diff = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; badge: string; dot: string; next?: OrderStatus; nextLabel?: string }
> = {
  PENDING: {
    label: "Pending",
    badge: "bg-amber-50 text-amber-700 ring-amber-600/20",
    dot: "bg-amber-500",
    next: "PRINTING",
    nextLabel: "Start Printing",
  },
  PRINTING: {
    label: "Printing",
    badge: "bg-blue-50 text-blue-700 ring-blue-600/20",
    dot: "bg-blue-500",
    next: "READY",
    nextLabel: "Mark Ready",
  },
  READY: {
    label: "Ready",
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    dot: "bg-emerald-500",
    next: "COMPLETED",
    nextLabel: "Complete",
  },
  COMPLETED: {
    label: "Completed",
    badge: "bg-slate-100 text-slate-700 ring-slate-500/20",
    dot: "bg-slate-400",
  },
  CANCELLED: {
    label: "Cancelled",
    badge: "bg-rose-50 text-rose-700 ring-rose-600/20",
    dot: "bg-rose-500",
  },
};

export const PAYMENT_STATUS_META: Record<PaymentStatus, { label: string; badge: string }> = {
  UNPAID: { label: "Unpaid", badge: "bg-slate-100 text-slate-600 ring-slate-500/20" },
  SUBMITTED: { label: "Verify UTR", badge: "bg-amber-50 text-amber-700 ring-amber-600/20" },
  VERIFIED: { label: "Paid", badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  REJECTED: { label: "Rejected", badge: "bg-rose-50 text-rose-700 ring-rose-600/20" },
};

export const PRINTER_STATUS_META: Record<PrinterStatus, { label: string; badge: string; dot: string }> = {
  ONLINE: { label: "Online", badge: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", dot: "bg-emerald-500" },
  PRINTING: { label: "Printing", badge: "bg-blue-50 text-blue-700 ring-blue-600/20", dot: "bg-blue-500" },
  LOW_PAPER: { label: "Low Paper", badge: "bg-amber-50 text-amber-700 ring-amber-600/20", dot: "bg-amber-500" },
  OFFLINE: { label: "Offline", badge: "bg-rose-50 text-rose-700 ring-rose-600/20", dot: "bg-rose-500" },
};

/**
 * Extracts how many individual sheets/pieces are inside one pack/ream/box
 * from the item's unit label (e.g. "Reams (500 sheets)" -> 500).
 */
export function getUnitMultiplier(unit: string): { multiplier: number; pieceLabel: string } {
  const m = unit.match(/\((\d+)\s*([a-zA-Z]+)\)/);
  if (m) {
    return { multiplier: Number(m[1]) || 1, pieceLabel: m[2].toLowerCase() };
  }
  if (/ream/i.test(unit)) return { multiplier: 500, pieceLabel: "sheets" };
  return { multiplier: 1, pieceLabel: unit.toLowerCase() };
}

export function getTrayCapacity(type: "MONO_LASER" | "COLOR_LASER" | "WIDE_FORMAT" | "PHOTO"): number {
  if (type === "MONO_LASER") return 550;
  if (type === "COLOR_LASER") return 500;
  if (type === "WIDE_FORMAT") return 150;
  return 100;
}

export function getTonerYieldPages(type: "MONO_LASER" | "COLOR_LASER" | "WIDE_FORMAT" | "PHOTO"): number {
  if (type === "MONO_LASER") return 5000;
  if (type === "COLOR_LASER") return 3500;
  if (type === "WIDE_FORMAT") return 800;
  return 1800;
}
