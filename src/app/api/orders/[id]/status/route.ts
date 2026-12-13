import { NextRequest, NextResponse } from "next/server";
import { requireActiveStaff } from "@/lib/server/auth";
import { checkStaffPermission, logAudit } from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

const VALID_STATUSES = [
  "PLACED",
  "CONFIRMED",
  "PACKED",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
];

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireActiveStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const { allowed } = await checkStaffPermission(auth.role, "canManageOrders");
  if (!allowed) {
    return NextResponse.json({ message: "Restricted" }, { status: 403 });
  }

  const { id } = await context.params;
  const { status } = (await req.json()) as { status?: string };
  if (!status || !VALID_STATUSES.includes(status)) {
    return NextResponse.json({ message: "Valid order status required" }, { status: 400 });
  }

  const sb = getSupabaseAdmin();
  const { error } = await sb.rpc("update_order_status_tx", {
    p_order_id: id,
    p_next_status: status,
    p_user_id: auth.sub,
    p_mark_refunded: false,
  });
  if (error) {
    return NextResponse.json({ message: error.message }, { status: 400 });
  }

  await logAudit(auth.sub, "UPDATE_ORDER_STATUS", "Order", id, { status });
  return NextResponse.json({ ok: true });
}
