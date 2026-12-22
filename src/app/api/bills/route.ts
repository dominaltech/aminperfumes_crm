import { NextRequest, NextResponse } from "next/server";
import { computeBillDiscountSummary, computeItemDiscountAmount } from "@/lib/format";
import { requireActiveStaff } from "@/lib/server/auth";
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
  const mappedItems = items.map((it) => ({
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
    discountPercent: showPrices ? Number(it.discountPercent ?? 0) : 0,
    discountFlat: showPrices
      ? paiseToRupees(Number(it.discountFlatPaise ?? 0))
      : 0,
    discountAmount: showPrices
      ? paiseToRupees(Number(it.discountPaise ?? 0))
      : 0,
  }));
  const itemDiscountSum = showPrices
    ? mappedItems.reduce((s, it) => s + Number(it.discountAmount ?? 0), 0)
    : 0;
  const totalDiscountRupees = showPrices
    ? paiseToRupees(Number(b.discountPaise ?? 0))
    : 0;
  const overallDisc =
    showPrices && b.overallDiscountPaise != null
      ? paiseToRupees(Number(b.overallDiscountPaise))
      : Math.max(0, totalDiscountRupees - itemDiscountSum);

  return {
    id: b.id,
    billNo: b.billNo,
    idempotencyKey: b.idempotencyKey,
    customerName: b.customerName,
    customerPhone: b.customerPhone,
    items: mappedItems,
    subtotal: showPrices ? paiseToRupees(Number(b.subtotalPaise ?? 0)) : null,
    discount: showPrices ? totalDiscountRupees : null,
    overallDiscount: showPrices ? overallDisc : null,
    overallDiscountPercent:
      showPrices && b.overallDiscountPercent != null
        ? Number(b.overallDiscountPercent)
        : 0,
    overallDiscountFlat:
      showPrices && b.overallDiscountFlatPaise != null
        ? paiseToRupees(Number(b.overallDiscountFlatPaise))
        : 0,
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
    note: b.note ?? null,
    createdBy: creator?.name ?? "Staff",
    createdById: b.createdById,
    status: b.isCancelled ? "CANCELLED" : "ACTIVE",
    syncStatus: "SYNCED",
    createdAt: b.createdAt,
  };
}

