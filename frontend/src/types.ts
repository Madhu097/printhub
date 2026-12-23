export type Role = "ADMIN" | "STAFF";
export type OrderStatus = "PENDING" | "PRINTING" | "READY" | "COMPLETED" | "CANCELLED";
export type PaymentStatus = "UNPAID" | "SUBMITTED" | "VERIFIED" | "REJECTED";
export type PaymentMethod = "UPI" | "CASH" | "CARD";
export type FulfillmentType = "PICKUP" | "DELIVERY";
export type PrinterStatus = "ONLINE" | "PRINTING" | "LOW_PAPER" | "OFFLINE";

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  role: Role;
}

export interface PriceRule {
  id: number;
  bwSingleA4: number;
  bwDoubleA4: number;
  colorSingleA4: number;
  colorDoubleA4: number;
  a3Multiplier: number;
  legalMultiplier: number;
  photo4x6: number;
  bindingStapled: number;
  bindingSpiral: number;
  bindingHardbound: number;
  laminationSingle: number;
  laminationDouble: number;
  bulkThreshold: number;
  bulkDiscountPct: number;
  expressFee: number;
  deliveryBaseFee: number;
  deliveryPerKm: number;
  updatedAt?: string;
}

export interface PublicConfig {
  shopName: string;
  tagline: string;
  phone: string;
  address: string;
  merchantName: string;
  merchantUpiId: string;
  deliveryRadiusKm: number;
  currencySymbol: string;
  isOpen: boolean;
  closedMessage: string;
  shopImageUrl?: string;
  showWelcomePopup?: boolean;
  priceRules: PriceRule;
  printersOnline: number;
  activeQueue: number;
}

export interface ShopSetting {
  id: number;
  shopName: string;
  tagline: string;
  phone: string;
  address: string;
  localUrl: string;
  publicUrl: string;
  storagePath: string;
  merchantName: string;
  merchantUpiId: string;
  deliveryRadiusKm: number;
  voiceNotifications: boolean;
  currencySymbol: string;
  isOpen: boolean;
  closedMessage: string;
  shopImageUrl?: string;
  showWelcomePopup?: boolean;
  updatedAt: string;
}

export interface OrderItemInput {
  id?: string;
  fileName: string;
  documentId?: string;
  previewUrl?: string;
  mimeType?: string;
  pageCount: number;
  pageRange: string;
  copies: number;
  colorMode: "BW" | "COLOR";
  sides: "SINGLE" | "DOUBLE";
  paperSize: "A4" | "A3" | "LEGAL" | "PHOTO_4X6";
  binding: "NONE" | "STAPLED" | "SPIRAL" | "HARDBOUND";
  lamination: "NONE" | "SINGLE" | "DOUBLE";
}

export interface OrderItem extends OrderItemInput {
  id: string;
  effectivePages: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Order {
  id: string;
  token: string;
  source: "CUSTOMER" | "WALK_IN";
  customerName: string;
  customerPhone: string;
  status: OrderStatus;
  fulfillment: FulfillmentType;
  deliveryAddress: string;
  deliveryKm: number;
  deliveryFee: number;
  isExpress: boolean;
  expressFee: number;
  discount: number;
  subtotal: number;
  totalAmount: number;
  notes: string;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  paymentRef: string;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface OrderQuote {
  items: OrderItem[];
  totalPages: number;
  subtotal: number;
  discount: number;
  bulkApplied: boolean;
  bulkThreshold?: number;
  bulkDiscountPct?: number;
  expressFee: number;
  deliveryKm: number;
  deliveryFee: number;
  totalAmount: number;
}

export interface Printer {
  id: string;
  name: string;
  model: string;
  type: "MONO_LASER" | "COLOR_LASER" | "WIDE_FORMAT" | "PHOTO";
  status: PrinterStatus;
  tonerPct: number;
  paperPct: number;
  pagesToday: number;
  updatedAt: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  sheetsRemaining?: number;
  minLevel: number;
  unitCost: number;
  updatedAt: string;
}

export interface PaperUsageRecord {
  id: string;
  token: string;
  customerName: string;
  itemName: string;
  sheetsUsed: number;
  sheetsLeftAfter: number;
  createdAt: string;
}

export interface Expense {
  id: string;
  title: string;
  category: string;
  amount: number;
  note: string;
  date: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  userId: string | null;
  actorName: string;
  action: string;
  resource: string;
  detail?: Record<string, unknown>;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  type: "ORDER" | "SYSTEM" | "PAYMENT";
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface AnalyticsSummary {
  todayOrders: number;
  todayRevenue: number;
  totalOrders: number;
  totalRevenue: number;
  verifiedRevenue: number;
  totalExpenses: number;
  netProfit: number;
  totalPagesPrinted: number;
  activeQueue: number;
  pendingPayments: number;
  statusCounts: Record<OrderStatus, number>;
  dailyTrend: Array<{ date: string; label: string; revenue: number; orders: number }>;
  lowStockCount: number;
  lowStockItems: InventoryItem[];
  printersOnline: number;
  printersTotal: number;
  paymentBreakdown: { UPI: number; CASH: number; CARD: number };
}

export interface UserItem {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
}

export interface HealthInfo {
  status: string;
  storageMode: "POSTGRESQL" | "LOCAL_STORE";
  database: string;
  ordersCount: number;
  activeQueue: number;
  uptimeSeconds: number;
}
