export function formatINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "Hidden";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateIST(isoOrLabel: string): string {
  const date = new Date(isoOrLabel);
  if (Number.isNaN(date.getTime())) return isoOrLabel;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function parseMlAmount(mlSize: string | undefined | null): number {
  const match = String(mlSize ?? "").match(/(\d+)/);
  if (!match) return 1;
  return Math.max(1, parseInt(match[1], 10));
}

export function toTitleCaseName(input: string): string {
  return input.replace(/(^|\s)([a-z])/g, (_, space: string, ch: string) => {
    return `${space}${ch.toUpperCase()}`;
  });
}

export function formatVolumeMl(ml: number | undefined | null): string {
  const val = Math.max(0, Math.round(ml ?? 0));
  if (val >= 1000) {
    const liters = (val / 1000).toFixed(2).replace(/\.?0+$/, "");
    return `${val} ml (${liters} L)`;
  }
  return `${val} ml`;
}

export interface DiscountableLineItem {
  unitPrice: number | null;
  qty: number;
  discountPercent?: number;
  discountFlat?: number;
  discountAmount?: number;
}

export function computeItemDiscountAmount(item: DiscountableLineItem): number {
  const gross = Math.max(0, (item.unitPrice ?? 0) * item.qty);
  if (gross <= 0) return 0;
  const pct = Math.min(100, Math.max(0, Number(item.discountPercent ?? 0) || 0));
  const flat = Math.max(0, Number(item.discountFlat ?? 0) || 0);
  if (pct > 0 || flat > 0) {
    return Math.min(gross, Math.round((gross * pct) / 100 + flat));
  }
  return Math.min(
    gross,
    Math.max(0, Math.round(Number(item.discountAmount ?? 0) || 0))
  );
}

export function computeBillDiscountSummary(
  items: DiscountableLineItem[],
  overallPercent: number,
  overallFlat: number
) {
  const subtotal = items.reduce(
    (s, it) => s + Math.max(0, (it.unitPrice ?? 0) * it.qty),
    0
  );
  const itemDiscountTotal = items.reduce(
    (s, it) => s + computeItemDiscountAmount(it),
    0
  );
  const afterItems = Math.max(0, subtotal - itemDiscountTotal);
  const pct = Math.min(100, Math.max(0, Number(overallPercent) || 0));
  const flat = Math.max(0, Number(overallFlat) || 0);
  const overallDiscount = Math.min(
    afterItems,
    Math.round((afterItems * pct) / 100 + flat)
  );
  const totalDiscount = itemDiscountTotal + overallDiscount;
  const grandTotal = Math.max(0, subtotal - totalDiscount);
  return {
    subtotal,
    itemDiscountTotal,
    afterItems,
    overallDiscount,
    totalDiscount,
    grandTotal,
  };
}
