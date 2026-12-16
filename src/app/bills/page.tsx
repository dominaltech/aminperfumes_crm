"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Ban,
  Calendar,
  Lock,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { PrintIcon, ReceiptLongIcon } from "@/components/FlutterIcons";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { ThermalReceiptModal } from "@/components/ThermalReceiptModal";
import { formatDateIST, formatINR } from "@/lib/format";
import { OfflineBillRecord } from "@/lib/types";

const FILTER_OPTIONS = ["ALL", "CASH", "UPI"] as const;

type QuickRange = "today" | "7d" | "month" | "all" | "custom";

const RANGE_OPTIONS: Array<{ id: QuickRange; label: string }> = [
  { id: "today", label: "Today's Sales" },
  { id: "7d", label: "Last 7 Days" },
  { id: "month", label: "Last Month" },
  { id: "all", label: "All Time" },
  { id: "custom", label: "Custom" },
];

function istTodayKey(offsetDays = 0): string {
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
  ist.setUTCDate(ist.getUTCDate() + offsetDays);
  return ist.toISOString().slice(0, 10);
}

function toIstDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export default function CrmBillsPage() {
  const {
    staffUser,
    bills,
    pendingOfflineCount,
    syncOfflineBills,
    discardQueuedBill,
    cancelBill,
    showPrices,
    showTotalSales,
    isAdmin,
    permissions,
    showToast,
  } = useCrmState();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof FILTER_OPTIONS)[number]>("ALL");
  const [range, setRange] = useState<QuickRange>("all");
  const [fromDate, setFromDate] = useState(() => istTodayKey(0));
  const [toDate, setToDate] = useState(() => istTodayKey(0));
  const [receiptBill, setReceiptBill] = useState<OfflineBillRecord | null>(
    null
  );
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const canViewBills =
    isAdmin || permissions.canViewBills || staffUser?.role === "HELPER";

  const filtered = useMemo(() => {
    const startKey =
      range === "today"
        ? istTodayKey(0)
        : range === "7d"
        ? istTodayKey(-6)
        : range === "month"
        ? istTodayKey(-29)
        : range === "custom"
        ? fromDate
        : "";
    const endKey =
      range === "today" || range === "7d" || range === "month"
        ? istTodayKey(0)
        : range === "custom"
        ? toDate
        : "";

    return bills.filter((b) => {
      if (
        (filter === "CASH" || filter === "UPI") &&
        (b.paymentMode !== filter || b.status === "CANCELLED")
      ) {
        return false;
      }
      if (startKey || endKey) {
        const key = toIstDateKey(b.createdAt);
        if (!key) return false;
        if (startKey && key < startKey) return false;
        if (endKey && key > endKey) return false;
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
  }, [bills, filter, query, range, fromDate, toDate]);

  if (!canViewBills) {
    return (
      <div className="amin-card p-8 text-center text-xs">
        <Lock className="mx-auto h-7 w-7 text-[#121212]" />
        <p className="mt-2 font-serif text-xl font-bold text-[#121212]">
          Bills Restricted
        </p>
        <p className="mt-1 text-[#666666]">
          Counter bill history is disabled by Admin Settings.
        </p>
      </div>
    );
  }

  const activeFilteredTotal = filtered
    .filter((b) => b.status !== "CANCELLED")
    .reduce((sum, b) => sum + (b.total ?? 0), 0);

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
    <div className="space-y-4 pb-10">
      <div className="crm-hero-strip flex flex-wrap items-center justify-between gap-3 rounded-[4px] p-4 text-white">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-[4px] border border-[#C5A059]/30 bg-white/5 text-[#D4AF37]">
            <ReceiptLongIcon className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-serif text-xl font-bold text-white sm:text-2xl">
              Counter Bill History
            </h1>
            <p className="text-xs text-[#C5A059]">
              Real-time counter receipts &amp; automatic cloud sync
            </p>
          </div>
        </div>
        <div className="text-right text-xs">
          <p className="text-[#CCCCCC]">{filtered.length} receipt(s)</p>
          {showPrices && showTotalSales && (
            <p className="font-serif text-base font-bold text-[#D4AF37]">
              {formatINR(activeFilteredTotal)}
            </p>
          )}
        </div>
      </div>

      {/* Date Range Filters (matching Dashboard) */}
      <section className="amin-card space-y-3 p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`inline-flex items-center gap-1 rounded-[4px] border px-3 py-1.5 text-[11px] font-bold transition-colors ${
                range === opt.id
                  ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                  : "border-[#E5DFD3] bg-[#F9F6F0] text-[#666666] hover:border-[#121212] hover:text-[#121212]"
              }`}
            >
              {opt.id === "custom" && <Calendar className="h-3 w-3" />}
              {opt.label}
            </button>
          ))}
        </div>

        {range === "custom" && (
          <div className="flex flex-wrap items-end gap-3 border-t border-[#E5DFD3] pt-3 text-xs">
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#666666]">
                From Date
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="mt-1 rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-1.5 text-xs text-[#121212] outline-none focus:border-[#C5A059]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#666666]">
                To Date
              </label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="mt-1 rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-1.5 text-xs text-[#121212] outline-none focus:border-[#C5A059]"
              />
            </div>
          </div>
        )}
      </section>

      {pendingOfflineCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[#B45309]/40 bg-[#B45309]/10 p-3.5 text-xs">
          <span className="font-semibold text-[#B45309]">
            {pendingOfflineCount} offline bill(s) waiting to sync.
          </span>
          <button
            type="button"
            onClick={() => void syncOfflineBills()}
            className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#121212] px-3.5 py-2 font-bold uppercase text-[#D4AF37]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Sync Now
          </button>
        </div>
      )}

      <div className="amin-card space-y-3 p-3.5">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#666666]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by Bill No, customer name, or phone..."
            className="w-full rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] py-2 pl-9 pr-3 text-xs text-[#121212] outline-none focus:border-[#C5A059] focus:bg-white"
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {FILTER_OPTIONS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`shrink-0 rounded-[4px] px-3 py-1 text-[10.5px] font-bold uppercase transition-colors ${
                filter === f
                  ? "bg-[#121212] text-[#D4AF37]"
                  : "border border-[#E5DFD3] bg-white text-[#666666] hover:border-[#121212]"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="amin-card p-10 text-center text-xs text-[#666666]">
          No counter bills match this view.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((bill) => (
            <div key={bill.id} className="amin-card p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-sm font-bold text-[#121212]">
                    {bill.billNo}
                  </p>
                  <p className="text-[11px] text-[#666666]">
                    {bill.customerName} ({bill.customerPhone}) &middot;{" "}
                    {formatDateIST(bill.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {bill.syncStatus === "PENDING" && (
                    <span className="rounded-[4px] bg-[#B45309]/15 px-2 py-0.5 text-[10px] font-bold text-[#B45309]">
                      QUEUED
                    </span>
                  )}
                  <span
                    className={`rounded-[4px] px-2 py-0.5 text-[10px] font-bold uppercase ${
                      bill.status === "CANCELLED"
                        ? "bg-[#B91C1C]/10 text-[#B91C1C]"
                        : "bg-[#F4EFE4] text-[#121212]"
                    }`}
                  >
                    {bill.status === "CANCELLED"
                      ? "CANCELLED"
                      : bill.paymentMode}
                  </span>
                </div>
              </div>

              <p className="mt-2 text-[#121212]">
                {bill.items
                  .map((i) => `${i.productName} (${i.mlSize}) ×${i.qty}`)
                  .join(", ")}
              </p>

              {bill.note && (
                <p className="mt-1 text-[11px] italic text-[#666666]">
                  Note: {bill.note}
                </p>
              )}

              {bill.syncError && (
                <div className="mt-2 flex items-center gap-2 rounded-[4px] border border-[#B91C1C]/30 bg-[#B91C1C]/10 px-2.5 py-1.5 text-[11px] text-[#B91C1C]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>Sync Error: {bill.syncError}</span>
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DFD3] pt-2.5">
                <span className="text-base font-extrabold text-[#121212]">
                  {showPrices ? formatINR(bill.total) : "Price Hidden"}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReceiptBill(bill)}
                    className="inline-flex items-center gap-1 rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-1.5 font-semibold text-[#121212] hover:border-[#121212]"
                  >
                    <PrintIcon className="h-3.5 w-3.5" /> Reprint
                  </button>
                  {bill.syncStatus === "PENDING" && (
                    <button
                      type="button"
                      onClick={() => discardQueuedBill(bill.id)}
                      className="inline-flex items-center gap-1 rounded-[4px] border border-[#B91C1C]/30 px-3 py-1.5 font-semibold text-[#B91C1C] hover:bg-[#B91C1C]/10"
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
                        className="inline-flex items-center gap-1 rounded-[4px] border border-[#B91C1C]/30 px-3 py-1.5 font-semibold text-[#B91C1C] hover:bg-[#B91C1C]/10 disabled:opacity-50"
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
