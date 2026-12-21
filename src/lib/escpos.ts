import { computeItemDiscountAmount, formatDateIST } from "./format";
import { OfflineBillRecord, ShopSettings } from "./types";

function toAscii(str: string): string {
  return String(str ?? "")
    .replace(/₹/g, "Rs.")
    .replace(/[–—]/g, "-")
    .replace(/[•·]/g, ".")
    .replace(/×/g, "x")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatReceiptPhone(phone: string | null | undefined): string {
  const parts = String(phone || "7020754990")
    .split(/[/,|]+/)
    .map((p) => p.trim())
    .filter((p) => p && !p.replace(/\D/g, "").startsWith("9850"));
  return parts.length > 0 ? parts.join(" / ") : "7020754990";
}

export function formatThermalINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "Hidden";
  return `Rs.${Math.round(amount).toLocaleString("en-IN")}`;
}

export function wrapThermalText(text: string, width: number): string[] {
  const clean = toAscii(text);
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    if (word.length > width) {
      if (current) {
        lines.push(current);
        current = "";
      }
      for (let i = 0; i < word.length; i += width) {
        lines.push(word.slice(i, i + width));
      }
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= width) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function formatThermalTwoCol(
  left: string,
  right: string,
  width: number
): string[] {
  const l = toAscii(left);
  const r = toAscii(right);
  const maxLeft = Math.max(8, width - r.length - 1);

  if (l.length <= maxLeft) {
    const spaces = Math.max(1, width - l.length - r.length);
    return [`${l}${" ".repeat(spaces)}${r}`];
  }

  const wrapped = wrapThermalText(l, width);
  const lastIdx = wrapped.length - 1;
  if (wrapped[lastIdx].length + 1 + r.length <= width) {
    const spaces = width - wrapped[lastIdx].length - r.length;
    wrapped[lastIdx] = `${wrapped[lastIdx]}${" ".repeat(spaces)}${r}`;
  } else {
    wrapped.push(`${" ".repeat(Math.max(0, width - r.length))}${r}`);
  }
  return wrapped;
}

function bytesToBase64(bytes: number[]): string {
  const chunk = new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < chunk.length; i++) {
    binary += String.fromCharCode(chunk[i]);
  }
  return typeof btoa === "function"
    ? btoa(binary)
    : Buffer.from(chunk).toString("base64");
}

function pushText(buf: number[], text: string) {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    buf.push(code >= 32 && code <= 126 ? code : 32);
  }
  buf.push(0x0a); // LF
}

