import { NextRequest, NextResponse } from "next/server";
import { requireActiveStaff } from "@/lib/server/auth";
import { checkStaffPermission, paiseToRupees } from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireActiveStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const { allowed, permissions } = await checkStaffPermission(
    auth.role,
    "canManageOrders"
  );
  if (!allowed) {
    return NextResponse.json({ message: "Restricted" }, { status: 403 });
  }

  const showPrices = auth.role === "ADMIN" || permissions.canViewPrices;
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("Order")
    .select("*, customer:Customer!Order_customerId_fkey(name, phone), items:OrderItem(*)")
    .order("createdAt", { ascending: false })
    .limit(1000);

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  return NextResponse.json(
    (data ?? []).map((o) => {
      const cust = o.customer as { name?: string; phone?: string } | null;
      const addr = (o.shippingAddress ?? {}) as Record<string, unknown>;
      const items = (o.items ?? []) as Array<Record<string, unknown>>;
      const itemsSummary = items
        .map((it) => `${it.productName} (${it.mlSize}) x${it.qty}`)
        .join(", ");
      const addressText = [addr.line1, addr.city, addr.state, addr.pincode]
        .filter(Boolean)
        .join(", ");

      return {
        id: o.id,
        orderNo: o.orderNo,
        customerName: cust?.name ?? String(addr.recipientName ?? ""),
        customerPhone: cust?.phone ?? String(addr.phone ?? ""),
        itemsSummary,
        total: showPrices ? paiseToRupees(o.totalPaise) : null,
        orderStatus: o.orderStatus,
        paymentStatus: o.paymentStatus,
        addressText,
        createdAt: o.createdAt,
      };
    })
  );
}
