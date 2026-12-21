export type StaffRole = "ADMIN" | "MANAGER" | "HELPER";
export type OfflinePaymentMode = "CASH" | "UPI" | "CARD" | "SPLIT";
export type StockReason =
  | "ONLINE_SALE"
  | "OFFLINE_SALE"
  | "MANUAL_ADJUST"
  | "CANCEL_RETURN";

export interface ManagerPermissions {
  canViewAnalytics: boolean;
  canViewTotalSales: boolean;
  canViewPrices: boolean;
  canViewReports: boolean;
  canManageProducts: boolean;
  canManageStock: boolean;
  canManageOrders: boolean;
  canViewBills: boolean;
  canViewCustomers: boolean;
  canManageMarketing: boolean;
  canApplyDiscounts: boolean;
}

export const DEFAULT_MANAGER_PERMISSIONS: ManagerPermissions = {
  canViewAnalytics: false,
  canViewTotalSales: false,
  canViewPrices: false,
  canViewReports: false,
  canManageProducts: true,
  canManageStock: true,
  canManageOrders: true,
  canViewBills: true,
  canViewCustomers: true,
  canManageMarketing: false,
  canApplyDiscounts: false,
};

export interface AuthStaffUser {
  id: string;
  name: string;
  username: string;
  phone: string;
  role: StaffRole;
}

export interface StaffAccountRecord extends AuthStaffUser {
  isActive: boolean;
  createdAt?: string;
}

export interface ProductVariant {
  id: string;
  productId: string;
  mlSize: string;
  price: number | null;
  mrp?: number | null;
  stock: number;
  sku: string;
  lowStockThreshold: number;
  isActive?: boolean;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: string;
  scentFamily?: string;
  concentration?: string;
  description?: string;
  images: string[];
  stockMode?: "ML_POOL" | "BOTTLES" | "ITEMS";
  stockMl: number;
  lowStockMlThreshold: number;
  isActive: boolean;
  isFeatured?: boolean;
  variants: ProductVariant[];
}

export interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  notes?: string | null;
  visitsCount: number;
  totalSpend: number | null;
}

export interface BillCartItem {
  productId: string;
  variantId: string;
  productName: string;
  mlSize: string;
  sku: string;
  unitPrice: number | null;
  qty: number;
  maxStock: number;
  discountPercent?: number;
  discountFlat?: number;
  discountAmount?: number;
}

export interface OfflineBillRecord {
  id: string;
  billNo: string;
  idempotencyKey: string;
  customerName: string;
  customerPhone: string;
  items: BillCartItem[];
  subtotal: number | null;
  discount: number | null;
  overallDiscount?: number | null;
  overallDiscountPercent?: number | null;
  overallDiscountFlat?: number | null;
  total: number | null;
  paymentMode: OfflinePaymentMode;
  cashAmount?: number | null;
  upiAmount?: number | null;
  note?: string | null;
  syncError?: string;
  createdBy: string;
  createdById: string;
  status: "ACTIVE" | "CANCELLED";
  syncStatus: "SYNCED" | "PENDING";
  createdAt: string;
}

export interface OnlineOrderRecord {
  id: string;
  orderNo: string;
  customerName: string;
  customerPhone: string;
  itemsSummary: string;
  total: number | null;
  orderStatus:
    | "PLACED"
    | "CONFIRMED"
    | "PACKED"
    | "SHIPPED"
    | "DELIVERED"
    | "CANCELLED";
  paymentStatus: string;
  addressText: string;
  createdAt: string;
}

export interface StockLedgerRecord {
  id: string;
  variantId: string;
  productName: string;
  mlSize: string;
  sku: string;
  change: number;
  balanceAfter: number;
  reason: StockReason;
  refId: string;
  userName: string;
  stockMode?: "ML_POOL" | "BOTTLES" | "ITEMS";
  note?: string | null;
  timestamp: string;
}

export interface ShopSettings {
  shopName: string;
  address: string;
  phone: string;
  gstin: string;
  invoiceFooter: string;
  helperCanDiscount: boolean;
  managerPermissions: ManagerPermissions;
}
