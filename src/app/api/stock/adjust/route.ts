import { NextRequest, NextResponse } from "next/server";
import { getAuthStaff } from "@/lib/server/auth";
import { checkStaffPermission, logAudit } from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export async function POST(req: NextRequest) {
  const auth = getAuthStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const { allowed } = await checkStaffPermission(auth.role, "canManageStock");
  if (!allowed) {
    return NextResponse.json({ message: "Restricted" }, { status: 403 });
  }

  const body = (await req.json()) as {
    variantId: string;
    delta: number;
    note?: string;
  };
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.rpc("adjust_stock_tx", {
    p_variant_id: body.variantId,
    p_delta: Number(body.delta),
    p_reason: "MANUAL_ADJUST",
    p_ref_id: `CRM-${Date.now().toString().slice(-5)}`,
    p_user_id: auth.sub,
    p_note: body.note?.trim() || "Adjusted from CRM PWA",
  });

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 400 });
  }
  await logAudit(auth.sub, "ADJUST_STOCK", "Variant", body.variantId, {
    delta: body.delta,
  });
  return NextResponse.json({ ok: true, result: data });
}

