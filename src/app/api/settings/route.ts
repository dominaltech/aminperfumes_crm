import { NextRequest, NextResponse } from "next/server";
import { getAuthStaff } from "@/lib/server/auth";
import {
  getPermissionsForStaffRole,
  getShopSettingsServer,
} from "@/lib/server/permissions";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = getAuthStaff(req);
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

