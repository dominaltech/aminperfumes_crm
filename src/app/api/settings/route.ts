import { NextRequest, NextResponse } from "next/server";
import { requireActiveStaff } from "@/lib/server/auth";
import {
  getPermissionsForStaffRole,
  getShopSettingsServer,
  logAudit,
  mergeManagerPermissions,
} from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireActiveStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const s = await getShopSettingsServer();
  const effectivePermissions = await getPermissionsForStaffRole(auth.role);
  return NextResponse.json({
    shopName: s.shopName,
    address: s.address,
    phone: s.phone,
    gstin: s.gstin,
    invoiceFooter: s.invoiceFooter,
    helperCanDiscount: s.helperCanDiscount,
    managerPermissions: effectivePermissions,
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireActiveStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  if (auth.role !== "ADMIN") {
    return NextResponse.json(
      { message: "Only Admin can modify boutique settings & manager permissions" },
      { status: 403 }
    );
  }

  const body = (await req.json()) as {
    shopName?: string;
    address?: string;
    phone?: string;
    gstin?: string;
    invoiceFooter?: string;
    helperCanDiscount?: boolean;
    managerPermissions?: Record<string, unknown>;
  };

  const current = await getShopSettingsServer();
  const patch: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  if (body.shopName !== undefined) patch.shopName = body.shopName.trim();
  if (body.address !== undefined) patch.address = body.address.trim();
  if (body.phone !== undefined) patch.phone = body.phone.trim();
  if (body.gstin !== undefined) patch.gstin = body.gstin.trim();
  if (body.invoiceFooter !== undefined) {
    patch.invoiceFooter = body.invoiceFooter.trim();
  }
  if (body.helperCanDiscount !== undefined) {
    patch.helperCanDiscount = Boolean(body.helperCanDiscount);
  }
  if (body.managerPermissions !== undefined) {
    patch.managerPermissions = mergeManagerPermissions({
      ...current.managerPermissions,
      ...body.managerPermissions,
    });
  }

  const sb = getSupabaseAdmin();
  const { data: updated, error } = await sb
    .from("ShopSettings")
    .update(patch)
    .eq("id", "default")
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { message: error?.message || "Failed to update settings" },
      { status: 400 }
    );
  }

  await logAudit(auth.sub, "UPDATE_SETTINGS", "ShopSettings", "default");
  return NextResponse.json({
    shopName: updated.shopName,
    address: updated.address,
    phone: updated.phone,
    gstin: updated.gstin,
    invoiceFooter: updated.invoiceFooter,
    helperCanDiscount: updated.helperCanDiscount,
    managerPermissions: mergeManagerPermissions(updated.managerPermissions),
  });
}
