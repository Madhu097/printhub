export type Role = "ADMIN" | "STAFF";
export type OrderStatus = "PENDING" | "PRINTING" | "READY" | "COMPLETED" | "CANCELLED";
export type PaymentStatus = "UNPAID" | "SUBMITTED" | "VERIFIED" | "REJECTED";
export type PaymentMethod = "UPI" | "CASH" | "CARD";
export type FulfillmentType = "PICKUP" | "DELIVERY";
export type PrinterStatus = "ONLINE" | "PRINTING" | "LOW_PAPER" | "OFFLINE";
export type NotificationType = "ORDER" | "SYSTEM" | "PAYMENT";

export type ColorMode = "BW" | "COLOR";
export type PrintSides = "SINGLE" | "DOUBLE";
export type PaperSize = "A4" | "A3" | "LEGAL" | "PHOTO_4X6";
export type BindingType = "NONE" | "STAPLED" | "SPIRAL" | "HARDBOUND";
export type LaminationType = "NONE" | "SINGLE" | "DOUBLE";

export interface UserRecord {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ShopSettingRecord {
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

export interface PriceRuleRecord {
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
  updatedAt: string;
}

export interface OrderItemInput {
  fileName: string;
  documentId?: string;
  pageCount: number;
  pageRange?: string;
  copies: number;
  colorMode: ColorMode;
  sides: PrintSides;
  paperSize: PaperSize;
  binding: BindingType;
  lamination: LaminationType;
}

export interface OrderItemRecord extends OrderItemInput {
  id: string;
  pageRange: string;
  effectivePages: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OrderRecord {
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
  items: OrderItemRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface DocumentRecord {
  id: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  createdAt: string;
}

export interface PrinterRecord {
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

export interface InventoryItemRecord {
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

export interface ExpenseRecord {
  id: string;
  title: string;
  category: string;
  amount: number;
  note: string;
  date: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  userId: string | null;
  actorName: string;
  action: string;
  resource: string;
  detail?: Record<string, unknown>;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string | null;
  type: NotificationType;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface DatabaseState {
  nextTokenNum: number;
  users: UserRecord[];
  settings: ShopSettingRecord;
  priceRules: PriceRuleRecord;
  orders: OrderRecord[];
  documents: DocumentRecord[];
  printers: PrinterRecord[];
  inventory: InventoryItemRecord[];
  expenses: ExpenseRecord[];
  auditLogs: AuditLogRecord[];
  notifications: NotificationRecord[];
  paperUsageLog?: PaperUsageRecord[];
}
