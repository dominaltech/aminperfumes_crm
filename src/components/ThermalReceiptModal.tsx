"use client";

import React from "react";
import { Printer, X } from "lucide-react";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { formatDateIST, formatINR } from "@/lib/format";
import { OfflineBillRecord } from "@/lib/types";

export function ThermalReceiptModal({
  bill,
  onClose,
}: {
  bill: OfflineBillRecord;
  onClose: () => void;
}) {
  const { settings, paperWidth, setPaperWidth, showPrices } = useCrmState();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-[#E5DFD3] pb-3">
          <div>
            <p className="font-serif text-lg font-bold">Thermal Receipt</p>
            <p className="text-[11px] text-neutral-500">
              {bill.syncStatus === "PENDING" ? "Queued Offline" : "Synced"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(["58mm", "80mm"] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setPaperWidth(w)}
                className={`rounded px-2.5 py-1 text-xs font-semibold ${
                  paperWidth === w
                    ? "bg-[#121212] text-[#D4AF37]"
                    : "border border-[#E5DFD3] text-neutral-600"
                }`}
              >
                {w}
              </button>
            ))}
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-neutral-500"
              aria-label="Close receipt"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          className={`mx-auto mt-4 border border-dashed border-neutral-400 bg-white p-4 font-mono text-[11px] text-black ${
            paperWidth === "58mm" ? "max-w-[235px]" : "max-w-[320px]"
          }`}
        >
          <div className="border-b border-dashed border-neutral-400 pb-2 text-center">
            <p className="text-sm font-bold uppercase">{settings.shopName}</p>
            <p className="text-[10px]">{settings.address}</p>
            <p className="text-[9.5px]">
              Ph: {settings.phone} | GSTIN: {settings.gstin}
            </p>
          </div>

          <div className="my-2 space-y-0.5 border-b border-dashed border-neutral-400 pb-2 text-[10px]">
            <p>Bill No : {bill.billNo}</p>
            <p>Date    : {formatDateIST(bill.createdAt)}</p>
            <p>Customer: {bill.customerName}</p>
            {bill.customerPhone !== "Walk-in" && (
              <p>Phone   : {bill.customerPhone}</p>
            )}
            <p>Staff   : {bill.createdBy}</p>
          </div>

          <div className="space-y-1.5 border-b border-dashed border-neutral-400 pb-2 text-[10px]">
            {bill.items.map((item) => (
              <div key={item.variantId}>
                <div className="flex justify-between font-semibold">
                  <span>
                    {item.productName} ({item.mlSize})
                  </span>
                  <span>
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
              </div>
            ))}
          </div>

          <div className="mt-2 space-y-1 text-[10.5px]">
            {showPrices ? (
              <>
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatINR(bill.subtotal)}</span>
                </div>
                {(bill.discount ?? 0) > 0 && (
                  <div className="flex justify-between">
                    <span>Discount</span>
                    <span>-{formatINR(bill.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-dashed border-neutral-400 pt-1 text-xs font-bold">
                  <span>GRAND TOTAL</span>
                  <span>{formatINR(bill.total)}</span>
                </div>
              </>
            ) : (
              <p className="font-bold">TOTAL: Restricted by Admin</p>
            )}
            <p className="pt-1 text-[10px] font-semibold">
              Paid via: {bill.paymentMode}
            </p>
          </div>

          <p className="mt-3 border-t border-dashed border-neutral-400 pt-2 text-center text-[9.5px] text-neutral-600">
            {settings.invoiceFooter}
          </p>
        </div>

        <div className="no-print mt-4 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded border border-[#121212] py-2.5 text-xs font-semibold uppercase"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex flex-[2] items-center justify-center gap-2 rounded bg-[#121212] py-2.5 text-xs font-bold uppercase tracking-wider text-[#D4AF37]"
          >
            <Printer className="h-4 w-4" /> Print ({paperWidth})
          </button>
        </div>
      </div>
    </div>
  );
}

