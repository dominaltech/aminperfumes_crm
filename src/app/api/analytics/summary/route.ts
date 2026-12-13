import { NextRequest, NextResponse } from "next/server";
import { requireActiveStaff } from "@/lib/server/auth";
import { checkStaffPermission, paiseToRupees } from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

function istDateStr(offsetDays = 0): string {
  const istNow = new Date(Date.now() + 5.5 * 3600 * 1000);
  istNow.setUTCDate(istNow.getUTCDate() + offsetDays);
  return istNow.toISOString().slice(0, 10);
}

export async function GET(req: NextRequest) {
  const auth = await requireActiveStaff(req);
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

  const rangeParam = (req.nextUrl.searchParams.get("range") || "all").toLowerCase();
  const customFrom = req.nextUrl.searchParams.get("from") || "";
  const customTo = req.nextUrl.searchParams.get("to") || "";

  let fromDate = "";
  let toDate = "";

  if (rangeParam === "today") {
    fromDate = istDateStr(0);
    toDate = istDateStr(0);
  } else if (rangeParam === "7d") {
    fromDate = istDateStr(-6);
    toDate = istDateStr(0);
  } else if (rangeParam === "month") {
    fromDate = istDateStr(-29);
    toDate = istDateStr(0);
  } else if (rangeParam === "custom" && customFrom && customTo) {
    fromDate = customFrom;
    toDate = customTo;
  }

  const fromIso = fromDate
    ? new Date(`${fromDate}T00:00:00.000+05:30`).toISOString()
    : null;
  const toIso = toDate
    ? new Date(`${toDate}T23:59:59.999+05:30`).toISOString()
    : null;

  const sb = getSupabaseAdmin();

  let ordQuery = sb
    .from("Order")
    .select("totalPaise")
    .neq("orderStatus", "CANCELLED");
  let billQuery = sb
    .from("Bill")
    .select("totalPaise")
    .eq("isCancelled", false);

  if (fromIso && toIso) {
    ordQuery = ordQuery.gte("createdAt", fromIso).lte("createdAt", toIso);
    billQuery = billQuery.gte("createdAt", fromIso).lte("createdAt", toIso);
  }

  const [ordersRes, billsRes] = await Promise.all([ordQuery, billQuery]);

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
    range: rangeParam,
    fromDate,
    toDate,
  });
}