export function buildReceiptEscPosBase64(
  bill: OfflineBillRecord,
  settings: ShopSettings,
  options: {
    paperWidth: "58mm" | "80mm";
    showPrices: boolean;
    openDrawer?: boolean;
  }
): string {
  const cols = options.paperWidth === "58mm" ? 32 : 48;
  const divider = "-".repeat(cols);
  const b: number[] = [];

  // Initialize printer immediately with zero top whitespace
  b.push(0x1b, 0x40);

  // Center + Bold + Double Size Shop Name
  b.push(0x1b, 0x61, 0x01); // center
  b.push(0x1b, 0x45, 0x01); // bold on
  b.push(0x1d, 0x21, 0x11); // 2x width & height
  for (const line of wrapThermalText(
    settings.shopName.toUpperCase(),
    Math.floor(cols / 2)
  )) {
    pushText(b, line);
  }

  // Normal size, centered tagline, address & phone (NO GSTIN)
  b.push(0x1d, 0x21, 0x00);
  b.push(0x1b, 0x45, 0x00);
  pushText(b, "The Scent of Trust");
  for (const line of wrapThermalText(settings.address, cols)) {
    pushText(b, line);
  }
  for (const line of wrapThermalText(`Ph: ${formatReceiptPhone(settings.phone)}`, cols)) {
    pushText(b, line);
  }

  // Left align receipt metadata (NO Staff name)
  b.push(0x1b, 0x61, 0x00);
  pushText(b, divider);
  for (const line of wrapThermalText(`Bill No : ${bill.billNo}`, cols)) {
    pushText(b, line);
  }
  for (const line of wrapThermalText(
    `Date    : ${formatDateIST(bill.createdAt)}`,
    cols
  )) {
    pushText(b, line);
  }
  for (const line of wrapThermalText(`Customer: ${bill.customerName}`, cols)) {
    pushText(b, line);
  }
  if (bill.customerPhone && bill.customerPhone !== "Walk-in") {
    pushText(b, `Phone   : ${toAscii(bill.customerPhone)}`);
  }
  if (bill.note) {
    for (const line of wrapThermalText(`Note    : ${bill.note}`, cols)) {
      pushText(b, line);
    }
  }
  pushText(b, divider);

  // Items
  for (const item of bill.items) {
    for (const line of wrapThermalText(
      `${item.productName} (${item.mlSize})`,
      cols
    )) {
      pushText(b, line);
    }
    if (options.showPrices) {
      const unitStr = formatThermalINR(item.unitPrice);
      const totalStr = formatThermalINR((item.unitPrice ?? 0) * item.qty);
      for (const row of formatThermalTwoCol(
        `  ${item.qty} x ${unitStr}`,
        totalStr,
        cols
      )) {
        pushText(b, row);
      }
      const itemDisc = computeItemDiscountAmount(item);
      if (itemDisc > 0) {
        const discLabel =
          (item.discountPercent ?? 0) > 0
            ? `  Item Disc (${item.discountPercent}%)`
            : "  Item Disc";
        for (const row of formatThermalTwoCol(
          discLabel,
          `-${formatThermalINR(itemDisc)}`,
          cols
        )) {
          pushText(b, row);
        }
      }
    } else {
      pushText(b, `  Qty: ${item.qty}`);
    }
  }
  pushText(b, divider);

  // Totals
  if (options.showPrices) {
    for (const row of formatThermalTwoCol(
      "Subtotal",
      formatThermalINR(bill.subtotal),
      cols
    )) {
      pushText(b, row);
    }
    const itemDiscTotal = bill.items.reduce(
      (s, it) => s + computeItemDiscountAmount(it),
      0
    );
    const totalDisc = bill.discount ?? 0;
    const overallDisc =
      bill.overallDiscount != null
        ? bill.overallDiscount
        : Math.max(0, totalDisc - itemDiscTotal);
    if (itemDiscTotal > 0) {
      for (const row of formatThermalTwoCol(
        "Item Discounts",
        `-${formatThermalINR(itemDiscTotal)}`,
        cols
      )) {
        pushText(b, row);
      }
    }
    if (overallDisc > 0) {
      for (const row of formatThermalTwoCol(
        itemDiscTotal > 0 ? "Overall Discount" : "Discount",
        `-${formatThermalINR(overallDisc)}`,
        cols
      )) {
        pushText(b, row);
      }
    }
    b.push(0x1b, 0x45, 0x01); // bold on
    for (const row of formatThermalTwoCol(
      `TOTAL (${bill.paymentMode})`,
      formatThermalINR(bill.total),
      cols
    )) {
      pushText(b, row);
    }
    b.push(0x1b, 0x45, 0x00); // bold off
    if (bill.paymentMode === "SPLIT") {
      for (const line of wrapThermalText(
        `Cash: ${formatThermalINR(bill.cashAmount)} | UPI: ${formatThermalINR(
          bill.upiAmount
        )}`,
        cols
      )) {
        pushText(b, line);
      }
    }
  } else {
    b.push(0x1b, 0x61, 0x01);
    pushText(b, `Payment Mode: ${bill.paymentMode}`);
    b.push(0x1b, 0x61, 0x00);
  }

  pushText(b, divider);
  b.push(0x1b, 0x61, 0x01);
  for (const line of wrapThermalText(settings.invoiceFooter, cols)) {
    pushText(b, line);
  }

  // Left: Website | Right: Instagram cleanly on one line
  b.push(0x1b, 0x61, 0x00);
  const socialRows =
    cols >= 40
      ? formatThermalTwoCol("Web: aminperfumes.in", "IG: @aminperfumesin", cols)
      : formatThermalTwoCol("aminperfumes.in", "@aminperfumesin", cols);
  for (const r of socialRows) {
    pushText(b, r);
  }

  // Minimal bottom feed (2 lines) + Partial Cut (GS V 66 3)
  b.push(0x0a, 0x0a);
  b.push(0x1d, 0x56, 0x42, 0x03);

  if (options.openDrawer) {
    b.push(0x1b, 0x70, 0x00, 0x19, 0xfa);
  }

  return bytesToBase64(b);
}

