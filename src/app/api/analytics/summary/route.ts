import { NextRequest, NextResponse } from "next/server";
import { getAuthStaff } from "@/lib/server/auth";
import { checkStaffPermission, paiseToRupees } from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = getAuthStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const analyticsPerm = await checkStaffPermission(
    auth.role,
    "canViewAnalytics"
  );
  if (!analyticsPerm.allowed) {
    return NextResponse.json({ message: "Restricted" }, { status: 403 });
  }
  const canSeeSales =
    auth.role === "ADMIN" ||
    (analyticsPerm.permissions.canViewTotalSales &&
      analyticsPerm.permissions.canViewPrices);

  const sb = getSupabaseAdmin();
  const [ordersRes, billsRes] = await Promise.all([
    sb
      .from("Order")
      .select("totalPaise")
      .neq("orderStatus", "CANCELLED"),
    sb.from("Bill").select("totalPaise").eq("isCancelled", false),
  ]);

  const onlinePaise = (ordersRes.data ?? []).reduce(
    (s, o) => s + Number(o.totalPaise ?? 0),
    0
  );
  const offlinePaise = (billsRes.data ?? []).reduce(
    (s, b) => s + Number(b.totalPaise ?? 0),
    0
  );

  return NextResponse.json({
    onlineOrdersCount: ordersRes.data?.length ?? 0,
    offlineBillsCount: billsRes.data?.length ?? 0,
    onlineTotal: canSeeSales ? paiseToRupees(onlinePaise) : null,
    offlineTotal: canSeeSales ? paiseToRupees(offlinePaise) : null,
    combinedTotal: canSeeSales ? paiseToRupees(onlinePaise + offlinePaise) : null,
  });
}

