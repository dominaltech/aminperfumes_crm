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
  const { allowed, permissions } = await checkStaffPermission(
    auth.role,
    "canViewCustomers"
  );
  if (!allowed) {
    return NextResponse.json([]);
  }

  const showSpend =
    auth.role === "ADMIN" ||
    (permissions.canViewTotalSales && permissions.canViewPrices);

  const sb = getSupabaseAdmin();
  const { data } = await sb
    .from("Customer")
    .select(
      "id, name, phone, orders:Order(totalPaise, orderStatus), bills:Bill(totalPaise, isCancelled)"
    )
    .order("createdAt", { ascending: false });

  return NextResponse.json(
    (data ?? []).map((c) => {
      const orders = (c.orders ?? []) as Array<{
        totalPaise: number;
        orderStatus: string;
      }>;
      const bills = (c.bills ?? []) as Array<{
        totalPaise: number;
        isCancelled: boolean;
      }>;
      const spend =
        orders
          .filter((o) => o.orderStatus !== "CANCELLED")
          .reduce((s, o) => s + Number(o.totalPaise ?? 0), 0) +
        bills
          .filter((b) => !b.isCancelled)
          .reduce((s, b) => s + Number(b.totalPaise ?? 0), 0);

      return {
        id: c.id,
        name: c.name,
        phone: c.phone,
        visitsCount: orders.length + bills.length,
        totalSpend: showSpend ? paiseToRupees(spend) : null,
      };
    })
  );
}