export async function GET(req: NextRequest) {
  const auth = await requireActiveStaff(req);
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
    .limit(2000);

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
  const auth = await requireActiveStaff(req);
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
    idempotencyKey?: string;
    customerName?: string;
    customerPhone?: string;
    discount?: number;
    overallDiscount?: number;
    overallDiscountPercent?: number;
    overallDiscountFlat?: number;
    paymentMode?: "CASH" | "UPI" | "CARD" | "SPLIT";
    cashAmount?: number;
    upiAmount?: number;
    note?: string;
    items?: Array<{
      variantId: string;
      qty: number;
      discountPercent?: number;
      discountFlat?: number;
      discountAmount?: number;
    }>;
  };

  if (!body.idempotencyKey?.trim() || !body.items || body.items.length === 0) {
    return NextResponse.json(
      { message: "idempotencyKey and bill items are required" },
      { status: 400 }
    );
  }

  for (const item of body.items) {
    if (!item.variantId || !Number.isInteger(item.qty) || item.qty <= 0) {
      return NextResponse.json(
        { message: "Each bill item requires a valid variant and positive integer qty" },
        { status: 400 }
      );
    }
  }

  const rawPhone = (body.customerPhone ?? "").trim();
  const cleanDigits = rawPhone.replace(/\D/g, "");
  if (rawPhone && rawPhone.toLowerCase() !== "walk-in" && cleanDigits.length !== 10) {
    return NextResponse.json(
      { message: "Enter a valid 10-digit mobile number or leave blank for Walk-in" },
      { status: 400 }
    );
  }

  const validModes = ["CASH", "UPI", "CARD", "SPLIT"];
  const mode = body.paymentMode ?? "UPI";
  if (!validModes.includes(mode)) {
    return NextResponse.json({ message: "Invalid payment mode" }, { status: 400 });
  }

  const hasAnyItemDiscount = body.items.some(
    (it) =>
      (Number(it.discountPercent ?? 0) || 0) > 0 ||
      (Number(it.discountFlat ?? 0) || 0) > 0 ||
      (Number(it.discountAmount ?? 0) || 0) > 0
  );
  const requestedDiscount =
    Math.max(0, Number(body.discount ?? 0)) +
    Math.max(0, Number(body.overallDiscount ?? 0)) +
    Math.max(0, Number(body.overallDiscountPercent ?? 0)) +
    Math.max(0, Number(body.overallDiscountFlat ?? 0));

  if (requestedDiscount > 0 || hasAnyItemDiscount) {
    if (auth.role === "MANAGER" && !settings.managerPermissions.canApplyDiscounts) {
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

  const variantIds = body.items.map((i) => i.variantId);
  const { data: vRows } = await sb
    .from("Variant")
    .select("id, pricePaise")
    .in("id", variantIds);
  const priceMap = new Map(
    (vRows ?? []).map((v) => [v.id, paiseToRupees(Number(v.pricePaise))])
  );

  const normalizedItems = body.items.map((it) => {
    const unitPrice = priceMap.get(it.variantId) ?? 0;
    const discountPercent = Math.min(
      100,
      Math.max(0, Number(it.discountPercent ?? 0) || 0)
    );
    const discountFlat = Math.max(0, Number(it.discountFlat ?? 0) || 0);
    const discountRupees = computeItemDiscountAmount({
      unitPrice,
      qty: it.qty,
      discountPercent,
      discountFlat,
      discountAmount: it.discountAmount,
    });
    return {
      variantId: it.variantId,
      qty: it.qty,
      discountPercent,
      discountFlat,
      discountAmount: discountRupees,
      discountPaise: rupeesToPaise(discountRupees),
      discountFlatPaise: rupeesToPaise(discountFlat),
      unitPrice,
    };
  });

  const hasStructuredOverall =
    body.overallDiscountPercent != null || body.overallDiscountFlat != null;
  const overallPct = Math.min(
    100,
    Math.max(0, Number(body.overallDiscountPercent ?? 0) || 0)
  );
  const overallFlat = hasStructuredOverall
    ? Math.max(0, Number(body.overallDiscountFlat ?? 0) || 0)
    : Math.max(
        0,
        body.overallDiscount != null
          ? Number(body.overallDiscount) || 0
          : (Number(body.discount ?? 0) || 0) -
              normalizedItems.reduce((s, x) => s + x.discountAmount, 0)
      );

  const summary = computeBillDiscountSummary(
    normalizedItems,
    overallPct,
    overallFlat
  );

  if (mode === "SPLIT") {
    const cash = Math.max(0, Number(body.cashAmount ?? 0));
    const upi = Math.max(0, Number(body.upiAmount ?? 0));
    if (showPrices) {
      const expectedTotal = summary.grandTotal;
      if (Math.abs(cash + upi - expectedTotal) > 1) {
        return NextResponse.json(
          {
            message: `Split Cash (₹${cash}) + UPI (₹${upi}) must equal Grand Total (₹${expectedTotal})`,
          },
          { status: 400 }
        );
      }
    }
  }

  const { data: billId, error: rpcErr } = await sb.rpc(
    "create_offline_bill_tx",
    {
      p_idempotency_key: body.idempotencyKey.trim(),
      p_user_id: auth.sub,
      p_customer_name: body.customerName?.trim() || "Walk-in Guest",
      p_customer_phone: cleanDigits.length === 10 ? cleanDigits : "Walk-in",
      p_items: normalizedItems.map((it) => ({
        variantId: it.variantId,
        qty: it.qty,
        discountPaise: it.discountPaise,
        discountPercent: it.discountPercent,
        discountFlatPaise: it.discountFlatPaise,
      })),
      p_discount_paise: rupeesToPaise(summary.totalDiscount),
      p_payment_mode: mode,
      p_cash_amount_paise:
        mode === "SPLIT" && body.cashAmount != null
          ? rupeesToPaise(Math.max(0, body.cashAmount))
          : null,
      p_upi_amount_paise:
        mode === "SPLIT" && body.upiAmount != null
          ? rupeesToPaise(Math.max(0, body.upiAmount))
          : null,
    }
  );

  if (rpcErr || !billId) {
    return NextResponse.json(
      { message: rpcErr?.message || "Failed to create bill" },
      { status: 400 }
    );
  }

  const billPatch: Record<string, unknown> = {};
  if (body.note?.trim()) billPatch.note = body.note.trim();
  if (overallPct > 0 || overallFlat > 0 || summary.overallDiscount > 0) {
    billPatch.overallDiscountPaise = rupeesToPaise(summary.overallDiscount);
    billPatch.overallDiscountPercent = overallPct;
    billPatch.overallDiscountFlatPaise = rupeesToPaise(overallFlat);
  }
  if (Object.keys(billPatch).length > 0) {
    await sb
      .from("Bill")
      .update(billPatch)
      .eq("id", billId)
      .then(() => undefined, () => undefined);
  }

  const { data: billRow } = await sb
    .from("Bill")
    .select("*, createdBy:User(name), items:BillItem(*)")
    .eq("id", billId)
    .single();

  await logAudit(auth.sub, "CREATE_BILL", "Bill", String(billId));
  return NextResponse.json(
    serializeBill((billRow ?? {}) as Record<string, unknown>, showPrices),
    { status: 201 }
  );
}