export function buildTestPrintEscPosBase64(
  settings: ShopSettings,
  paperWidth: "58mm" | "80mm"
): string {
  const cols = paperWidth === "58mm" ? 32 : 48;
  const divider = "=".repeat(cols);
  const b: number[] = [0x1b, 0x40];
  b.push(0x1b, 0x61, 0x01, 0x1b, 0x45, 0x01);
  pushText(b, toAscii(settings.shopName).toUpperCase());
  b.push(0x1b, 0x45, 0x00);
  pushText(b, "The Scent of Trust");
  pushText(b, `PERIPERI BT-802 (${paperWidth} / ${cols} COLS)`);
  b.push(0x1b, 0x61, 0x00);
  pushText(b, divider);
  for (const r of formatThermalTwoCol("Printer Mode", "ESC/POS Receipt", cols)) {
    pushText(b, r);
  }
  for (const r of formatThermalTwoCol("Sample 6ml Attar", "Rs.650", cols)) {
    pushText(b, r);
  }
  for (const r of formatThermalTwoCol("TOTAL (UPI)", "Rs.650", cols)) {
    pushText(b, r);
  }
  pushText(b, divider);
  for (const r of cols >= 40
    ? formatThermalTwoCol("Web: aminperfumes.in", "IG: @aminperfumesin", cols)
    : formatThermalTwoCol("aminperfumes.in", "@aminperfumesin", cols)) {
    pushText(b, r);
  }
  b.push(0x0a, 0x0a, 0x1d, 0x56, 0x42, 0x03);
  return bytesToBase64(b);
}

export function buildRawBtUri(base64EscPos: string): string {
  return `rawbt:base64,${base64EscPos}`;
}

export function buildPlainReceiptText(
  bill: OfflineBillRecord,
  settings: ShopSettings,
  paperWidth: "58mm" | "80mm",
  showPrices: boolean
): string {
  const cols = paperWidth === "58mm" ? 32 : 48;
  const divider = "-".repeat(cols);
  const lines: string[] = [];

  for (const l of wrapThermalText(settings.shopName.toUpperCase(), cols)) {
    lines.push(l);
  }
  lines.push("The Scent of Trust");
  for (const l of wrapThermalText(settings.address, cols)) lines.push(l);
  for (const l of wrapThermalText(`Ph: ${formatReceiptPhone(settings.phone)}`, cols)) lines.push(l);
  lines.push(divider);
  lines.push(...wrapThermalText(`Bill No : ${bill.billNo}`, cols));
  lines.push(...wrapThermalText(`Date    : ${formatDateIST(bill.createdAt)}`, cols));
  lines.push(...wrapThermalText(`Customer: ${bill.customerName}`, cols));
  if (bill.customerPhone && bill.customerPhone !== "Walk-in") {
    lines.push(`Phone   : ${toAscii(bill.customerPhone)}`);
  }
  if (bill.note) lines.push(...wrapThermalText(`Note    : ${bill.note}`, cols));
  lines.push(divider);
  for (const item of bill.items) {
    lines.push(...wrapThermalText(`${item.productName} (${item.mlSize})`, cols));
    if (showPrices) {
      lines.push(
        ...formatThermalTwoCol(
          `  ${item.qty} x ${formatThermalINR(item.unitPrice)}`,
          formatThermalINR((item.unitPrice ?? 0) * item.qty),
          cols
        )
      );
      const itemDisc = computeItemDiscountAmount(item);
      if (itemDisc > 0) {
        const discLabel =
          (item.discountPercent ?? 0) > 0
            ? `  Item Disc (${item.discountPercent}%)`
            : "  Item Disc";
        lines.push(
          ...formatThermalTwoCol(discLabel, `-${formatThermalINR(itemDisc)}`, cols)
        );
      }
    } else {
      lines.push(`  Qty: ${item.qty}`);
    }
  }
  lines.push(divider);
  if (showPrices) {
    lines.push(...formatThermalTwoCol("Subtotal", formatThermalINR(bill.subtotal), cols));
    const itemDiscTotal = bill.items.reduce(
      (s, it) => s + computeItemDiscountAmount(it),
      0
    );
    const totalDisc = bill.discount ?? 0;
    const overallDisc =
      bill.overallDiscount != null
        ? bill.overallDiscount
        : Math.max(0, totalDisc - itemDiscTotal);
    if (itemDiscTotal > 0) {
      lines.push(
        ...formatThermalTwoCol(
          "Item Discounts",
          `-${formatThermalINR(itemDiscTotal)}`,
          cols
        )
      );
    }
    if (overallDisc > 0) {
      lines.push(
        ...formatThermalTwoCol(
          itemDiscTotal > 0 ? "Overall Discount" : "Discount",
          `-${formatThermalINR(overallDisc)}`,
          cols
        )
      );
    }
    lines.push(
      ...formatThermalTwoCol(`TOTAL (${bill.paymentMode})`, formatThermalINR(bill.total), cols)
    );
  }
  lines.push(divider);
  lines.push(...wrapThermalText(settings.invoiceFooter, cols));
  lines.push(
    ...(cols >= 40
      ? formatThermalTwoCol("Web: aminperfumes.in", "IG: @aminperfumesin", cols)
      : formatThermalTwoCol("aminperfumes.in", "@aminperfumesin", cols))
  );
  return lines.join("\n");
}
