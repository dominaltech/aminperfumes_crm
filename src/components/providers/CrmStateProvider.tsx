"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  clearCrmTokens,
  CrmApiError,
  crmFetch,
  getCrmTokens,
  saveCrmTokens,
} from "@/lib/api";
import {
  computeBillDiscountSummary,
  computeItemDiscountAmount,
  parseMlAmount,
  toTitleCaseName,
} from "@/lib/format";
import { compressImageToWebP } from "@/lib/image-compress";
import { syncCrmMediaCache } from "@/lib/media-cache";
import {
  AuthStaffUser,
  BillCartItem,
  CustomerRecord,
  DEFAULT_MANAGER_PERMISSIONS,
  ManagerPermissions,
  OfflineBillRecord,
  OfflinePaymentMode,
  OnlineOrderRecord,
  Product,
  ProductVariant,
  ShopSettings,
  StaffAccountRecord,
  StaffRole,
  StockLedgerRecord,
  StockReason,
} from "@/lib/types";

const OFFLINE_QUEUE_KEY = "amin_crm_pwa_offline_bills";
const OFFLINE_SNAPSHOT_KEY = "amin_crm_offline_snapshot_v1";
const CRM_IDB_NAME = "amin_crm_local_store_v1";
const CRM_IDB_STORE = "snapshots";

interface SyncStamps {
  settings: string;
  products: string;
  bills: string;
  orders: string;
  customers: string;
  ledger: string;
  staff: string;
}

const DEFAULT_SETTINGS: ShopSettings = {
  shopName: "AMIN Perfumes",
  address:
    "Shop No.5, Rahat Central Park, Siddheshwar Peth, Kidwai Chowk, Solapur-413001.",
  phone: "7020754990",
  gstin: "",
  invoiceFooter:
    "Thank you for choosing AMIN Perfumes. The Scent of Trust.",
  helperCanDiscount: false,
  managerPermissions: DEFAULT_MANAGER_PERMISSIONS,
};

