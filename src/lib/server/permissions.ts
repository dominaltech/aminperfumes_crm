import {
  DEFAULT_MANAGER_PERMISSIONS,
  ManagerPermissions,
  StaffRole,
} from "@/lib/types";
import { getSupabaseAdmin } from "./supabase";

export const paiseToRupees = (paise: number | null | undefined): number =>
  Math.round((paise ?? 0) / 100);

export const rupeesToPaise = (rupees: number | null | undefined): number =>
  Math.round((rupees ?? 0) * 100);

export function mergeManagerPermissions(raw: unknown): ManagerPermissions {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_MANAGER_PERMISSIONS };
  }
  const obj = raw as Record<string, unknown>;
  const result: ManagerPermissions = { ...DEFAULT_MANAGER_PERMISSIONS };
  for (const key of Object.keys(DEFAULT_MANAGER_PERMISSIONS) as Array<
    keyof ManagerPermissions
  >) {
    if (typeof obj[key] === "boolean") {
      result[key] = obj[key] as boolean;
    }
  }
  return result;
}

export function fullAdminPermissions(): ManagerPermissions {
  return {
    canViewAnalytics: true,
    canViewTotalSales: true,
    canViewPrices: true,
    canViewReports: true,
    canManageProducts: true,
    canManageStock: true,
    canManageOrders: true,
    canViewBills: true,
    canViewCustomers: true,
    canManageMarketing: true,
    canApplyDiscounts: true,
  };
}

export async function getShopSettingsServer() {
  const sb = getSupabaseAdmin();
  const { data: existing } = await sb
    .from("ShopSettings")
    .select("*")
    .eq("id", "default")
    .maybeSingle();

  if (existing) {
    return {
      ...existing,
      managerPermissions: mergeManagerPermissions(existing.managerPermissions),
    };
  }

  return {
    id: "default",
    shopName: "AMIN Perfumes",
    address: "42 Heritage Colaba Causeway, Mumbai 400001",
    phone: "+91 98201 55410",
    gstin: "27AABCA8942K1Z5",
    invoiceFooter:
      "Thank you for choosing AMIN Perfumes. Pure concentrated attars & fine EDPs crafted in small batches.",
    helperCanDiscount: false,
    managerPermissions: { ...DEFAULT_MANAGER_PERMISSIONS },
  };
}

export async function getPermissionsForStaffRole(
  role: StaffRole
): Promise<ManagerPermissions> {
  if (role === "ADMIN") return fullAdminPermissions();
  const s = await getShopSettingsServer();
  return s.managerPermissions;
}

export async function checkStaffPermission(
  role: StaffRole,
  perm: keyof ManagerPermissions
): Promise<{ allowed: boolean; permissions: ManagerPermissions }> {
  const perms = await getPermissionsForStaffRole(role);
  if (role === "ADMIN") return { allowed: true, permissions: perms };
  if (role !== "MANAGER") return { allowed: false, permissions: perms };
  return { allowed: Boolean(perms[perm]), permissions: perms };
}

export async function logAudit(
  userId: string,
  action: string,
  entity: string,
  entityId: string,
  details?: Record<string, unknown>
) {
  try {
    const sb = getSupabaseAdmin();
    await sb.from("AuditLog").insert({
      userId,
      action,
      entity,
      entityId,
      details: details ?? null,
    });
  } catch {
    // Non-fatal
  }
}

