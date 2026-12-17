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
    productId?: string;
    amountMl?: number;
    mode?: "SET" | "DELTA";
    variantId?: string;
    amount?: number;
    delta?: number;
    reason?: "MANUAL_ADJUST" | "CANCEL_RETURN";
    refId?: string;
    note?: string;
  };

  const sb = getSupabaseAdmin();

  // Shared-ML Pool Adjustment mode (per product total ml)
  if (body.productId) {
    const amountMl = Math.trunc(Number(body.amountMl));
    if (!Number.isFinite(amountMl)) {
      return NextResponse.json(
        { message: "Enter a valid ML quantity" },
        { status: 400 }
      );
    }
    const mode = body.mode === "DELTA" ? "DELTA" : "SET";
    const { data, error } = await sb.rpc("adjust_product_ml_stock_tx", {
      p_product_id: body.productId,
      p_amount_ml: amountMl,
      p_mode: mode,
      p_user_id: auth.sub,
      p_note: body.note?.trim() || "Inventory ML updated",
    });
    if (error) {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }
    await logAudit(auth.sub, "ADJUST_STOCK", "Product", body.productId, {
      amountMl,
      mode,
    });
    return NextResponse.json({ ok: true, result: data });
  }

  // Per-Bottle Piece Adjustment mode (Perfumes)
  if (body.variantId && body.amount !== undefined) {
    const amount = Math.trunc(Number(body.amount));
    const mode = body.mode === "DELTA" ? "DELTA" : "SET";
    if (
      !Number.isFinite(amount) ||
      (mode === "DELTA" && amount === 0) ||
      (mode === "SET" && amount < 0)
    ) {
      return NextResponse.json(
        { message: "Enter a valid bottle quantity" },
        { status: 400 }
      );
    }
    const { data, error } = await sb.rpc("adjust_bottle_stock_tx", {
      p_variant_id: body.variantId,
      p_amount: amount,
      p_mode: mode,
      p_user_id: auth.sub,
      p_note: body.note?.trim() || "Bottle quantity updated",
    });
    if (error) {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }
    await logAudit(auth.sub, "ADJUST_STOCK", "Variant", body.variantId, {
      amount,
      mode,
    });
    return NextResponse.json({ ok: true, result: data });
  }

  // Fallback compatibility for direct variant adjustment
  const deltaNum = Math.trunc(Number(body.delta));
  if (!body.variantId || !Number.isFinite(deltaNum) || deltaNum === 0) {
    return NextResponse.json(
      { message: "Valid productId/amountMl or variantId/delta required" },
      { status: 400 }
    );
  }

  const reason =
    body.reason === "CANCEL_RETURN" ? "CANCEL_RETURN" : "MANUAL_ADJUST";

  const { data, error } = await sb.rpc("adjust_stock_tx", {
    p_variant_id: body.variantId,
    p_delta: deltaNum,
    p_reason: reason,
    p_ref_id: body.refId?.trim() || `CRM-${Date.now().toString().slice(-5)}`,
    p_user_id: auth.sub,
    p_note: body.note?.trim() || "Adjusted from CRM",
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
