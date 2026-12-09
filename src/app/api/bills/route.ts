import { NextRequest, NextResponse } from "next/server";
import { getAuthStaff } from "@/lib/server/auth";
import {
  checkStaffPermission,
  getShopSettingsServer,
  logAudit,
  paiseToRupees,
  rupeesToPaise,
} from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

function serializeBill(b: Record<string, unknown>, showPrices: boolean) {
  const creator = b.createdBy as { name?: string } | null;
  const items = (b.items ?? []) as Array<Record<string, unknown>>;
  return {
    id: b.id,
    billNo: b.billNo,
    idempotencyKey: b.idempotencyKey,
    customerName: b.customerName,
    customerPhone: b.customerPhone,
    items: items.map((it) => ({
      productId: "",
      variantId: it.variantId,
      productName: it.productName,
      mlSize: it.mlSize,
      sku: it.sku,
      qty: it.qty,
      maxStock: 999,
      unitPrice: showPrices
        ? paiseToRupees(Number(it.unitPricePaise ?? 0))
        : null,
    })),
    subtotal: showPrices ? paiseToRupees(Number(b.subtotalPaise ?? 0)) : null,
    discount: showPrices ? paiseToRupees(Number(b.discountPaise ?? 0)) : null,
    total: showPrices ? paiseToRupees(Number(b.totalPaise ?? 0)) : null,
    paymentMode: b.paymentMode,
    cashAmount:
      showPrices && b.cashAmountPaise != null
        ? paiseToRupees(Number(b.cashAmountPaise))
        : null,
    upiAmount:
      showPrices && b.upiAmountPaise != null
        ? paiseToRupees(Number(b.upiAmountPaise))
        : null,
    createdBy: creator?.name ?? "Staff",
    createdById: b.createdById,
    status: b.isCancelled ? "CANCELLED" : "ACTIVE",
    syncStatus: "SYNCED",
    createdAt: b.createdAt,
  };
}

export async function GET(req: NextRequest) {
  const auth = getAuthStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const { allowed, permissions } = await checkStaffPermission(
    auth.role,
    "canViewBills"
  );
  if (!allowed && auth.role !== "HELPER") {
    return NextResponse.json({ message: "Restricted" }, { status: 403 });
  }

  const showPrices = auth.role === "ADMIN" || permissions.canViewPrices;
  const sb = getSupabaseAdmin();
  let query = sb
    .from("Bill")
    .select("*, createdBy:User(name), items:BillItem(*)")
    .order("createdAt", { ascending: false })
    .limit(200);

  if (auth.role === "HELPER") {
    query = query.eq("createdById", auth.sub);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  return NextResponse.json(
    (data ?? []).map((b) =>
      serializeBill(b as Record<string, unknown>, showPrices)
    )
  );
}

export async function POST(req: NextRequest) {
  const auth = getAuthStaff(req);
  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const settings = await getShopSettingsServer();
  let showPrices = true;

  if (auth.role === "MANAGER") {
    const { allowed, permissions } = await checkStaffPermission(
      auth.role,
      "canViewBills"
    );
    if (!allowed) {
      return NextResponse.json({ message: "Restricted" }, { status: 403 });
    }
    showPrices = permissions.canViewPrices;
  }

  const body = (await req.json()) as {
    idempotencyKey: string;
    customerName: string;
    customerPhone: string;
    discount?: number;
    paymentMode: "CASH" | "UPI" | "CARD" | "SPLIT";
    cashAmount?: number;
    upiAmount?: number;
    items: Array<{ variantId: string; qty: number }>;
  };

  if (!body.idempotencyKey || !body.items || body.items.length === 0) {
    return NextResponse.json(
      { message: "idempotencyKey and items are required" },
      { status: 400 }
    );
  }

  if ((body.discount ?? 0) > 0) {
    if (
      auth.role === "MANAGER" &&
      !settings.managerPermissions.canApplyDiscounts
    ) {
      return NextResponse.json(
        { message: "Discounts are disabled for Managers by Admin Settings." },
        { status: 403 }
      );
    }
    if (auth.role === "HELPER" && !settings.helperCanDiscount) {
      return NextResponse.json(
        { message: "Discounts are disabled for Helpers." },
        { status: 403 }
      );
    }
  }

  const sb = getSupabaseAdmin();
  const { data: billId, error: rpcErr } = await sb.rpc(
    "create_offline_bill_tx",
    {
      p_idempotency_key: body.idempotencyKey,
      p_user_id: auth.sub,
      p_customer_name: body.customerName || "Walk-in Guest",
      p_customer_phone: body.customerPhone || "Walk-in",
      p_items: body.items,
      p_discount_paise: rupeesToPaise(body.discount ?? 0),
      p_payment_mode: body.paymentMode,
      p_cash_amount_paise:
        body.cashAmount != null ? rupeesToPaise(body.cashAmount) : null,
      p_upi_amount_paise:
        body.upiAmount != null ? rupeesToPaise(body.upiAmount) : null,
    }
  );

  if (rpcErr || !billId) {
    return NextResponse.json(
      { message: rpcErr?.message || "Failed to create bill" },
      { status: 400 }
    );
  }

  const { data: billRow } = await sb
    .from("Bill")
    .select("*, createdBy:User(name), items:BillItem(*)")
    .eq("id", billId)
    .single();

  await logAudit(auth.sub, "CREATE_BILL", "Bill", String(billId));
  return NextResponse.json(
    serializeBill((billRow ?? {}) as Record<string, unknown>, showPrices)
  );
}

