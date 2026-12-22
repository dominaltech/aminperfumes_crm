import { NextRequest, NextResponse } from "next/server";
import {
  computeBillDiscountSummary,
  computeItemDiscountAmount,
  parseMlAmount,
} from "@/lib/format";
import { requireActiveStaff } from "@/lib/server/auth";
import { serializeBill } from "@/lib/server/bills";
import {
  getShopSettingsServer,
  logAudit,
  paiseToRupees,
  rupeesToPaise,
} from "@/lib/server/permissions";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

function isMissingRpcError(msg?: string): boolean {
  const m = (msg ?? "").toLowerCase();
  return (
    m.includes("does not exist") ||
    m.includes("could not find the function") ||
    m.includes("pgrst202")
  );
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = (await req.json()) as {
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

  if (!body.items || body.items.length === 0) {
    return NextResponse.json(
      { message: "At least one item is required in a bill" },
      { status: 400 }
    );
  }
  for (const item of body.items) {
    if (!item.variantId || !Number.isInteger(item.qty) || item.qty <= 0) {
      return NextResponse.json(
        { message: "Each bill item needs a valid variant and positive quantity" },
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

  const sb = getSupabaseAdmin();
  const variantIds = Array.from(new Set(body.items.map((i) => i.variantId)));

  const [auth, settings, existingRes, variantsRes] = await Promise.all([
    requireActiveStaff(req),
    getShopSettingsServer(),
    sb
      .from("Bill")
      .select("*, items:BillItem(*)")
      .eq("id", id)
      .maybeSingle(),
    sb
      .from("Variant")
      .select("id, productId, mlSize, sku, pricePaise, stock, product:Product(id, name, stockMode, stockMl)")
      .in("id", variantIds),
  ]);

  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  if (
    auth.role !== "ADMIN" &&
    (auth.role !== "MANAGER" || !settings.managerPermissions.canViewBills)
  ) {
    return NextResponse.json({ message: "Restricted" }, { status: 403 });
  }
  if (!existingRes.data) {
    return NextResponse.json({ message: "Bill not found" }, { status: 404 });
  }

  const showPrices =
    auth.role === "ADMIN" || settings.managerPermissions.canViewPrices;
  const canDiscount =
    auth.role === "ADMIN" || settings.managerPermissions.canApplyDiscounts;

  const existingBill = existingRes.data as Record<string, unknown>;
  const existingItems = (existingBill.items ?? []) as Array<Record<string, unknown>>;

  const variantMap = new Map(
    (variantsRes.data ?? []).map((v) => [String(v.id), v as Record<string, unknown>])
  );

  const normalizedItems = body.items.map((it) => {
    const vRow = variantMap.get(it.variantId);
    const unitPrice = paiseToRupees(Number(vRow?.pricePaise ?? 0));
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

  if (!canDiscount) {
    const prevDiscountPaise = Number(existingBill.discountPaise ?? 0);
    if (rupeesToPaise(summary.totalDiscount) !== prevDiscountPaise) {
      return NextResponse.json(
        { message: "Discounts are disabled for Managers by Admin Settings." },
        { status: 403 }
      );
    }
  }

  if (mode === "SPLIT" && showPrices) {
    const cash = Math.max(0, Number(body.cashAmount ?? 0));
    const upi = Math.max(0, Number(body.upiAmount ?? 0));
    if (Math.abs(cash + upi - summary.grandTotal) > 1) {
      return NextResponse.json(
        {
          message: `Split Cash (₹${cash}) + UPI (₹${upi}) must equal Grand Total (₹${summary.grandTotal})`,
        },
        { status: 400 }
      );
    }
  }

  const rpcRes = await sb.rpc("update_bill_tx", {
    p_bill_id: id,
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
    p_overall_discount_paise: rupeesToPaise(summary.overallDiscount),
    p_overall_discount_percent: overallPct,
    p_overall_discount_flat_paise: rupeesToPaise(overallFlat),
    p_payment_mode: mode,
    p_cash_amount_paise:
      mode === "SPLIT" && body.cashAmount != null
        ? rupeesToPaise(Math.max(0, body.cashAmount))
        : null,
    p_upi_amount_paise:
      mode === "SPLIT" && body.upiAmount != null
        ? rupeesToPaise(Math.max(0, body.upiAmount))
        : null,
    p_note: body.note?.trim() || null,
  });

  if (rpcRes.error) {
    if (!isMissingRpcError(rpcRes.error.message)) {
      return NextResponse.json(
        { message: rpcRes.error.message },
        { status: 400 }
      );
    }

    // Graceful fallback if migration 017 hasn't been executed yet
    if (!existingBill.isCancelled) {
      for (const oldIt of existingItems) {
        const vid = String(oldIt.variantId);
        const { data: vRow } = await sb
          .from("Variant")
          .select("id, productId, mlSize, stock, product:Product(id, stockMode, stockMl)")
          .eq("id", vid)
          .maybeSingle();
        if (vRow) {
          const prod = vRow.product as {
            id?: string;
            stockMode?: string;
            stockMl?: number;
          } | null;
          if (prod?.stockMode === "BOTTLES" || prod?.stockMode === "ITEMS") {
            await sb
              .from("Variant")
              .update({ stock: Number(vRow.stock ?? 0) + Number(oldIt.qty ?? 0) })
              .eq("id", vid);
          } else if (prod?.id) {
            const restoreMl =
              parseMlAmount(String(oldIt.mlSize)) * Number(oldIt.qty ?? 0);
            await sb
              .from("Product")
              .update({ stockMl: Number(prod.stockMl ?? 0) + restoreMl })
              .eq("id", prod.id);
          }
        }
      }
    }

    await sb.from("BillItem").delete().eq("billId", id);

    for (const it of normalizedItems) {
      const { data: vRow } = await sb
        .from("Variant")
        .select("id, productId, mlSize, sku, pricePaise, stock, product:Product(id, name, stockMode, stockMl)")
        .eq("id", it.variantId)
        .single();
      const prod = vRow?.product as {
        id?: string;
        name?: string;
        stockMode?: string;
        stockMl?: number;
      } | null;
      if (!vRow || !prod?.id) {
        return NextResponse.json(
          { message: "One or more bill items are unavailable" },
          { status: 400 }
        );
      }

      if (!existingBill.isCancelled) {
        if (prod.stockMode === "BOTTLES" || prod.stockMode === "ITEMS") {
          const nextStock = Number(vRow.stock ?? 0) - it.qty;
          if (nextStock < 0) {
            return NextResponse.json(
              { message: `Insufficient stock for ${prod.name}` },
              { status: 400 }
            );
          }
          await sb
            .from("Variant")
            .update({ stock: nextStock })
            .eq("id", vRow.id);
        } else {
          const needMl = parseMlAmount(String(vRow.mlSize)) * it.qty;
          const nextMl = Number(prod.stockMl ?? 0) - needMl;
          if (nextMl < 0) {
            return NextResponse.json(
              { message: `Insufficient ML stock for ${prod.name}` },
              { status: 400 }
            );
          }
          await sb
            .from("Product")
            .update({ stockMl: nextMl })
            .eq("id", prod.id);
        }
      }

      await sb.from("BillItem").insert({
        billId: id,
        variantId: vRow.id,
        productName: prod.name ?? "Perfume",
        mlSize: vRow.mlSize,
        sku: vRow.sku,
        qty: it.qty,
        unitPricePaise: vRow.pricePaise,
        discountPaise: it.discountPaise,
        discountPercent: it.discountPercent,
        discountFlatPaise: it.discountFlatPaise,
      });
    }

    let customerId: string | null = null;
    if (cleanDigits.length === 10) {
      const { data: cust } = await sb
        .from("Customer")
        .upsert(
          {
            name: body.customerName?.trim() || "Walk-in Guest",
            phone: cleanDigits,
          },
          { onConflict: "phone" }
        )
        .select("id")
        .single();
      customerId = cust?.id ?? null;
    }

    await sb
      .from("Bill")
      .update({
        customerId,
        customerName: body.customerName?.trim() || "Walk-in Guest",
        customerPhone: cleanDigits.length === 10 ? cleanDigits : "Walk-in",
        subtotalPaise: rupeesToPaise(summary.subtotal),
        discountPaise: rupeesToPaise(summary.totalDiscount),
        overallDiscountPaise: rupeesToPaise(summary.overallDiscount),
        overallDiscountPercent: overallPct,
        overallDiscountFlatPaise: rupeesToPaise(overallFlat),
        totalPaise: rupeesToPaise(summary.grandTotal),
        paymentMode: mode,
        cashAmountPaise:
          mode === "SPLIT" && body.cashAmount != null
            ? rupeesToPaise(Math.max(0, body.cashAmount))
            : null,
        upiAmountPaise:
          mode === "SPLIT" && body.upiAmount != null
            ? rupeesToPaise(Math.max(0, body.upiAmount))
            : null,
        note: body.note?.trim() || null,
      })
      .eq("id", id);
  }

  const [{ data: updatedRow }] = await Promise.all([
    sb
      .from("Bill")
      .select("*, createdBy:User(name), items:BillItem(*)")
      .eq("id", id)
      .single(),
    logAudit(auth.sub, "UPDATE_BILL", "Bill", id),
  ]);

  return NextResponse.json(
    serializeBill((updatedRow ?? {}) as Record<string, unknown>, showPrices)
  );
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const [auth, settings] = await Promise.all([
    requireActiveStaff(req),
    getShopSettingsServer(),
  ]);

  if (!auth) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  if (
    auth.role !== "ADMIN" &&
    (auth.role !== "MANAGER" || !settings.managerPermissions.canViewBills)
  ) {
    return NextResponse.json({ message: "Restricted" }, { status: 403 });
  }

  const sb = getSupabaseAdmin();
  const { error: rpcErr } = await sb.rpc("delete_bill_tx", {
    p_bill_id: id,
    p_user_id: auth.sub,
  });

  if (rpcErr) {
    if (!isMissingRpcError(rpcErr.message)) {
      return NextResponse.json({ message: rpcErr.message }, { status: 400 });
    }

    // Fallback: restore stock via cancel_bill_tx if still active, then remove Bill row
    const { data: existing } = await sb
      .from("Bill")
      .select("id, isCancelled")
      .eq("id", id)
      .maybeSingle();
    if (!existing) {
      return NextResponse.json({ message: "Bill not found" }, { status: 404 });
    }
    if (!existing.isCancelled) {
      const { error: cancelErr } = await sb.rpc("cancel_bill_tx", {
        p_bill_id: id,
        p_user_id: auth.sub,
      });
      if (cancelErr) {
        return NextResponse.json(
          { message: cancelErr.message },
          { status: 400 }
        );
      }
    }
    const { error: delErr } = await sb.from("Bill").delete().eq("id", id);
    if (delErr) {
      return NextResponse.json({ message: delErr.message }, { status: 400 });
    }
  }

  await logAudit(auth.sub, "DELETE_BILL", "Bill", id);
  return NextResponse.json({ ok: true, id });
}