interface AnalyticsSnapshot {
  onlineOrdersCount: number;
  offlineBillsCount: number;
  onlineTotal: number | null;
  offlineTotal: number | null;
  combinedTotal: number | null;
  range?: string;
  fromDate?: string;
  toDate?: string;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface CrmStateContextValue {
  ready: boolean;
  loading: boolean;
  staffUser: AuthStaffUser | null;
  permissions: ManagerPermissions;
  isAdmin: boolean;
  showPrices: boolean;
  showAnalytics: boolean;
  showTotalSales: boolean;

  settings: ShopSettings;
  products: Product[];
  customers: CustomerRecord[];
  bills: OfflineBillRecord[];
  onlineOrders: OnlineOrderRecord[];
  stockLedger: StockLedgerRecord[];
  analytics: AnalyticsSnapshot | null;
  staffAccounts: StaffAccountRecord[];

  // PWA state
  canPromptNativeInstall: boolean;
  isStandalone: boolean;
  installModalOpen: boolean;
  setInstallModalOpen: (v: boolean) => void;
  triggerNativeInstall: () => Promise<void>;

  offlineQueueMode: boolean;
  setOfflineQueueMode: (v: boolean) => void;
  paperWidth: "58mm" | "80mm";
  setPaperWidth: (w: "58mm" | "80mm") => void;
  pendingOfflineCount: number;

  // Cart & Billing draft
  customerPhone: string;
  customerName: string;
  matchedCustomer: CustomerRecord | null;
  updateCustomerPhone: (phone: string) => void;
  setCustomerName: (name: string) => void;
  selectCustomerForBill: (customer: CustomerRecord) => void;
  billNote: string;
  setBillNote: (note: string) => void;
  cart: BillCartItem[];
  cartSubtotal: number;
  itemDiscountTotal: number;
  overallDiscount: number;
  overallDiscountPercent: number;
  overallDiscountFlat: number;
  cartTotal: number;
  discount: number;
  setDiscount: (d: number) => void;
  setOverallDiscount: (percent: number, flat: number) => void;
  updateCartItemDiscount: (
    variantId: string,
    discountPercent: number,
    discountFlat: number
  ) => void;
  paymentMode: OfflinePaymentMode;
  setPaymentMode: (m: OfflinePaymentMode) => void;
  splitCash: number;
  splitUpi: number;
  setSplitCash: (v: number) => void;
  setSplitUpi: (v: number) => void;
  addItemToBill: (product: Product, variant: ProductVariant) => void;
  updateCartQty: (variantId: string, qty: number) => void;
  clearBillDraft: () => void;

  loginStaff: (
    identifier: string,
    password: string,
    expectedRole: "ADMIN" | "MANAGER"
  ) => Promise<{ ok: boolean; error?: string }>;
  logoutStaff: () => void;
  refreshAll: (force?: boolean) => Promise<void>;
  fetchAnalyticsRange: (
    range: "today" | "7d" | "month" | "all" | "custom",
    from?: string,
    to?: string
  ) => Promise<void>;
  saveAndCreateBill: () => Promise<OfflineBillRecord>;
  syncOfflineBills: () => Promise<void>;
  discardQueuedBill: (billId: string) => void;
  updateBill: (
    billId: string,
    payload: {
      customerName: string;
      customerPhone: string;
      discount: number;
      overallDiscount: number;
      overallDiscountPercent: number;
      overallDiscountFlat: number;
      paymentMode: OfflinePaymentMode;
      cashAmount?: number;
      upiAmount?: number;
      note?: string;
      items: Array<{
        variantId: string;
        qty: number;
        discountPercent?: number;
        discountFlat?: number;
        discountAmount?: number;
      }>;
    }
  ) => Promise<OfflineBillRecord>;
  deleteBill: (billId: string) => Promise<void>;
  cancelBill: (billId: string) => Promise<void>;
  adjustProductMlStock: (
    productId: string,
    amountMl: number,
    mode?: "SET" | "DELTA",
    note?: string
  ) => Promise<void>;
  adjustBottleStock: (
    variantId: string,
    amount: number,
    mode?: "SET" | "DELTA",
    note?: string
  ) => Promise<void>;
  adjustStock: (
    variantId: string,
    delta: number,
    reason?: "MANUAL_ADJUST" | "CANCEL_RETURN",
    note?: string
  ) => Promise<void>;
  updateOrderStatus: (orderId: string, status: string) => Promise<void>;

  createCustomer: (payload: {
    name: string;
    phone: string;
    email?: string;
    notes?: string;
  }) => Promise<CustomerRecord>;
  updateCustomer: (
    id: string,
    payload: {
      name?: string;
      phone?: string;
      email?: string | null;
      notes?: string | null;
    }
  ) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;

  createProduct: (payload: {
    name: string;
    brand: string;
    category: string;
    stockMode?: "ML_POOL" | "BOTTLES" | "ITEMS";
    stockMl?: number;
    scentFamily?: string;
    concentration?: string;
    description?: string;
    images?: string[];
    variants: Array<{
      mlSize: string;
      price: number;
      stock?: number;
      sku: string;
      lowStockThreshold?: number;
    }>;
  }) => Promise<void>;
  updateProduct: (
    id: string,
    payload: {
      name?: string;
      brand?: string;
      category?: string;
      stockMode?: "ML_POOL" | "BOTTLES" | "ITEMS";
      stockMl?: number;
      images?: string[];
      isActive?: boolean;
      variants?: Array<{
        id?: string;
        mlSize: string;
        price?: number | null;
        stock?: number;
        sku: string;
        lowStockThreshold?: number;
      }>;
    }
  ) => Promise<void>;
  uploadProductImage: (file: File) => Promise<string>;
  createProductsBulk: (
    items: Array<{
      name: string;
      brand: string;
      category: string;
      stockMode?: "ML_POOL" | "BOTTLES" | "ITEMS";
      stockMl?: number;
      images?: string[];
      variants: Array<{
        mlSize: string;
        price: number;
        stock?: number;
        sku: string;
        lowStockThreshold?: number;
      }>;
    }>
  ) => Promise<{
    createdCount: number;
    errors: Array<{ index: number; name: string; error: string }>;
  }>;
  deleteProduct: (id: string) => Promise<void>;
  updateSettings: (next: Partial<ShopSettings>) => Promise<void>;
  fetchStaffAccounts: () => Promise<void>;
  createStaffAccount: (payload: {
    name: string;
    username: string;
    phone: string;
    password: string;
    role?: "MANAGER" | "HELPER" | "ADMIN";
  }) => Promise<StaffAccountRecord>;
  updateStaffAccount: (
    id: string,
    payload: {
      name?: string;
      username?: string;
      phone?: string;
      password?: string;
      isActive?: boolean;
    }
  ) => Promise<StaffAccountRecord>;

  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const CrmStateContext = createContext<CrmStateContextValue | null>(null);

function makeUuid(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `crm-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function CrmStateProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [staffUser, setStaffUser] = useState<AuthStaffUser | null>(null);
  const [permissions, setPermissions] = useState<ManagerPermissions>(
    DEFAULT_MANAGER_PERMISSIONS
  );
  const [settings, setSettings] = useState<ShopSettings>(DEFAULT_SETTINGS);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [bills, setBills] = useState<OfflineBillRecord[]>([]);
  const [onlineOrders, setOnlineOrders] = useState<OnlineOrderRecord[]>([]);
  const [stockLedger, setStockLedger] = useState<StockLedgerRecord[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSnapshot | null>(null);
  const [staffAccounts, setStaffAccounts] = useState<StaffAccountRecord[]>([]);

  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);

  const syncingRef = useRef(false);
  const [offlineQueueMode, setOfflineQueueMode] = useState(false);
  const [paperWidth, setPaperWidth] = useState<"58mm" | "80mm">("80mm");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [customerPhone, setCustomerPhone] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [billNote, setBillNote] = useState("");
  const [matchedCustomer, setMatchedCustomer] = useState<CustomerRecord | null>(
    null
  );
  const [cart, setCart] = useState<BillCartItem[]>([]);
  const [overallDiscountPercent, setOverallDiscountPercentState] = useState(0);
  const [overallDiscountFlat, setOverallDiscountFlatState] = useState(0);
  const [paymentMode, setPaymentModeState] =
    useState<OfflinePaymentMode>("UPI");
  const [splitCash, setSplitCashState] = useState(0);
  const [splitUpi, setSplitUpiState] = useState(0);

  const isAdmin = staffUser?.role === "ADMIN";
  const showPrices = isAdmin || permissions.canViewPrices;
  const showAnalytics = isAdmin || permissions.canViewAnalytics;
  const showTotalSales =
    isAdmin || (permissions.canViewTotalSales && permissions.canViewPrices);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Register PWA Service Worker + listen for install prompt
  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsStandalone(true);
      setInstallPrompt(null);
      showToast("AMIN CRM installed as app!");
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [showToast]);

  const triggerNativeInstall = async () => {
    if (!installPrompt) {
      setInstallModalOpen(true);
      return;
    }
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === "accepted") {
      setInstallPrompt(null);
    }
  };

  const readQueuedBills = (): OfflineBillRecord[] => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      return raw ? (JSON.parse(raw) as OfflineBillRecord[]) : [];
    } catch {
      return [];
    }
  };

  const writeQueuedBills = (list: OfflineBillRecord[]) => {
    if (typeof window === "undefined") return;
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(list));
  };

  interface OfflineSnapshot {
    v?: string;
    stamps?: SyncStamps;
    staffUser: AuthStaffUser;
    permissions: ManagerPermissions;
    settings: ShopSettings;
    products: Product[];
    customers: CustomerRecord[];
    bills: OfflineBillRecord[];
    onlineOrders: OnlineOrderRecord[];
    stockLedger: StockLedgerRecord[];
    analytics?: AnalyticsSnapshot | null;
    staffAccounts?: StaffAccountRecord[];
  }

  const readSnapshotFromIdb = async (): Promise<OfflineSnapshot | null> => {
    if (typeof window === "undefined" || typeof indexedDB === "undefined") {
      return null;
    }
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(CRM_IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(CRM_IDB_STORE)) {
            db.createObjectStore(CRM_IDB_STORE, { keyPath: "key" });
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          try {
            const tx = db.transaction(CRM_IDB_STORE, "readonly");
            const getReq = tx.objectStore(CRM_IDB_STORE).get("main");
            getReq.onsuccess = () => {
              resolve((getReq.result?.data as OfflineSnapshot) ?? null);
            };
            getReq.onerror = () => resolve(null);
          } catch {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  };

  const writeSnapshotToIdb = async (snap: OfflineSnapshot) => {
    if (typeof window === "undefined" || typeof indexedDB === "undefined") return;
    try {
      const req = indexedDB.open(CRM_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(CRM_IDB_STORE)) {
          db.createObjectStore(CRM_IDB_STORE, { keyPath: "key" });
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction(CRM_IDB_STORE, "readwrite");
          tx.objectStore(CRM_IDB_STORE).put({ key: "main", data: snap });
        } catch {
          // ignore idb write errors
        }
      };
    } catch {
      // ignore idb errors
    }
  };

  const clearSnapshotInIdb = async () => {
    if (typeof window === "undefined" || typeof indexedDB === "undefined") return;
    try {
      const req = indexedDB.open(CRM_IDB_NAME, 1);
      req.onsuccess = () => {
        try {
          const db = req.result;
          if (db.objectStoreNames.contains(CRM_IDB_STORE)) {
            const tx = db.transaction(CRM_IDB_STORE, "readwrite");
            tx.objectStore(CRM_IDB_STORE).delete("main");
          }
        } catch {
          // ignore
        }
      };
    } catch {
      // ignore
    }
  };

  const readOfflineSnapshot = (): OfflineSnapshot | null => {
    if (typeof window === "undefined") return null;
    try {
      const raw = localStorage.getItem(OFFLINE_SNAPSHOT_KEY);
      return raw ? (JSON.parse(raw) as OfflineSnapshot) : null;
    } catch {
      return null;
    }
  };

  const writeOfflineSnapshot = (snap: OfflineSnapshot) => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(OFFLINE_SNAPSHOT_KEY, JSON.stringify(snap));
    } catch {
      // ignore storage quota errors
    }
    void writeSnapshotToIdb(snap);
  };

  const clearOfflineSnapshot = () => {
    if (typeof window === "undefined") return;
    localStorage.removeItem(OFFLINE_SNAPSHOT_KEY);
    void clearSnapshotInIdb();
  };

  const syncCheckInFlightRef = useRef(false);
  const currentSnapshotRef = useRef<OfflineSnapshot | null>(null);

  const patchLocalSnapshot = useCallback(
    (updater: (prev: OfflineSnapshot) => OfflineSnapshot) => {
      const prev = currentSnapshotRef.current;
      if (!prev) return;
      const next = updater(prev);
      currentSnapshotRef.current = next;
      writeOfflineSnapshot(next);
    },
    []
  );

  const loadAuthorizedData = useCallback(
    async (
      user: AuthStaffUser,
      perms: ManagerPermissions,
      options?: {
        changedStamps?: Partial<SyncStamps>;
        prevStamps?: SyncStamps;
        nextV?: string;
        nextStamps?: SyncStamps;
        force?: boolean;
      }
    ) => {
      setLoading(true);
      try {
        const admin = user.role === "ADMIN";
        const safe = async <T,>(
          allowed: boolean,
          fn: () => Promise<T>,
          fallback: T
        ): Promise<T> => {
          if (!allowed) return fallback;
          try {
            return await fn();
          } catch {
            return fallback;
          }
        };

        const snap = currentSnapshotRef.current;
        const force = options?.force !== false && !options?.prevStamps;
        const prevS = options?.prevStamps;
        const nextS = options?.nextStamps;
        const hasPrev = Boolean(snap && prevS && nextS && !force);

        const needSettings = !hasPrev || prevS!.settings !== nextS!.settings;
        const settingsRes = needSettings
          ? await safe(
              true,
              () => crmFetch<ShopSettings>("/settings"),
              snap?.settings ?? DEFAULT_SETTINGS
            )
          : snap!.settings;

        const resolvedPerms =
          !admin && settingsRes.managerPermissions
            ? settingsRes.managerPermissions
            : perms;
        const permsExpanded =
          JSON.stringify(resolvedPerms) !== JSON.stringify(perms);

        const needProducts =
          !hasPrev || prevS!.products !== nextS!.products || permsExpanded;
        const needCustomers =
          !hasPrev || prevS!.customers !== nextS!.customers || permsExpanded;
        const needBills =
          !hasPrev || prevS!.bills !== nextS!.bills || permsExpanded;
        const needOrders =
          !hasPrev || prevS!.orders !== nextS!.orders || permsExpanded;
        const needLedger =
          !hasPrev || prevS!.ledger !== nextS!.ledger || permsExpanded;
        const needAnalytics =
          !hasPrev || needBills || needOrders || permsExpanded;
        const needStaff = !hasPrev || prevS!.staff !== nextS!.staff;

        const includeInactive = admin || resolvedPerms.canManageProducts;
        const [
          productsRes,
          customersRes,
          billsRes,
          ordersRes,
          ledgerRes,
          analyticsRes,
          staffRes,
        ] = await Promise.all([
          needProducts
            ? safe(
              true,
              () =>
                crmFetch<Product[]>(
                  `/products${includeInactive ? "?includeInactive=true" : ""}`
                ),
              snap?.products ?? []
            )
            : Promise.resolve(snap!.products),
          needCustomers
            ? safe(
              admin || resolvedPerms.canViewCustomers,
              () => crmFetch<CustomerRecord[]>("/customers"),
              snap?.customers ?? []
            )
            : Promise.resolve(snap!.customers),
          needBills
            ? safe(
              admin || resolvedPerms.canViewBills || user.role === "HELPER",
              () => crmFetch<OfflineBillRecord[]>("/bills"),
              snap?.bills ?? []
            )
            : Promise.resolve(snap!.bills),
          needOrders
            ? safe(
              admin || resolvedPerms.canManageOrders,
              () => crmFetch<OnlineOrderRecord[]>("/orders"),
              snap?.onlineOrders ?? []
            )
            : Promise.resolve(snap!.onlineOrders),
          needLedger
            ? safe(
              admin || resolvedPerms.canManageStock,
              () => crmFetch<StockLedgerRecord[]>("/stock/ledger"),
              snap?.stockLedger ?? []
            )
            : Promise.resolve(snap!.stockLedger),
          needAnalytics
            ? safe(
              admin || resolvedPerms.canViewAnalytics,
              () => crmFetch<AnalyticsSnapshot>("/analytics/summary"),
              snap?.analytics ?? null
            )
            : Promise.resolve(snap?.analytics ?? null),
          needStaff
            ? safe(
              admin,
              () => crmFetch<StaffAccountRecord[]>("/staff"),
              snap?.staffAccounts ?? []
            )
            : Promise.resolve(snap?.staffAccounts ?? []),
        ]);

        setSettings(settingsRes);
        if (!admin && settingsRes.managerPermissions) {
          setPermissions(settingsRes.managerPermissions);
        }
        setProducts(productsRes);
        setCustomers(customersRes);
        const queued = readQueuedBills();
        const mergedBills = [...queued, ...billsRes];
        setBills(mergedBills);
        setOnlineOrders(ordersRes);
        setStockLedger(ledgerRes);
        setAnalytics(analyticsRes);
        setStaffAccounts(staffRes);

        const nextSnap: OfflineSnapshot = {
          v: options?.nextV ?? snap?.v,
          stamps: options?.nextStamps ?? snap?.stamps,
          staffUser: user,
          permissions: resolvedPerms,
          settings: settingsRes,
          products: productsRes,
          customers: customersRes,
          bills: billsRes,
          onlineOrders: ordersRes,
          stockLedger: ledgerRes,
          analytics: analyticsRes,
          staffAccounts: staffRes,
        };
        currentSnapshotRef.current = nextSnap;
        writeOfflineSnapshot(nextSnap);

        if (needProducts) {
          const imgUrls = productsRes.flatMap((p) => p.images || []);
          void syncCrmMediaCache(imgUrls);
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const refreshAll = useCallback(
    async (force = false) => {
      const { accessToken } = getCrmTokens();
      if (!accessToken) {
        setStaffUser(null);
        setReady(true);
        return;
      }

      const applyLocalSnap = (snap: OfflineSnapshot) => {
        const queued = readQueuedBills();
        currentSnapshotRef.current = snap;
        setStaffUser(snap.staffUser);
        setPermissions(snap.permissions);
        setSettings(snap.settings);
        setProducts(snap.products);
        setCustomers(snap.customers);
        setBills([...queued, ...snap.bills]);
        setOnlineOrders(snap.onlineOrders);
        setStockLedger(snap.stockLedger);
        if (snap.analytics) setAnalytics(snap.analytics);
        if (snap.staffAccounts) setStaffAccounts(snap.staffAccounts);
        setReady(true);
      };

      // 0ms instant boot ONLY on initial unhydrated mount
      const isColdBoot = !currentSnapshotRef.current;
      let localSnap = currentSnapshotRef.current || readOfflineSnapshot();
      if (!localSnap) {
        localSnap = await readSnapshotFromIdb();
      }
      if (localSnap && isColdBoot) {
        applyLocalSnap(localSnap);
      }

      if (syncCheckInFlightRef.current && !force) return;
      syncCheckInFlightRef.current = true;
      try {
        if (!force && localSnap?.v) {
          const ver = await Promise.race([
            crmFetch<{ u: boolean; v: string; stamps?: SyncStamps }>(
              `/sync/version?v=${encodeURIComponent(localSnap.v)}`
            ),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error("Sync check timeout")), 6000)
            ),
          ]);
          if (ver.u) {
            return;
          }
          await loadAuthorizedData(localSnap.staffUser, localSnap.permissions, {
            prevStamps: localSnap.stamps,
            nextStamps: ver.stamps,
            nextV: ver.v,
            force: false,
          });
          return;
        }

        const [me, ver] = await Promise.all([
          Promise.race([
            crmFetch<{
              user: AuthStaffUser;
              role: StaffRole;
              managerPermissions?: ManagerPermissions;
            }>("/auth/me"),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error("Session timeout")), 8000)
            ),
          ]),
          crmFetch<{ u: boolean; v: string; stamps?: SyncStamps }>(
            "/sync/version"
          ).catch(() => null),
        ]);

        const perms = me.managerPermissions ?? DEFAULT_MANAGER_PERMISSIONS;
        setStaffUser(me.user);
        setPermissions(perms);
        setReady(true);
        await loadAuthorizedData(me.user, perms, {
          nextV: ver?.v,
          nextStamps: ver?.stamps,
          force: true,
        });
      } catch (err) {
        const isAuthRejected =
          err instanceof CrmApiError &&
          (err.status === 401 || err.status === 403);
        if (!isAuthRejected && localSnap) {
          applyLocalSnap(localSnap);
          return;
        }
        clearCrmTokens();
        clearOfflineSnapshot();
        currentSnapshotRef.current = null;
        setStaffUser(null);
        setReady(true);
      } finally {
        syncCheckInFlightRef.current = false;
      }
    },
    [loadAuthorizedData]
  );

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const loginStaff = async (
    identifier: string,
    password: string,
    expectedRole: "ADMIN" | "MANAGER"
  ) => {
    try {
      const res = await crmFetch<{
        accessToken: string;
        refreshToken: string;
        user: AuthStaffUser;
        managerPermissions: ManagerPermissions;
      }>(
        "/auth/staff/login",
        {
          method: "POST",
          body: JSON.stringify({ identifier, password, expectedRole }),
        },
        false
      );
      saveCrmTokens(res.accessToken, res.refreshToken);
      setStaffUser(res.user);
      setPermissions(res.managerPermissions);
      await loadAuthorizedData(res.user, res.managerPermissions);
      showToast(`Signed in as ${res.user.name} (${res.user.role})`);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Login failed";
      showToast(msg);
      return { ok: false, error: msg };
    }
  };

  const logoutStaff = () => {
    clearCrmTokens();
    clearOfflineSnapshot();
    setStaffUser(null);
    setProducts([]);
    setBills([]);
    setOnlineOrders([]);
    setCustomers([]);
    setStockLedger([]);
    setCart([]);
    showToast("Signed out.");
  };

  const cartSummary = useMemo(
    () =>
      computeBillDiscountSummary(
        cart,
        overallDiscountPercent,
        overallDiscountFlat
      ),
    [cart, overallDiscountPercent, overallDiscountFlat]
  );
  const cartSubtotal = cartSummary.subtotal;
  const itemDiscountTotal = cartSummary.itemDiscountTotal;
  const overallDiscount = cartSummary.overallDiscount;
  const discount = cartSummary.totalDiscount;
  const cartTotal = cartSummary.grandTotal;
  const pendingOfflineCount = bills.filter(
    (b) => b.syncStatus === "PENDING"
  ).length;

  const updateCustomerPhone = (raw: string) => {
    setCustomerPhone(raw);
    const digits = raw.replace(/\D/g, "");
    if (digits.length >= 10) {
      const tail = digits.slice(-10);
      const found = customers.find((c) => c.phone === tail) ?? null;
      setMatchedCustomer(found);
      if (found) setCustomerName(found.name);
    } else {
      setMatchedCustomer(null);
    }
  };

  const selectCustomerForBill = (cust: CustomerRecord) => {
    setCustomerPhone(cust.phone);
    setCustomerName(cust.name);
    setMatchedCustomer(cust);
  };

  const recalcSplit = (nextTotal: number) => {
    const half = Math.floor(nextTotal / 2);
    setSplitCashState(half);
    setSplitUpiState(nextTotal - half);
  };

  const isPieceStockMode = (mode?: string) =>
    mode === "BOTTLES" || mode === "ITEMS";

  const addItemToBill = (product: Product, variant: ProductVariant) => {
    const isBottleMode = isPieceStockMode(product.stockMode);
    const needMl = parseMlAmount(variant.mlSize);
    const hasPool = !isBottleMode && (product.stockMl ?? 0) > 0;
    if ((isBottleMode || !hasPool) && variant.stock <= 0) {
      showToast("Out of stock");
      return;
    }
    setCart((prev) => {
      if (isBottleMode) {
        const existing = prev.find((i) => i.variantId === variant.id);
        let next: BillCartItem[];
        if (existing) {
          if (existing.qty >= variant.stock) {
            showToast(
              `Only ${variant.stock} pcs available for ${product.name} (${variant.mlSize})`
            );
            return prev;
          }
          next = prev.map((i) =>
            i.variantId === variant.id ? { ...i, qty: i.qty + 1 } : i
          );
        } else {
          next = [
            ...prev,
            {
              productId: product.id,
              variantId: variant.id,
              productName: product.name,
              mlSize: variant.mlSize,
              sku: variant.sku,
              unitPrice: variant.price,
              qty: 1,
              maxStock: variant.stock,
              discountPercent: 0,
              discountFlat: 0,
              discountAmount: 0,
            },
          ];
        }
        const normalized = next.map((it) => ({
          ...it,
          discountAmount: computeItemDiscountAmount(it),
        }));
        const nextTotal = computeBillDiscountSummary(
          normalized,
          overallDiscountPercent,
          overallDiscountFlat
        ).grandTotal;
        recalcSplit(nextTotal);
        return normalized;
      }

      const usedMl = prev
        .filter((c) => c.productId === product.id)
        .reduce((s, c) => s + parseMlAmount(c.mlSize) * c.qty, 0);

      if (hasPool && usedMl + needMl > product.stockMl) {
        showToast(
          `Insufficient stock (${product.stockMl - usedMl} ml remaining for ${product.name})`
        );
        return prev;
      }

      const existing = prev.find((i) => i.variantId === variant.id);
      let next: BillCartItem[];
      if (existing) {
        if (!hasPool && existing.qty >= variant.stock) {
          showToast(`Max stock (${variant.stock}) reached`);
          return prev;
        }
        next = prev.map((i) =>
          i.variantId === variant.id ? { ...i, qty: i.qty + 1 } : i
        );
      } else {
        next = [
          ...prev,
          {
            productId: product.id,
            variantId: variant.id,
            productName: product.name,
            mlSize: variant.mlSize,
            sku: variant.sku,
            unitPrice: variant.price,
            qty: 1,
            maxStock: hasPool
              ? Math.max(1, Math.floor(product.stockMl / needMl))
              : variant.stock,
            discountPercent: 0,
            discountFlat: 0,
            discountAmount: 0,
          },
        ];
      }
      const normalized = next.map((it) => ({
        ...it,
        discountAmount: computeItemDiscountAmount(it),
      }));
      const nextTotal = computeBillDiscountSummary(
        normalized,
        overallDiscountPercent,
        overallDiscountFlat
      ).grandTotal;
      recalcSplit(nextTotal);
      return normalized;
    });
  };

  const updateCartQty = (variantId: string, qty: number) => {
    setCart((prev) => {
      const target = prev.find((i) => i.variantId === variantId);
      if (!target) return prev;
      if (qty > target.qty) {
        const prod = products.find((p) => p.id === target.productId);
        if (prod && isPieceStockMode(prod.stockMode)) {
          const variant = prod.variants.find((v) => v.id === variantId);
          if (variant && qty > variant.stock) {
            showToast(
              `Only ${variant.stock} pcs available for ${prod.name} (${variant.mlSize})`
            );
            return prev;
          }
        } else if (prod && (prod.stockMl ?? 0) > 0) {
          const nextPoolMl = prev.reduce(
            (s, c) =>
              c.productId === prod.id
                ? s + parseMlAmount(c.mlSize) * (c.variantId === variantId ? qty : c.qty)
                : s,
            0
          );
          if (nextPoolMl > prod.stockMl) {
            showToast(`Only ${prod.stockMl} ml available for ${prod.name}`);
            return prev;
          }
        }
      }
      const next = (
        qty <= 0
          ? prev.filter((i) => i.variantId !== variantId)
          : prev.map((i) =>
              i.variantId === variantId
                ? { ...i, qty: Math.min(Math.max(1, i.maxStock), qty) }
                : i
            )
      ).map((i) => ({
        ...i,
        discountAmount: computeItemDiscountAmount(i),
      }));
      const nextTotal = computeBillDiscountSummary(
        next,
        overallDiscountPercent,
        overallDiscountFlat
      ).grandTotal;
      recalcSplit(nextTotal);
      return next;
    });
  };

  const updateCartItemDiscount = (
    variantId: string,
    discountPercent: number,
    discountFlat: number
  ) => {
    const canDiscount = isAdmin || permissions.canApplyDiscounts;
    if (!canDiscount) return;
    const pct = Math.min(100, Math.max(0, Number(discountPercent) || 0));
    const flat = Math.max(0, Number(discountFlat) || 0);
    setCart((prev) => {
      const next = prev.map((item) => {
        if (item.variantId !== variantId) return item;
        const draft = { ...item, discountPercent: pct, discountFlat: flat };
        return {
          ...draft,
          discountAmount: computeItemDiscountAmount(draft),
        };
      });
      const nextTotal = computeBillDiscountSummary(
        next,
        overallDiscountPercent,
        overallDiscountFlat
      ).grandTotal;
      recalcSplit(nextTotal);
      return next;
    });
  };

  const setOverallDiscount = (percent: number, flat: number) => {
    const canDiscount = isAdmin || permissions.canApplyDiscounts;
    if (!canDiscount) return;
    const pct = Math.min(100, Math.max(0, Number(percent) || 0));
    const flatClamped = Math.max(0, Number(flat) || 0);
    setOverallDiscountPercentState(pct);
    setOverallDiscountFlatState(flatClamped);
    const nextTotal = computeBillDiscountSummary(cart, pct, flatClamped).grandTotal;
    recalcSplit(nextTotal);
  };

  const setDiscount = (d: number) => {
    setOverallDiscount(0, Math.max(0, d));
  };

  const setPaymentMode = (m: OfflinePaymentMode) => {
    setPaymentModeState(m);
    recalcSplit(cartTotal);
  };

  const setSplitCash = (v: number) => {
    const clamped = Math.max(0, Math.min(cartTotal, v));
    setSplitCashState(clamped);
    setSplitUpiState(cartTotal - clamped);
  };

  const setSplitUpi = (v: number) => {
    const clamped = Math.max(0, Math.min(cartTotal, v));
    setSplitUpiState(clamped);
    setSplitCashState(cartTotal - clamped);
  };

  const clearBillDraft = () => {
    setCart([]);
    setOverallDiscountPercentState(0);
    setOverallDiscountFlatState(0);
    setCustomerPhone("");
    setCustomerName("");
    setBillNote("");
    setMatchedCustomer(null);
  };

  const saveAndCreateBill = async (): Promise<OfflineBillRecord> => {
    const idempotencyKey = makeUuid();
    const custName = customerName.trim() || "Walk-in Guest";
    const rawPhone = customerPhone.trim();
    const digits = rawPhone.replace(/\D/g, "");
    if (rawPhone && rawPhone.toLowerCase() !== "walk-in" && digits.length !== 10) {
      throw new Error("Enter a valid 10-digit mobile number or leave blank for Walk-in.");
    }
    const custPhone = digits.length === 10 ? digits : "Walk-in";

    if (paymentMode === "SPLIT" && showPrices && Math.abs(splitCash + splitUpi - cartTotal) > 1) {
      throw new Error("Split Cash + UPI amounts must equal Grand Total.");
    }

    if (!offlineQueueMode) {
      try {
        const created = await crmFetch<OfflineBillRecord>("/bills", {
          method: "POST",
          body: JSON.stringify({
            idempotencyKey,
            customerName: custName,
            customerPhone: custPhone,
            discount,
            overallDiscount,
            overallDiscountPercent,
            overallDiscountFlat,
            paymentMode,
            cashAmount: paymentMode === "SPLIT" ? splitCash : undefined,
            upiAmount: paymentMode === "SPLIT" ? splitUpi : undefined,
            note: billNote.trim() || undefined,
            items: cart.map((c) => ({
              variantId: c.variantId,
              qty: c.qty,
              discountPercent: c.discountPercent ?? 0,
              discountFlat: c.discountFlat ?? 0,
              discountAmount: computeItemDiscountAmount(c),
            })),
          }),
        });
        const soldMlByProd = new Map<string, number>();
        const soldPcsByVariant = new Map<string, number>();
        for (const it of cart) {
          const matchedProd = products.find((p) => p.id === it.productId);
          if (isPieceStockMode(matchedProd?.stockMode)) {
            soldPcsByVariant.set(
              it.variantId,
              (soldPcsByVariant.get(it.variantId) ?? 0) + it.qty
            );
          } else {
            soldMlByProd.set(
              it.productId,
              (soldMlByProd.get(it.productId) ?? 0) +
              it.qty * parseMlAmount(it.mlSize)
            );
          }
        }
        const deductProductsSnapshot = (list: Product[]) =>
          list.map((p) => {
            if (isPieceStockMode(p.stockMode)) {
              const hasHit = p.variants.some((v) => soldPcsByVariant.has(v.id));
              if (!hasHit) return p;
              return {
                ...p,
                variants: p.variants.map((v) => {
                  const usedPcs = soldPcsByVariant.get(v.id) ?? 0;
                  return usedPcs > 0
                    ? { ...v, stock: Math.max(0, v.stock - usedPcs) }
                    : v;
                }),
              };
            }
            const used = soldMlByProd.get(p.id) ?? 0;
            if (!used) return p;
            return { ...p, stockMl: Math.max(0, (p.stockMl ?? 0) - used) };
          });

        setBills((prev) => [created, ...prev]);
        setProducts(deductProductsSnapshot);
        patchLocalSnapshot((snap) => ({
          ...snap,
          bills: [created, ...snap.bills.filter((b) => b.id !== created.id)],
          products: deductProductsSnapshot(snap.products),
        }));
        clearBillDraft();
        showToast(`Bill ${created.billNo} saved!`);
        // Background delta sync so Bills, StockLedger & Analytics update immediately
        window.setTimeout(() => void refreshAll(false), 150);
        return created;
      } catch (err) {
        if (err instanceof Error && !err.message.includes("Failed to fetch")) {
          throw err;
        }
      }
    }

    const queued: OfflineBillRecord = {
      id: `queued-${Date.now()}`,
      billNo: `OFFLINE-${Date.now().toString().slice(-5)}`,
      idempotencyKey,
      customerName: custName,
      customerPhone: custPhone,
      items: cart.map((c) => ({
        ...c,
        discountAmount: computeItemDiscountAmount(c),
      })),
      subtotal: showPrices ? cartSubtotal : null,
      discount: showPrices ? discount : null,
      overallDiscount: showPrices ? overallDiscount : null,
      overallDiscountPercent: showPrices ? overallDiscountPercent : null,
      overallDiscountFlat: showPrices ? overallDiscountFlat : null,
      total: showPrices ? cartTotal : null,
      paymentMode,
      cashAmount: paymentMode === "SPLIT" ? splitCash : null,
      upiAmount: paymentMode === "SPLIT" ? splitUpi : null,
      note: billNote.trim() || null,
      createdBy: staffUser?.name ?? "Staff",
      createdById: staffUser?.id ?? "",
      status: "ACTIVE",
      syncStatus: "PENDING",
      createdAt: new Date().toISOString(),
    };

    const existingQueue = readQueuedBills();
    writeQueuedBills([queued, ...existingQueue]);
    setBills((prev) => [queued, ...prev]);
    clearBillDraft();
    showToast(`Queued offline (${queued.billNo}). Tap Sync when online.`);
    return queued;
  };

  const syncOfflineBills = useCallback(async () => {
    if (syncingRef.current) return;
    const queue = readQueuedBills();
    if (queue.length === 0) return;

    syncingRef.current = true;
    try {
      const remaining: OfflineBillRecord[] = [];
      for (const bill of queue) {
        try {
          await crmFetch("/bills", {
            method: "POST",
            body: JSON.stringify({
              idempotencyKey: bill.idempotencyKey,
              customerName: bill.customerName,
              customerPhone: bill.customerPhone,
              discount: bill.discount ?? 0,
              overallDiscount: bill.overallDiscount ?? undefined,
              overallDiscountPercent: bill.overallDiscountPercent ?? undefined,
              overallDiscountFlat: bill.overallDiscountFlat ?? undefined,
              paymentMode: bill.paymentMode,
              cashAmount: bill.cashAmount ?? undefined,
              upiAmount: bill.upiAmount ?? undefined,
              note: bill.note ?? undefined,
              items: bill.items.map((it) => ({
                variantId: it.variantId,
                qty: it.qty,
                discountPercent: it.discountPercent ?? 0,
                discountFlat: it.discountFlat ?? 0,
                discountAmount: computeItemDiscountAmount(it),
              })),
            }),
          });
        } catch (err) {
          remaining.push({
            ...bill,
            syncError: err instanceof Error ? err.message : "Sync failed",
          });
        }
      }

      writeQueuedBills(remaining);
      await refreshAll();
      showToast(
        remaining.length === 0
          ? "All queued bills auto-synced to cloud!"
          : `${remaining.length} bill(s) could not sync — check Bills tab.`
      );
    } finally {
      syncingRef.current = false;
    }
  }, [refreshAll, showToast]);

  // Auto-sync queued offline bills & detect fresh product/image updates from Admin/Manager on reconnect or tab focus
  useEffect(() => {
    if (typeof window === "undefined" || !staffUser) return;

    const handleOnline = () => {
      setOfflineQueueMode(false);
      const q = readQueuedBills();
      if (q.length > 0) {
        void syncOfflineBills();
      } else {
        void refreshAll(false);
        void syncCrmMediaCache();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        const q = readQueuedBills();
        if (q.length > 0) {
          void syncOfflineBills();
        } else {
          void refreshAll(false);
        }
      }
    };

    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [staffUser, refreshAll, syncOfflineBills]);

  const discardQueuedBill = (billId: string) => {
    const remaining = readQueuedBills().filter((b) => b.id !== billId);
    writeQueuedBills(remaining);
    setBills((prev) => prev.filter((b) => b.id !== billId));
    showToast("Offline queued bill discarded.");
  };

  const updateBill: CrmStateContextValue["updateBill"] = async (
    billId,
    payload
  ) => {
    if (billId.startsWith("queued-")) {
      const queue = readQueuedBills();
      const target = queue.find((b) => b.id === billId);
      if (!target) throw new Error("Queued bill not found");
      const mappedItems = payload.items.map((it) => {
        const prevItem = target.items.find((x) => x.variantId === it.variantId);
        const prod = products.find((p) =>
          p.variants.some((v) => v.id === it.variantId)
        );
        const variant = prod?.variants.find((v) => v.id === it.variantId);
        const unitPrice = prevItem?.unitPrice ?? variant?.price ?? 0;
        return {
          productId: prod?.id ?? prevItem?.productId ?? "",
          variantId: it.variantId,
          productName: prod?.name ?? prevItem?.productName ?? "Perfume",
          mlSize: variant?.mlSize ?? prevItem?.mlSize ?? "",
          sku: variant?.sku ?? prevItem?.sku ?? "",
          unitPrice: showPrices ? unitPrice : null,
          qty: it.qty,
          maxStock: prevItem?.maxStock ?? variant?.stock ?? 999,
          discountPercent: it.discountPercent ?? 0,
          discountFlat: it.discountFlat ?? 0,
          discountAmount: it.discountAmount ?? 0,
        };
      });
      const summary = computeBillDiscountSummary(
        mappedItems,
        payload.overallDiscountPercent,
        payload.overallDiscountFlat
      );
      const updatedQueued: OfflineBillRecord = {
        ...target,
        customerName: payload.customerName.trim() || "Walk-in Guest",
        customerPhone: payload.customerPhone.trim() || "Walk-in",
        items: mappedItems,
        subtotal: showPrices ? summary.subtotal : null,
        discount: showPrices ? summary.totalDiscount : null,
        overallDiscount: showPrices ? summary.overallDiscount : null,
        overallDiscountPercent: showPrices ? payload.overallDiscountPercent : 0,
        overallDiscountFlat: showPrices ? payload.overallDiscountFlat : 0,
        total: showPrices ? summary.grandTotal : null,
        paymentMode: payload.paymentMode,
        cashAmount:
          payload.paymentMode === "SPLIT" ? payload.cashAmount ?? null : null,
        upiAmount:
          payload.paymentMode === "SPLIT" ? payload.upiAmount ?? null : null,
        note: payload.note?.trim() || null,
      };
      const nextQueue = queue.map((b) =>
        b.id === billId ? updatedQueued : b
      );
      writeQueuedBills(nextQueue);
      setBills((prev) =>
        prev.map((b) => (b.id === billId ? updatedQueued : b))
      );
      showToast(`Bill ${updatedQueued.billNo} updated.`);
      return updatedQueued;
    }

    const updated = await crmFetch<OfflineBillRecord>(`/bills/${billId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    setBills((prev) => prev.map((b) => (b.id === billId ? updated : b)));
    patchLocalSnapshot((snap) => ({
      ...snap,
      bills: snap.bills.map((b) => (b.id === billId ? updated : b)),
    }));
    window.setTimeout(() => void refreshAll(false), 120);
    showToast(`Bill ${updated.billNo} updated.`);
    return updated;
  };

  const deleteBill = async (billId: string) => {
    if (billId.startsWith("queued-")) {
      discardQueuedBill(billId);
      return;
    }
    await crmFetch(`/bills/${billId}`, { method: "DELETE" });
    setBills((prev) => prev.filter((b) => b.id !== billId));
    patchLocalSnapshot((snap) => ({
      ...snap,
      bills: snap.bills.filter((b) => b.id !== billId),
    }));
    window.setTimeout(() => void refreshAll(false), 120);
    showToast("Bill deleted & stock restored.");
  };

  const cancelBill = async (billId: string) => {
    await crmFetch(`/bills/${billId}/cancel`, { method: "POST" });
    setBills((prev) =>
      prev.map((b) => (b.id === billId ? { ...b, status: "CANCELLED" } : b))
    );
    patchLocalSnapshot((snap) => ({
      ...snap,
      bills: snap.bills.map((b) =>
        b.id === billId ? { ...b, status: "CANCELLED" } : b
      ),
    }));
    await refreshAll();
    showToast("Bill cancelled & stock restored.");
  };

  const fetchAnalyticsRange: CrmStateContextValue["fetchAnalyticsRange"] =
    async (range, from, to) => {
      const qs = new URLSearchParams({ range });
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      const res = await crmFetch<AnalyticsSnapshot>(
        `/analytics/summary?${qs.toString()}`
      );
      setAnalytics(res);
    };

  const adjustProductMlStock = async (
    productId: string,
    amountMl: number,
    mode: "SET" | "DELTA" = "SET",
    note?: string
  ) => {
    await crmFetch("/stock/adjust", {
      method: "POST",
      body: JSON.stringify({ productId, amountMl, mode, note }),
    });
    await refreshAll();
    showToast("Attar ML stock & ledger updated.");
  };

  const adjustBottleStock = async (
    variantId: string,
    amount: number,
    mode: "SET" | "DELTA" = "SET",
    note?: string
  ) => {
    await crmFetch("/stock/adjust", {
      method: "POST",
      body: JSON.stringify({ variantId, amount, mode, note }),
    });
    await refreshAll();
    showToast("Perfume bottle stock & ledger updated.");
  };

  const adjustStock = async (
    variantId: string,
    delta: number,
    reason: "MANUAL_ADJUST" | "CANCEL_RETURN" = "MANUAL_ADJUST",
    note?: string
  ) => {
    await crmFetch("/stock/adjust", {
      method: "POST",
      body: JSON.stringify({ variantId, delta, reason, note }),
    });
    await refreshAll();
    showToast("Stock & ledger updated.");
  };

  const updateOrderStatus = async (orderId: string, status: string) => {
    await crmFetch(`/orders/${orderId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    await refreshAll();
    showToast(`Order updated to ${status}.`);
  };

  const createCustomer = async (payload: {
    name: string;
    phone: string;
    email?: string;
    notes?: string;
  }) => {
    const created = await crmFetch<CustomerRecord>("/customers", {
      method: "POST",
      body: JSON.stringify({
        ...payload,
        name: toTitleCaseName(payload.name.trim()),
      }),
    });
    await refreshAll();
    showToast(`Customer "${created.name}" added.`);
    return created;
  };

  const updateCustomer = async (
    id: string,
    payload: {
      name?: string;
      phone?: string;
      email?: string | null;
      notes?: string | null;
    }
  ) => {
    await crmFetch(`/customers/${id}`, {
      method: "PATCH",
      body: JSON.stringify({
        ...payload,
        ...(payload.name !== undefined
          ? { name: toTitleCaseName(payload.name.trim()) }
          : {}),
      }),
    });
    await refreshAll();
    showToast("Customer profile updated.");
  };

  const deleteCustomer = async (id: string) => {
    await crmFetch(`/customers/${id}`, { method: "DELETE" });
    await refreshAll();
    showToast("Customer deleted.");
  };

  const uploadProductImage = async (file: File) => {
    const optimized = await compressImageToWebP(file, {
      maxWidth: 800,
      maxHeight: 800,
      quality: 0.78,
    });
    const fd = new FormData();
    fd.append("file", optimized);
    const res = await crmFetch<{ url: string }>("/storage/upload", {
      method: "POST",
      body: fd,
    });
    void syncCrmMediaCache([res.url]);
    return res.url;
  };

  const createProduct: CrmStateContextValue["createProduct"] = async (payload) => {
    await crmFetch("/products", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    await refreshAll();
    showToast(`Product "${payload.name}" added & synced.`);
  };

  const createProductsBulk: CrmStateContextValue["createProductsBulk"] = async (
    items
  ) => {
    const res = await crmFetch<{
      createdCount: number;
      errors: Array<{ index: number; name: string; error: string }>;
    }>("/products/bulk", {
      method: "POST",
      body: JSON.stringify({ items }),
    });
    await refreshAll();
    if (res.errors.length > 0) {
      showToast(
        `Added ${res.createdCount} product(s); ${res.errors.length} skipped: ${res.errors[0].error}`
      );
    } else {
      showToast(`Added ${res.createdCount} product(s) to catalog!`);
    }
    return res;
  };

  const updateProduct: CrmStateContextValue["updateProduct"] = async (
    id,
    payload
  ) => {
    await crmFetch(`/products/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    await refreshAll();
    showToast("Product updated.");
  };

  const deleteProduct = async (id: string) => {
    await crmFetch(`/products/${id}`, { method: "DELETE" });
    await refreshAll();
    showToast("Product removed.");
  };

  const updateSettings = async (next: Partial<ShopSettings>) => {
    const updated = await crmFetch<ShopSettings>("/settings", {
      method: "PATCH",
      body: JSON.stringify(next),
    });
    setSettings(updated);
    if (!isAdmin && updated.managerPermissions) {
      setPermissions(updated.managerPermissions);
    }
    patchLocalSnapshot((snap) => ({
      ...snap,
      settings: updated,
      permissions:
        !isAdmin && updated.managerPermissions
          ? updated.managerPermissions
          : snap.permissions,
    }));
    showToast("Settings saved successfully.");
  };

  const fetchStaffAccounts = async () => {
    if (!isAdmin) return;
    const rows = await crmFetch<StaffAccountRecord[]>("/staff");
    setStaffAccounts(rows);
    patchLocalSnapshot((snap) => ({ ...snap, staffAccounts: rows }));
  };

  const createStaffAccount: CrmStateContextValue["createStaffAccount"] = async (
    payload
  ) => {
    const created = await crmFetch<StaffAccountRecord>("/staff", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setStaffAccounts((prev) => [...prev, created]);
    patchLocalSnapshot((snap) => ({
      ...snap,
      staffAccounts: [...(snap.staffAccounts ?? []), created],
    }));
    showToast(`Created account @${created.username}`);
    return created;
  };

  const updateStaffAccount: CrmStateContextValue["updateStaffAccount"] = async (
    id,
    payload
  ) => {
    const res = await crmFetch<{ ok: boolean; user: StaffAccountRecord }>(
      `/staff/${id}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    );
    setStaffAccounts((prev) =>
      prev.map((acc) => (acc.id === id ? res.user : acc))
    );
    const updatedUser =
      staffUser?.id === id
        ? {
            id: res.user.id,
            name: res.user.name,
            username: res.user.username,
            phone: res.user.phone,
            role: res.user.role,
          }
        : undefined;
    if (updatedUser) {
      setStaffUser(updatedUser);
    }
    patchLocalSnapshot((snap) => ({
      ...snap,
      staffUser: updatedUser ?? snap.staffUser,
      staffAccounts: (snap.staffAccounts ?? []).map((acc) =>
        acc.id === id ? res.user : acc
      ),
    }));
    showToast("Credentials updated.");
    return res.user;
  };

  return (
    <CrmStateContext.Provider
      value={{
        ready,
        loading,
        staffUser,
        permissions,
        isAdmin,
        showPrices,
        showAnalytics,
        showTotalSales,
        settings,
        products,
        customers,
        bills,
        onlineOrders,
        stockLedger,
        analytics,
        staffAccounts,
        canPromptNativeInstall: Boolean(installPrompt),
        isStandalone,
        installModalOpen,
        setInstallModalOpen,
        triggerNativeInstall,
        offlineQueueMode,
        setOfflineQueueMode,
        paperWidth,
        setPaperWidth,
        pendingOfflineCount,
        customerPhone,
        customerName,
        matchedCustomer,
        updateCustomerPhone,
        setCustomerName,
        selectCustomerForBill,
        billNote,
        setBillNote,
        cart,
        cartSubtotal,
        itemDiscountTotal,
        overallDiscount,
        overallDiscountPercent,
        overallDiscountFlat,
        cartTotal,
        discount,
        setDiscount,
        setOverallDiscount,
        updateCartItemDiscount,
        paymentMode,
        setPaymentMode,
        splitCash,
        splitUpi,
        setSplitCash,
        setSplitUpi,
        addItemToBill,
        updateCartQty,
        clearBillDraft,
        loginStaff,
        logoutStaff,
        refreshAll,
        fetchAnalyticsRange,
        saveAndCreateBill,
        syncOfflineBills,
        discardQueuedBill,
        updateBill,
        deleteBill,
        cancelBill,
        adjustProductMlStock,
        adjustBottleStock,
        adjustStock,
        updateOrderStatus,
        createCustomer,
        updateCustomer,
        deleteCustomer,
        createProduct,
        createProductsBulk,
        uploadProductImage,
        updateProduct,
        deleteProduct,
        updateSettings,
        fetchStaffAccounts,
        createStaffAccount,
        updateStaffAccount,
        toastMessage,
        showToast,
      }}
    >
      {children}
      {toastMessage && (
        <div
          role="status"
          className="no-print fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full border border-black/15 bg-[#0A0A0B] px-5 py-2.5 text-xs font-medium text-white shadow-xl lg:bottom-6"
        >
          {toastMessage}
        </div>
      )}
    </CrmStateContext.Provider>
  );
}

export function useCrmState() {
  const ctx = useContext(CrmStateContext);
  if (!ctx) {
    throw new Error("useCrmState must be used inside CrmStateProvider");
  }
  return ctx;
}
