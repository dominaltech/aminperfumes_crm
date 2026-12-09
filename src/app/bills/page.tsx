"use client";

import React, { useState } from "react";
import { Ban, Printer, RefreshCw } from "lucide-react";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { ThermalReceiptModal } from "@/components/ThermalReceiptModal";
import { formatDateIST, formatINR } from "@/lib/format";
import { OfflineBillRecord } from "@/lib/types";

export default function CrmBillsPage() {
  const {
    bills,
    pendingOfflineCount,
    syncOfflineBills,
    cancelBill,
    showPrices,
    isAdmin,
    permissions,
  } = useCrmState();
  const [receiptBill, setReceiptBill] = useState<OfflineBillRecord | null>(
    null
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold">Counter Bill History</h1>
          <p className="text-xs text-neutral-500">
            Synced with Supabase &amp; Website Admin
          </p>
        </div>
      </div>

      {pendingOfflineCount > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs">
          <span className="font-semibold text-amber-900">
            {pendingOfflineCount} offline bill(s) queued with UUID idempotency
            keys.
          </span>
          <button
            type="button"
            onClick={() => void syncOfflineBills()}
            className="inline-flex items-center gap-1 rounded bg-[#121212] px-3 py-1.5 font-bold uppercase text-[#D4AF37]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Sync Now
          </button>
        </div>
      )}

      {bills.length === 0 ? (
        <div className="rounded-xl border border-[#E5DFD3] bg-white p-10 text-center text-xs text-neutral-500">
          No counter bills recorded yet.
        </div>
      ) : (
        <div className="space-y-3">
          {bills.map((bill) => (
            <div
              key={bill.id}
              className="rounded-xl border border-[#E5DFD3] bg-white p-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-sm font-bold">{bill.billNo}</p>
                  <p className="text-[11px] text-neutral-500">
                    {bill.customerName} ({bill.customerPhone}) •{" "}
                    {formatDateIST(bill.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {bill.syncStatus === "PENDING" && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      QUEUED
                    </span>
                  )}
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                      bill.status === "CANCELLED"
                        ? "bg-red-50 text-red-700"
                        : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {bill.status === "CANCELLED"
                      ? "CANCELLED"
                      : bill.paymentMode}
                  </span>
                </div>
              </div>

              <p className="mt-2 text-neutral-700">
                {bill.items
                  .map((i) => `${i.productName} (${i.mlSize}) ×${i.qty}`)
                  .join(", ")}
              </p>

              <div className="mt-3 flex items-center justify-between border-t border-[#F4EFE4] pt-2.5">
                <span className="text-base font-extrabold">
                  {showPrices ? formatINR(bill.total) : "Price Hidden"}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReceiptBill(bill)}
                    className="inline-flex items-center gap-1 rounded border border-[#E5DFD3] px-3 py-1.5 font-semibold hover:border-[#C5A059]"
                  >
                    <Printer className="h-3.5 w-3.5" /> Reprint
                  </button>
                  {(isAdmin || permissions.canViewBills) &&
                    bill.status === "ACTIVE" &&
                    bill.syncStatus === "SYNCED" && (
                      <button
                        type="button"
                        onClick={() => void cancelBill(bill.id)}
                        className="inline-flex items-center gap-1 rounded border border-red-200 px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50"
                      >
                        <Ban className="h-3.5 w-3.5" /> Cancel
                      </button>
                    )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {receiptBill && (
        <ThermalReceiptModal
          bill={receiptBill}
          onClose={() => setReceiptBill(null)}
        />
      )}
    </div>
  );
}

