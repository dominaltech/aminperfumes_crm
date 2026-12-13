import { NextRequest, NextResponse } from "next/server";
import { requireActiveStaff } from "@/lib/server/auth";
import { checkStaffPermission, logAudit } from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export async function POST(req: NextRequest) {
  const auth = await requireActiveStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const { allowed } = await checkStaffPermission(auth.role, "canManageStock");
  if (!allowed) {
    return NextResponse.json({ message: "Restricted" }, { status: 403 });
  }

  const body = (await req.json()) as {
    variantId?: string;
    delta?: number;
    reason?: "MANUAL_ADJUST" | "CANCEL_RETURN";
    refId?: string;
    note?: string;
  };
  const deltaNum = Math.trunc(Number(body.delta));
  if (!body.variantId || !Number.isFinite(deltaNum) || deltaNum === 0) {
    return NextResponse.json(
      { message: "Valid variantId and non-zero integer delta required" },
      { status: 400 }
    );
  }

  const reason =
    body.reason === "CANCEL_RETURN" ? "CANCEL_RETURN" : "MANUAL_ADJUST";

  const sb = getSupabaseAdmin();
  const { data, error } = await sb.rpc("adjust_stock_tx", {
    p_variant_id: body.variantId,
    p_delta: deltaNum,
    p_reason: reason,
    p_ref_id: body.refId?.trim() || `CRM-${Date.now().toString().slice(-5)}`,
    p_user_id: auth.sub,
    p_note: body.note?.trim() || "Adjusted from CRM PWA",
  });

  if (error) {
    return NextResponse.json({ message: error.message }, { status: 400 });
  }
  await logAudit(auth.sub, "ADJUST_STOCK", "Variant", body.variantId, {
    delta: deltaNum,
    reason,
  });
  return NextResponse.json({ ok: true, result: data });
}
