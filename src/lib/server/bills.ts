import { paiseToRupees } from "@/lib/server/permissions";

export function serializeBill(b: Record<string, unknown>, showPrices: boolean) {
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

