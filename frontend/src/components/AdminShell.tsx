import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Boxes,
  Calculator,
  ClipboardList,
  Database,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  Printer,
  QrCode,
  Shield,
  Tags,
  Wallet,
  X,
} from "lucide-react";
import { apiFetch, timeAgo } from "../api";
import { BrandLogo } from "./BrandLogo";
import type {
  AnalyticsSummary,
  HealthInfo,
  InventoryItem,
  NotificationItem,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Printer as PrinterType,
  PublicConfig,
  SessionUser,
} from "../types";
import { OrderDetailDrawer } from "./OrderDetailDrawer";
import { WalkInPos } from "./WalkInPos";
import {
  AuditAndUsersView,
  ExpensesView,
  InventoryView,
  OrdersQueueView,
  OverviewView,
  PricingRulesView,
  PrintersView,
  SettingsQrView,
} from "./DashboardViews";

interface Props {
  user: SessionUser;
  onLogout: () => void;
  onOpenPortal: () => void;
}

export function AdminShell({ user, onLogout, onOpenPortal }: Props) {
  const qc = useQueryClient();
  const isAdmin = user.role === "ADMIN";
  const [tab, setTab] = useState("overview");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [toast, setToast] = useState("");

  const healthQ = useQuery({
    queryKey: ["health"],
    queryFn: () => apiFetch<HealthInfo>("/api/health"),
    refetchInterval: 15000,
  });

  const configQ = useQuery({
    queryKey: ["public-config"],
    queryFn: () => apiFetch<PublicConfig>("/api/public/config"),
    refetchInterval: 10000,
  });

  const ordersQ = useQuery({
    queryKey: ["orders"],
    queryFn: () => apiFetch<Order[]>("/api/orders"),
    refetchInterval: 8000,
  });

  const analyticsQ = useQuery({
    queryKey: ["analytics"],
    queryFn: () => apiFetch<AnalyticsSummary>("/api/analytics/summary"),
    refetchInterval: 10000,
  });

  const printersQ = useQuery({
    queryKey: ["printers"],
    queryFn: () => apiFetch<PrinterType[]>("/api/printers"),
  });

  const inventoryQ = useQuery({
    queryKey: ["inventory"],
    queryFn: () => apiFetch<InventoryItem[]>("/api/inventory"),
    refetchInterval: 15000,
  });

  const notifsQ = useQuery({
    queryKey: ["notifications"],
    queryFn: () => apiFetch<NotificationItem[]>("/api/notifications"),
    refetchInterval: 12000,
  });

  const symbol = configQ.data?.currencySymbol || "₹";
  const orders = ordersQ.data ?? [];
  const selectedOrder = selectedOrderId ? orders.find((o) => o.id === selectedOrderId) ?? null : null;
  const unreadCount = (notifsQ.data ?? []).filter((n) => !n.readAt).length;

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  }

  async function refreshAll() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["orders"] }),
      qc.invalidateQueries({ queryKey: ["analytics"] }),
      qc.invalidateQueries({ queryKey: ["printers"] }),
      qc.invalidateQueries({ queryKey: ["inventory"] }),
      qc.invalidateQueries({ queryKey: ["paper-usage"] }),
      qc.invalidateQueries({ queryKey: ["notifications"] }),
      qc.invalidateQueries({ queryKey: ["public-config"] }),
    ]);
  }

  async function handleStatusChange(id: string, status: OrderStatus) {
    await apiFetch(`/api/orders/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
    await refreshAll();
    showToast(
      status === "COMPLETED"
        ? "Order completed — paper & printer stock updated!"
        : `Order moved to ${status}`
    );
  }

  async function handlePaymentChange(
    id: string,
    payload: { paymentStatus: PaymentStatus; paymentMethod?: PaymentMethod; paymentRef?: string }
  ) {
    await apiFetch(`/api/orders/${id}/payment`, { method: "PATCH", body: JSON.stringify(payload) });
    await refreshAll();
    showToast(`Payment updated: ${payload.paymentStatus}`);
  }

  async function toggleShopStatus() {
    const nextOpen = !(configQ.data?.isOpen ?? true);
    await apiFetch("/api/settings/shop-status", {
      method: "PATCH",
      body: JSON.stringify({ isOpen: nextOpen }),
    });
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["public-config"] }),
      qc.invalidateQueries({ queryKey: ["settings"] }),
    ]);
    showToast(nextOpen ? "Shop is now OPEN for orders" : "Shop is now CLOSED");
  }

  async function markAllRead() {
    await apiFetch("/api/notifications/read-all", { method: "POST" });
    qc.invalidateQueries({ queryKey: ["notifications"] });
  }

  const navItems = [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    {
      key: "queue",
      label: "Print Queue",
      icon: ClipboardList,
      badge: analyticsQ.data?.activeQueue || undefined,
    },
    { key: "pos", label: "Walk-in POS", icon: Calculator },
    { key: "printers", label: "Printers", icon: Printer },
    {
      key: "inventory",
      label: "Inventory",
      icon: Boxes,
      badge: analyticsQ.data?.lowStockCount || undefined,
      badgeColor: "bg-amber-100 text-amber-800",
    },
    { key: "expenses", label: "Expenses", icon: Wallet },
    { key: "pricing", label: "Pricing Rules", icon: Tags },
    ...(isAdmin
      ? [
          { key: "settings", label: "Settings & QR", icon: QrCode },
          { key: "audit", label: "Team & Audit", icon: Shield },
        ]
      : []),
  ];

  const SidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center gap-2.5 border-b border-slate-200 px-5 py-4">
        <BrandLogo size={36} className="shadow-sm" />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-slate-900">
            {configQ.data?.shopName || "Vinayaka PrintHub"}
          </p>
          <p className="text-[11px] font-medium text-slate-500">PrintFlow Console</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setTab(item.key);
                setMobileMenu(false);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition ${
                active
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className={`h-4 w-4 ${active ? "text-blue-600" : "text-slate-400"}`} />
                {item.label}
              </span>
              {item.badge !== undefined && (
                <span
                  className={`font-mono-num rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    item.badgeColor || "bg-blue-100 text-blue-700"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-3">
        <button
          type="button"
          onClick={onOpenPortal}
          className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
        >
          <ExternalLink className="h-3.5 w-3.5" /> Customer Portal
        </button>
        <div className="flex items-center justify-between px-2 py-1.5">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-900">{user.displayName}</p>
            <p className="text-[11px] text-slate-500">{user.role}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F6F7F9]">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-slate-200 lg:block no-print">
        {SidebarContent}
      </aside>

      {/* Mobile Sidebar */}
      {mobileMenu && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div className="w-64 border-r border-slate-200 bg-white shadow-xl">{SidebarContent}</div>
          <div className="flex-1 bg-slate-900/40" onClick={() => setMobileMenu(false)} />
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:px-6 no-print">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              onClick={() => setMobileMenu(true)}
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={toggleShopStatus}
              title="Click to toggle shop open or closed for customers"
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                configQ.data?.isOpen !== false
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                  : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  configQ.data?.isOpen !== false ? "bg-emerald-500" : "bg-rose-500"
                }`}
              />
              <span>{configQ.data?.isOpen !== false ? "Shop Open" : "Shop Closed"}</span>
              <span
                className={`ml-0.5 inline-flex h-4 w-7 items-center rounded-full p-0.5 transition ${
                  configQ.data?.isOpen !== false ? "bg-emerald-500 justify-end" : "bg-rose-400 justify-start"
                }`}
              >
                <span className="h-3 w-3 rounded-full bg-white shadow-sm" />
              </span>
            </button>
            <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 sm:inline-flex">
              <Database className="h-3.5 w-3.5 text-slate-500" />
              {healthQ.data?.storageMode === "POSTGRESQL" ? "PostgreSQL" : "Local Store"}
            </span>
          </div>

          <div className="relative flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNotifOpen((o) => !o)}
              className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 z-40 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <span className="text-xs font-bold text-slate-900">Notifications</span>
                  <div className="flex items-center gap-2">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="text-[11px] font-semibold text-blue-600 hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                    <button type="button" onClick={() => setNotifOpen(false)}>
                      <X className="h-4 w-4 text-slate-400" />
                    </button>
                  </div>
                </div>
                <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                  {(notifsQ.data ?? []).slice(0, 12).map((n) => (
                    <div key={n.id} className={`px-4 py-3 text-xs ${n.readAt ? "bg-white" : "bg-blue-50/40"}`}>
                      <div className="flex justify-between gap-2">
                        <p className="font-semibold text-slate-900">{n.title}</p>
                        <span className="shrink-0 text-slate-400">{timeAgo(n.createdAt)}</span>
                      </div>
                      <p className="mt-0.5 text-slate-600">{n.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {tab === "overview" && (
            <OverviewView
              symbol={symbol}
              analytics={analyticsQ.data}
              orders={orders}
              printers={printersQ.data ?? []}
              inventory={inventoryQ.data ?? []}
              onSelectOrder={(o) => setSelectedOrderId(o.id)}
              onNavigate={setTab}
            />
          )}
          {tab === "queue" && (
            <OrdersQueueView
              symbol={symbol}
              orders={orders}
              onSelectOrder={(o) => setSelectedOrderId(o.id)}
              onQuickStatus={handleStatusChange}
            />
          )}
          {tab === "pos" && (
            <WalkInPos
              symbol={symbol}
              onOrderCreated={async (o) => {
                await refreshAll();
                showToast(`Created walk-in order ${o.token}`);
              }}
            />
          )}
          {tab === "printers" && <PrintersView isAdmin={isAdmin} />}
          {tab === "inventory" && <InventoryView symbol={symbol} isAdmin={isAdmin} />}
          {tab === "expenses" && (
            <ExpensesView symbol={symbol} analytics={analyticsQ.data} isAdmin={isAdmin} />
          )}
          {tab === "pricing" && <PricingRulesView symbol={symbol} isAdmin={isAdmin} />}
          {tab === "settings" && isAdmin && <SettingsQrView health={healthQ.data} />}
          {tab === "audit" && isAdmin && <AuditAndUsersView />}
        </main>
      </div>

      {/* Order Detail Drawer */}
      {selectedOrder && (
        <OrderDetailDrawer
          order={selectedOrder}
          symbol={symbol}
          onClose={() => setSelectedOrderId(null)}
          onStatusChange={handleStatusChange}
          onPaymentChange={handlePaymentChange}
        />
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg no-print">
          {toast}
        </div>
      )}
    </div>
  );
}
