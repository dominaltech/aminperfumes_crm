"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, Ban, Printer, RefreshCw, Search, Trash2 } from "lucide-react";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { ThermalReceiptModal } from "@/components/ThermalReceiptModal";
import { formatDateIST, formatINR } from "@/lib/format";
import { OfflineBillRecord } from "@/lib/types";

const FILTER_OPTIONS = ["ALL", "CASH", "UPI", "CARD", "SPLIT", "CANCELLED", "QUEUED"] as const;

export default function CrmBillsPage() {
  const {
    bills,
    pendingOfflineCount,
    syncOfflineBills,
    discardQueuedBill,
    cancelBill,
    showPrices,
    isAdmin,
    permissions,
    showToast,
  } = useCrmState();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof FILTER_OPTIONS)[number]>("ALL");
  const [receiptBill, setReceiptBill] = useState<OfflineBillRecord | null>(
    null
  );
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return bills.filter((b) => {
      if (filter === "CANCELLED" && b.status !== "CANCELLED") return false;
      if (filter === "QUEUED" && b.syncStatus !== "PENDING") return false;
      if (
        ["CASH", "UPI", "CARD", "SPLIT"].includes(filter) &&
        (b.paymentMode !== filter || b.status === "CANCELLED")
      ) {
        return false;
      }
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          b.billNo.toLowerCase().includes(q) ||
          b.customerName.toLowerCase().includes(q) ||
          b.customerPhone.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [bills, filter, query]);

  const handleCancel = async (billId: string) => {
    setCancellingId(billId);
    try {
      await cancelBill(billId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to cancel bill");
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="crm-hero-strip rounded-xl p-4 text-white">
        <h1 className="font-serif text-2xl font-bold">Counter Bill History</h1>
        <p className="text-xs text-neutral-300">
          Real-time counter receipts synced with Supabase PostgreSQL
        </p>
      </div>

      {pendingOfflineCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs">
          <span className="font-semibold text-amber-900">
            {pendingOfflineCount} offline bill(s) queued with UUID idempotency
            keys.
          </span>
          <button
            type="button"
            onClick={() => void syncOfflineBills()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A0A0B] px-3.5 py-2 font-bold uppercase text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Sync All Now
          </button>
        </div>
      )}

      <div className="space-y-3 rounded-xl border border-black/10 bg-white p-3.5">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by Bill No, customer name, or phone..."
            className="w-full rounded-lg border border-black/15 bg-white py-2 pl-9 pr-3 text-xs text-[#0A0A0B] outline-none focus:border-black"
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {FILTER_OPTIONS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`shrink-0 rounded-full px-3 py-1 text-[10.5px] font-bold uppercase ${
                filter === f
                  ? "bg-[#0A0A0B] text-white"
                  : "border border-black/15 bg-white text-neutral-700 hover:border-black"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-black/10 bg-white p-10 text-center text-xs text-neutral-500">
          No counter bills match this view.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((bill) => (
            <div
              key={bill.id}
              className="rounded-xl border border-black/10 bg-white p-4 text-xs shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-sm font-bold text-[#0A0A0B]">
                    {bill.billNo}
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    {bill.customerName} ({bill.customerPhone}) &middot;{" "}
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
                        : "bg-neutral-100 text-[#0A0A0B]"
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
                  .map((i) => `${i.productName} (${i.mlSize}) x${i.qty}`)
                  .join(", ")}
              </p>

              {bill.note && (
                <p className="mt-1 text-[11px] italic text-neutral-500">
                  Note: {bill.note}
                </p>
              )}

              {bill.syncError && (
                <div className="mt-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>Sync Error: {bill.syncError}</span>
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-2.5">
                <span className="text-base font-extrabold text-[#0A0A0B]">
                  {showPrices ? formatINR(bill.total) : "Price Hidden"}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReceiptBill(bill)}
                    className="inline-flex items-center gap-1 rounded-lg border border-black/15 px-3 py-1.5 font-semibold text-[#0A0A0B] hover:border-black"
                  >
                    <Printer className="h-3.5 w-3.5" /> Reprint
                  </button>
                  {bill.syncStatus === "PENDING" && (
                    <button
                      type="button"
                      onClick={() => discardQueuedBill(bill.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Discard
                    </button>
                  )}
                  {(isAdmin || permissions.canViewBills) &&
                    bill.status === "ACTIVE" &&
                    bill.syncStatus === "SYNCED" && (
                      <button
                        type="button"
                        disabled={cancellingId === bill.id}
                        onClick={() => void handleCancel(bill.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Ban className="h-3.5 w-3.5" />{" "}
                        {cancellingId === bill.id ? "Cancelling..." : "Cancel"}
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
