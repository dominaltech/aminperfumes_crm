"use client";

import React, { useState } from "react";
import { Copy, Globe, Printer, Smartphone, X } from "lucide-react";
import { AminBrandLogo } from "@/components/AminBrandLogo";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { buildPlainReceiptText, formatReceiptPhone } from "@/lib/escpos";
import { computeItemDiscountAmount, formatDateIST, formatINR } from "@/lib/format";
import {
  appendPrinterLog,
  dispatchDirectPrintWithLogs,
} from "@/lib/printer-diagnostics";
import { OfflineBillRecord } from "@/lib/types";

function InstagramSvg({ className = "h-3 w-3" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

export function PrintableReceiptSheet({ bill }: { bill: OfflineBillRecord }) {
  const { settings, paperWidth, showPrices } = useCrmState();
  return (
    <div
      aria-hidden="true"
      className="fixed -left-[9999px] top-0 pointer-events-none print:static print:left-0"
    >
      <div
        id="thermal-print-sheet"
        className={`print-only-sheet mx-auto w-full bg-white px-3 py-2 font-mono text-[10.5px] leading-snug text-black break-words ${
          paperWidth === "58mm" ? "max-w-[232px]" : "max-w-[302px]"
        }`}
      >
        <div className="border-b border-dashed border-neutral-400 pb-1.5 text-center">
          <AminBrandLogo
            variant="compact"
            className="mx-auto mb-0.5 h-8 w-auto text-black"
          />
          <p className="text-xs font-bold uppercase tracking-wider leading-tight">
            {settings.shopName}
          </p>
          <p className="text-[9px] font-semibold uppercase tracking-widest text-neutral-700">
            The Scent of Trust
          </p>
          <p className="mt-0.5 text-[9px] leading-tight">{settings.address}</p>
          <p className="text-[9px]">Ph: {formatReceiptPhone(settings.phone)}</p>
        </div>

        <div className="my-1.5 space-y-0.5 border-b border-dashed border-neutral-400 pb-1.5 text-[9.5px]">
          <p className="truncate">Bill No : {bill.billNo}</p>
          <p>Date    : {formatDateIST(bill.createdAt)}</p>
          <p>Customer: {bill.customerName}</p>
          {bill.customerPhone !== "Walk-in" && (
            <p>Phone   : {bill.customerPhone}</p>
          )}
          {bill.note && <p>Note    : {bill.note}</p>}
        </div>

        <div className="space-y-1 border-b border-dashed border-neutral-400 pb-1.5 text-[9.5px]">
          {bill.items.map((item) => {
            const itemDisc = computeItemDiscountAmount(item);
            return (
              <div key={item.variantId}>
                <div className="flex items-start justify-between gap-2 font-semibold">
                  <span className="min-w-0 flex-1 break-words">
                    {item.productName} ({item.mlSize})
                  </span>
                  <span className="shrink-0 text-right">
                    {showPrices
                      ? formatINR((item.unitPrice ?? 0) * item.qty)
                      : "Hidden"}
                  </span>
                </div>
                <p className="text-neutral-600">
                  {showPrices
                    ? `${item.qty} x ${formatINR(item.unitPrice)}`
                    : `Qty: ${item.qty}`}
                </p>
                {showPrices && itemDisc > 0 && (
                  <div className="flex justify-between gap-2 text-neutral-700">
                    <span>
                      Item Disc
                      {(item.discountPercent ?? 0) > 0
                        ? ` (${item.discountPercent}%)`
                        : ""}
                    </span>
                    <span>-{formatINR(itemDisc)}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-1.5 space-y-1 text-[10px]">
          {showPrices ? (
            <>
              <div className="flex justify-between gap-2">
                <span>Subtotal</span>
                <span>{formatINR(bill.subtotal)}</span>
              </div>
              {(() => {
                const itemDiscTotal = bill.items.reduce(
                  (s, it) => s + computeItemDiscountAmount(it),
                  0
                );
                const totalDisc = bill.discount ?? 0;
                const overallDisc =
                  bill.overallDiscount != null
                    ? bill.overallDiscount
                    : Math.max(0, totalDisc - itemDiscTotal);
                return (
                  <>
                    {itemDiscTotal > 0 && (
                      <div className="flex justify-between gap-2">
                        <span>Item Discounts</span>
                        <span>-{formatINR(itemDiscTotal)}</span>
                      </div>
                    )}
                    {overallDisc > 0 && (
                      <div className="flex justify-between gap-2">
                        <span>
                          {itemDiscTotal > 0 ? "Overall Discount" : "Discount"}
                        </span>
                        <span>-{formatINR(overallDisc)}</span>
                      </div>
                    )}
                  </>
                );
              })()}
              <div className="flex justify-between gap-2 border-t border-dashed border-neutral-400 pt-1 text-[11px] font-bold">
                <span>TOTAL ({bill.paymentMode})</span>
                <span>{formatINR(bill.total)}</span>
              </div>
              {bill.paymentMode === "SPLIT" && (
                <p className="text-[9px] text-neutral-600">
                  Cash: {formatINR(bill.cashAmount)} | UPI:{" "}
                  {formatINR(bill.upiAmount)}
                </p>
              )}
            </>
          ) : (
            <p className="text-center font-semibold">
              Payment Mode: {bill.paymentMode}
            </p>
          )}
        </div>

        <p className="mt-2 border-t border-dashed border-neutral-400 pt-1.5 text-center text-[9px] text-neutral-700">
          {settings.invoiceFooter}
        </p>

        <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-dashed border-neutral-300 pt-1.5 text-[9px] font-bold text-black">
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Globe className="h-3 w-3 shrink-0" /> aminperfumes.in
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <InstagramSvg className="h-3 w-3 shrink-0" /> @aminperfumesin
          </span>
        </div>
      </div>
    </div>
  );
}

export function ThermalReceiptModal({
  bill,
  onClose,
}: {
  bill: OfflineBillRecord;
  onClose: () => void;
}) {
  const { settings, paperWidth, setPaperWidth, showPrices, showToast } =
    useCrmState();
  const [printing, setPrinting] = useState(false);

  const handleDirectRawBtPrint = async () => {
    setPrinting(true);
    try {
      const res = await dispatchDirectPrintWithLogs({
        kind: "BILL",
        bill,
        settings,
        paperWidth,
        showPrices,
        onFallbackSystemPrint: () => window.print(),
      });
      if (res.message) {
        showToast(res.message);
      }
    } finally {
      setPrinting(false);
    }
  };

  const handleSystemPrint = () => {
    appendPrinterLog({
      level: "OK",
      step: "SYSTEM PRINT",
      summary: `Opened System Print / PDF dialog for Bill ${bill.billNo} (${paperWidth})`,
      raw: `billNo=${bill.billNo}; paper=${paperWidth}`,
    });
    window.print();
  };

  const handleCopyPlainText = async () => {
    try {
      const txt = buildPlainReceiptText(bill, settings, paperWidth, showPrices);
      await navigator.clipboard.writeText(txt);
      showToast("Receipt text copied");
    } catch {
      showToast("Could not copy receipt text");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 sm:p-4">
      <div className="max-h-[94vh] w-full max-w-md overflow-y-auto overflow-x-hidden rounded-[4px] border border-[#E5DFD3] bg-white p-3.5 text-[#121212] shadow-2xl sm:p-5">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DFD3] pb-3">
          <div>
            <p className="font-serif text-lg font-bold text-[#121212]">
              Thermal Receipt
            </p>
            <p className="text-[11px] text-[#666666]">
              {bill.syncStatus === "PENDING" ? "Queued Offline" : "Synced"} &middot;{" "}
              {paperWidth === "80mm" ? "80mm (BT-802)" : "58mm"}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {(["58mm", "80mm"] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setPaperWidth(w)}
                className={`rounded-[4px] px-2.5 py-1 text-xs font-bold ${
                  paperWidth === w
                    ? "bg-[#121212] text-[#D4AF37]"
                    : "border border-[#E5DFD3] bg-[#F9F6F0] text-[#666666] hover:border-[#121212]"
                }`}
              >
                {w}
              </button>
            ))}
            <button
              type="button"
              onClick={onClose}
              className="rounded-[4px] p-1 text-[#666666] hover:bg-[#F9F6F0] hover:text-[#121212]"
              aria-label="Close receipt"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Overflow-safe receipt preview container with tightened top/bottom edges */}
        <div className="mt-2.5 w-full overflow-x-auto">
          <div
            id="thermal-print-sheet"
            className={`print-only-sheet mx-auto w-full border border-dashed border-neutral-400 bg-white px-3 py-2 font-mono text-[10.5px] leading-snug text-black break-words ${
              paperWidth === "58mm" ? "max-w-[232px]" : "max-w-[302px]"
            }`}
          >
            <div className="border-b border-dashed border-neutral-400 pb-1.5 text-center">
              <AminBrandLogo
                variant="compact"
                className="mx-auto mb-0.5 h-8 w-auto text-black"
              />
              <p className="text-xs font-bold uppercase tracking-wider leading-tight">
                {settings.shopName}
              </p>
              <p className="text-[9px] font-semibold uppercase tracking-widest text-neutral-700">
                The Scent of Trust
              </p>
              <p className="mt-0.5 text-[9px] leading-tight">
                {settings.address}
              </p>
              <p className="text-[9px]">Ph: {formatReceiptPhone(settings.phone)}</p>
            </div>

            <div className="my-1.5 space-y-0.5 border-b border-dashed border-neutral-400 pb-1.5 text-[9.5px]">
              <p className="truncate">Bill No : {bill.billNo}</p>
              <p>Date    : {formatDateIST(bill.createdAt)}</p>
              <p>Customer: {bill.customerName}</p>
              {bill.customerPhone !== "Walk-in" && (
                <p>Phone   : {bill.customerPhone}</p>
              )}
              {bill.note && <p>Note    : {bill.note}</p>}
            </div>

            <div className="space-y-1 border-b border-dashed border-neutral-400 pb-1.5 text-[9.5px]">
              {bill.items.map((item) => {
                const itemDisc = computeItemDiscountAmount(item);
                return (
                  <div key={item.variantId}>
                    <div className="flex items-start justify-between gap-2 font-semibold">
                      <span className="min-w-0 flex-1 break-words">
                        {item.productName} ({item.mlSize})
                      </span>
                      <span className="shrink-0 text-right">
                        {showPrices
                          ? formatINR((item.unitPrice ?? 0) * item.qty)
                          : "Hidden"}
                      </span>
                    </div>
                    <p className="text-neutral-600">
                      {showPrices
                        ? `${item.qty} x ${formatINR(item.unitPrice)}`
                        : `Qty: ${item.qty}`}
                    </p>
                    {showPrices && itemDisc > 0 && (
                      <div className="flex justify-between gap-2 text-neutral-700">
                        <span>
                          Item Disc
                          {(item.discountPercent ?? 0) > 0
                            ? ` (${item.discountPercent}%)`
                            : ""}
                        </span>
                        <span>-{formatINR(itemDisc)}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-1.5 space-y-1 text-[10px]">
              {showPrices ? (
                <>
                  <div className="flex justify-between gap-2">
                    <span>Subtotal</span>
                    <span>{formatINR(bill.subtotal)}</span>
                  </div>
                  {(() => {
                    const itemDiscTotal = bill.items.reduce(
                      (s, it) => s + computeItemDiscountAmount(it),
                      0
                    );
                    const totalDisc = bill.discount ?? 0;
                    const overallDisc =
                      bill.overallDiscount != null
                        ? bill.overallDiscount
                        : Math.max(0, totalDisc - itemDiscTotal);
                    return (
                      <>
                        {itemDiscTotal > 0 && (
                          <div className="flex justify-between gap-2">
                            <span>Item Discounts</span>
                            <span>-{formatINR(itemDiscTotal)}</span>
                          </div>
                        )}
                        {overallDisc > 0 && (
                          <div className="flex justify-between gap-2">
                            <span>
                              {itemDiscTotal > 0
                                ? "Overall Discount"
                                : "Discount"}
                            </span>
                            <span>-{formatINR(overallDisc)}</span>
                          </div>
                        )}
                      </>
                    );
                  })()}
                  <div className="flex justify-between gap-2 border-t border-dashed border-neutral-400 pt-1 text-[11px] font-bold">
                    <span>TOTAL ({bill.paymentMode})</span>
                    <span>{formatINR(bill.total)}</span>
                  </div>
                  {bill.paymentMode === "SPLIT" && (
                    <p className="text-[9px] text-neutral-600">
                      Cash: {formatINR(bill.cashAmount)} | UPI:{" "}
                      {formatINR(bill.upiAmount)}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-center font-semibold">
                  Payment Mode: {bill.paymentMode}
                </p>
              )}
            </div>

            <p className="mt-2 border-t border-dashed border-neutral-400 pt-1.5 text-center text-[9px] text-neutral-700">
              {settings.invoiceFooter}
            </p>

            {/* Left: Website SVG + aminperfumes.in | Right: Instagram SVG + @aminperfumesin */}
            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-dashed border-neutral-300 pt-1.5 text-[9px] font-bold text-black">
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <Globe className="h-3 w-3 shrink-0" /> aminperfumes.in
              </span>
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <InstagramSvg className="h-3 w-3 shrink-0" /> @aminperfumesin
              </span>
            </div>
          </div>
        </div>

        {/* Android Direct Print (RawBT -> PeriPeri BT-802) + System Print fallback */}
        <div className="no-print mt-3 space-y-2">
          <button
            type="button"
            disabled={printing}
            onClick={() => void handleDirectRawBtPrint()}
            className="flex w-full items-center justify-center gap-2 rounded-[4px] bg-[#121212] py-3 text-xs font-bold uppercase tracking-wider text-[#D4AF37] hover:bg-neutral-800 disabled:opacity-60"
          >
            <Smartphone className="h-4 w-4" />{" "}
            {printing
              ? "Opening Printer..."
              : `Direct Print (${paperWidth} BT-802)`}
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleSystemPrint}
              className="flex items-center justify-center gap-1.5 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] py-2.5 text-[11px] font-bold text-[#121212] hover:border-[#121212]"
            >
              <Printer className="h-3.5 w-3.5" /> System Print / PDF
            </button>
            <button
              type="button"
              onClick={() => void handleCopyPlainText()}
              className="flex items-center justify-center gap-1.5 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] py-2.5 text-[11px] font-bold text-[#121212] hover:border-[#121212]"
            >
              <Copy className="h-3.5 w-3.5" /> Copy Text
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
