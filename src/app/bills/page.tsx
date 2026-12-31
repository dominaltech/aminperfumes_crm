"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  ChevronDown,
  Edit3,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { PrintIcon, ReceiptLongIcon } from "@/components/FlutterIcons";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { PrintableReceiptSheet } from "@/components/ThermalReceiptModal";
import {
  computeBillDiscountSummary,
  computeItemDiscountAmount,
  formatDateIST,
  formatINR,
  toTitleCaseName,
} from "@/lib/format";
import { dispatchDirectPrintWithLogs } from "@/lib/printer-diagnostics";
import {
  BillCartItem,
  OfflineBillRecord,
  OfflinePaymentMode,
  Product,
  ProductVariant,
} from "@/lib/types";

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
    settings,
    paperWidth,
    products,
    bills,
    pendingOfflineCount,
    syncOfflineBills,
    updateBill,
    deleteBill,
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
  const [detailBill, setDetailBill] = useState<OfflineBillRecord | null>(null);
  const [printSheetBill, setPrintSheetBill] =
    useState<OfflineBillRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<OfflineBillRecord | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  // Edit Bill Modal State
  const [editTarget, setEditTarget] = useState<OfflineBillRecord | null>(null);
  const [editCustName, setEditCustName] = useState("");
  const [editCustPhone, setEditCustPhone] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editItems, setEditItems] = useState<BillCartItem[]>([]);
  const [editExpandedIds, setEditExpandedIds] = useState<
    Record<string, boolean>
  >({});
  const [editOverallPct, setEditOverallPct] = useState("");
  const [editOverallFlat, setEditOverallFlat] = useState("");
  const [editPayMode, setEditPayMode] = useState<OfflinePaymentMode>("UPI");
  const [editSplitCash, setEditSplitCash] = useState("");
  const [editSplitUpi, setEditSplitUpi] = useState("");
  const [editProductSearch, setEditProductSearch] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  const canViewBills =
    isAdmin || permissions.canViewBills || staffUser?.role === "HELPER";
  const canEditOrDelete = isAdmin || permissions.canViewBills;
  const canDiscount = isAdmin || permissions.canApplyDiscounts;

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

  const handlePrintBill = (bill: OfflineBillRecord) => {
    setPrintSheetBill(bill);
    const isAndroid =
      typeof navigator !== "undefined" && /android/i.test(navigator.userAgent);
    if (isAndroid) {
      void dispatchDirectPrintWithLogs({
        kind: "BILL",
        bill,
        settings,
        paperWidth,
        showPrices,
      });
    } else {
      void dispatchDirectPrintWithLogs({
        kind: "BILL",
        bill,
        settings,
        paperWidth,
        showPrices,
        onFallbackSystemPrint: () => {
          window.requestAnimationFrame(() => window.print());
        },
      });
    }
  };

  const openEditBill = (bill: OfflineBillRecord) => {
    const resolvedItems = bill.items.map((it) => {
      const prod = products.find((p) =>
        p.variants.some((v) => v.id === it.variantId)
      );
      const variant = prod?.variants.find((v) => v.id === it.variantId);
      const unitPrice = it.unitPrice ?? variant?.price ?? 0;
      const pct = it.discountPercent ?? 0;
      let flat = it.discountFlat ?? 0;
      if (pct === 0 && flat === 0 && (it.discountAmount ?? 0) > 0) {
        flat = it.discountAmount ?? 0;
      }
      return {
        ...it,
        productId: prod?.id || it.productId || "",
        unitPrice,
        discountPercent: pct,
        discountFlat: flat,
        discountAmount: computeItemDiscountAmount({
          unitPrice,
          qty: it.qty,
          discountPercent: pct,
          discountFlat: flat,
          discountAmount: it.discountAmount,
        }),
      };
    });

    const itemDiscSum = resolvedItems.reduce(
      (s, x) => s + computeItemDiscountAmount(x),
      0
    );
    const derivedOverall =
      bill.overallDiscount != null
        ? bill.overallDiscount
        : Math.max(0, (bill.discount ?? 0) - itemDiscSum);
    const ovPct = bill.overallDiscountPercent ?? 0;
    const ovFlat =
      (bill.overallDiscountFlat ?? 0) > 0
        ? bill.overallDiscountFlat ?? 0
        : ovPct === 0 && derivedOverall > 0
        ? derivedOverall
        : 0;

    setEditTarget(bill);
    setEditCustName(bill.customerName === "Walk-in Guest" ? "" : bill.customerName);
    setEditCustPhone(bill.customerPhone === "Walk-in" ? "" : bill.customerPhone);
    setEditNote(bill.note ?? "");
    setEditItems(resolvedItems);
    setEditExpandedIds({});
    setEditOverallPct(ovPct > 0 ? String(ovPct) : "");
    setEditOverallFlat(ovFlat > 0 ? String(ovFlat) : "");
    setEditPayMode(bill.paymentMode);
    setEditSplitCash(bill.cashAmount != null ? String(bill.cashAmount) : "");
    setEditSplitUpi(bill.upiAmount != null ? String(bill.upiAmount) : "");
    setEditProductSearch("");
  };

  const editSummary = useMemo(
    () =>
      computeBillDiscountSummary(
        editItems,
        Number(editOverallPct) || 0,
        Number(editOverallFlat) || 0
      ),
    [editItems, editOverallPct, editOverallFlat]
  );

  const matchingEditProducts = useMemo(() => {
    const q = editProductSearch.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.isActive &&
          (p.name.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            p.variants.some((v) => v.sku.toLowerCase().includes(q)))
      )
      .slice(0, 8);
  }, [products, editProductSearch]);

  const addProductToEditBill = (prod: Product, v: ProductVariant) => {
    setEditItems((prev) => {
      const existing = prev.find((i) => i.variantId === v.id);
      if (existing) {
        return prev.map((i) =>
          i.variantId === v.id ? { ...i, qty: i.qty + 1 } : i
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          variantId: v.id,
          productName: prod.name,
          mlSize: v.mlSize,
          sku: v.sku,
          unitPrice: v.price ?? 0,
          qty: 1,
          maxStock: 999,
          discountPercent: 0,
          discountFlat: 0,
          discountAmount: 0,
        },
      ];
    });
    setEditProductSearch("");
  };

  const handleSaveEditBill = async () => {
    if (!editTarget || editItems.length === 0) {
      showToast("Add at least one item to save bill");
      return;
    }
    setEditSaving(true);
    try {
      const ovPct = Math.min(100, Math.max(0, Number(editOverallPct) || 0));
      const ovFlat = Math.max(0, Number(editOverallFlat) || 0);
      const updated = await updateBill(editTarget.id, {
        customerName: editCustName.trim() || "Walk-in Guest",
        customerPhone: editCustPhone.trim() || "Walk-in",
        discount: editSummary.totalDiscount,
        overallDiscount: editSummary.overallDiscount,
        overallDiscountPercent: ovPct,
        overallDiscountFlat: ovFlat,
        paymentMode: editPayMode,
        cashAmount:
          editPayMode === "SPLIT" ? Math.max(0, Number(editSplitCash) || 0) : undefined,
        upiAmount:
          editPayMode === "SPLIT" ? Math.max(0, Number(editSplitUpi) || 0) : undefined,
        note: editNote.trim() || undefined,
        items: editItems.map((it) => ({
          variantId: it.variantId,
          qty: it.qty,
          discountPercent: it.discountPercent ?? 0,
          discountFlat: it.discountFlat ?? 0,
          discountAmount: computeItemDiscountAmount(it),
        })),
      });
      if (detailBill?.id === updated.id) {
        setDetailBill(updated);
      }
      setEditTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to update bill");
    } finally {
      setEditSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteBill(deleteTarget.id);
      if (detailBill?.id === deleteTarget.id) {
        setDetailBill(null);
      }
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to delete bill");
    } finally {
      setDeleting(false);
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
            <div
              key={bill.id}
              role="button"
              tabIndex={0}
              onClick={() => setDetailBill(bill)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setDetailBill(bill);
                }
              }}
              className="amin-card cursor-pointer p-4 text-xs transition-colors hover:border-[#C5A059]"
            >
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
                <div
                  className="flex flex-wrap items-center gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => handlePrintBill(bill)}
                    className="inline-flex items-center gap-1 rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-1.5 font-semibold text-[#121212] hover:border-[#121212]"
                  >
                    <PrintIcon className="h-3.5 w-3.5" /> Reprint
                  </button>
                  {(canEditOrDelete || bill.syncStatus === "PENDING") && (
                    <>
                      <button
                        type="button"
                        aria-label={`Edit ${bill.billNo}`}
                        onClick={() => openEditBill(bill)}
                        className="inline-flex items-center gap-1 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-3 py-1.5 font-semibold text-[#121212] hover:border-[#121212]"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${bill.billNo}`}
                        onClick={() => setDeleteTarget(bill)}
                        className="inline-flex items-center gap-1 rounded-[4px] border border-[#B91C1C]/30 px-3 py-1.5 font-semibold text-[#B91C1C] hover:bg-[#B91C1C]/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detailed Bill Popup Modal */}
      {detailBill && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          onClick={() => setDetailBill(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-[8px] border border-[#E5DFD3] bg-[#F9F6F0] p-5 text-xs text-[#121212] shadow-2xl sm:rounded-[4px]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E5DFD3] pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-mono text-lg font-extrabold text-[#121212]">
                    {detailBill.billNo}
                  </h2>
                  <span
                    className={`rounded-[4px] px-2 py-0.5 text-[10px] font-bold uppercase ${
                      detailBill.status === "CANCELLED"
                        ? "bg-[#B91C1C]/10 text-[#B91C1C]"
                        : "bg-[#157A4F]/10 text-[#157A4F]"
                    }`}
                  >
                    {detailBill.status === "CANCELLED"
                      ? "CANCELLED"
                      : detailBill.paymentMode}
                  </span>
                  {detailBill.syncStatus === "PENDING" && (
                    <span className="rounded-[4px] bg-[#B45309]/15 px-2 py-0.5 text-[10px] font-bold text-[#B45309]">
                      OFFLINE QUEUED
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-[#666666]">
                  {formatDateIST(detailBill.createdAt)} &middot; Staff:{" "}
                  {detailBill.createdBy}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close bill details"
                onClick={() => setDetailBill(null)}
                className="rounded-[4px] p-1 text-[#666666] hover:bg-white hover:text-[#121212]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Customer Details */}
            <div className="mt-3 rounded-[4px] border border-[#E5DFD3] bg-white p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#666666]">
                Customer Details
              </p>
              <p className="mt-1 font-serif text-sm font-bold text-[#121212]">
                {detailBill.customerName}
              </p>
              <p className="font-mono text-[11px] text-[#666666]">
                {detailBill.customerPhone}
              </p>
              {detailBill.note && (
                <p className="mt-1.5 rounded bg-[#F9F6F0] px-2.5 py-1.5 text-[11px] italic text-[#121212]">
                  Note: {detailBill.note}
                </p>
              )}
            </div>

            {/* Itemized List */}
            <div className="mt-3 rounded-[4px] border border-[#E5DFD3] bg-white">
              <div className="border-b border-[#E5DFD3] bg-[#F4EFE4] px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-[#121212]">
                Items Purchased ({detailBill.items.reduce((s, i) => s + i.qty, 0)})
              </div>
              <div className="divide-y divide-[#E5DFD3]">
                {detailBill.items.map((item, idx) => {
                  const gross = (item.unitPrice ?? 0) * item.qty;
                  const itemDisc = computeItemDiscountAmount(item);
                  const net = Math.max(0, gross - itemDisc);
                  return (
                    <div
                      key={`${item.variantId}-${idx}`}
                      className="flex items-center justify-between gap-3 px-3 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-serif text-sm font-bold text-[#121212]">
                          {item.productName}
                        </p>
                        <p className="text-[11px] text-[#666666]">
                          {item.mlSize} &middot; SKU {item.sku} &middot; Qty{" "}
                          <strong className="text-[#121212]">×{item.qty}</strong>
                          {showPrices && item.unitPrice != null
                            ? ` (${formatINR(item.unitPrice)} each)`
                            : ""}
                        </p>
                        {showPrices && itemDisc > 0 && (
                          <p className="mt-0.5 text-[10.5px] font-semibold text-[#157A4F]">
                            Item Discount
                            {(item.discountPercent ?? 0) > 0
                              ? ` (${item.discountPercent}%)`
                              : ""}
                            : -{formatINR(itemDisc)}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        {showPrices && item.unitPrice != null ? (
                          <>
                            <span className="font-bold text-[#121212]">
                              {formatINR(net)}
                            </span>
                            {itemDisc > 0 && (
                              <p className="text-[10px] text-[#666666] line-through">
                                {formatINR(gross)}
                              </p>
                            )}
                          </>
                        ) : (
                          <span className="font-bold text-[#121212]">Hidden</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Summary Totals */}
            <div className="mt-3 space-y-1.5 rounded-[4px] border border-[#E5DFD3] bg-white p-3">
              <div className="flex justify-between text-[#666666]">
                <span>Subtotal</span>
                <span className="font-semibold text-[#121212]">
                  {showPrices ? formatINR(detailBill.subtotal) : "Hidden"}
                </span>
              </div>
              {showPrices &&
                (() => {
                  const itemDiscTotal = detailBill.items.reduce(
                    (s, it) => s + computeItemDiscountAmount(it),
                    0
                  );
                  const totalDisc = detailBill.discount ?? 0;
                  const overallDisc =
                    detailBill.overallDiscount != null
                      ? detailBill.overallDiscount
                      : Math.max(0, totalDisc - itemDiscTotal);
                  return (
                    <>
                      {itemDiscTotal > 0 && (
                        <div className="flex justify-between text-[#157A4F]">
                          <span>Item Discounts</span>
                          <span className="font-semibold">
                            -{formatINR(itemDiscTotal)}
                          </span>
                        </div>
                      )}
                      {overallDisc > 0 && (
                        <div className="flex justify-between text-[#157A4F]">
                          <span>
                            {itemDiscTotal > 0
                              ? "Overall Discount"
                              : "Discount"}
                          </span>
                          <span className="font-semibold">
                            -{formatINR(overallDisc)}
                          </span>
                        </div>
                      )}
                    </>
                  );
                })()}
              {showPrices && detailBill.paymentMode === "SPLIT" && (
                <div className="flex justify-between text-[11px] text-[#666666]">
                  <span>Split Payment</span>
                  <span>
                    Cash {formatINR(detailBill.cashAmount)} / UPI{" "}
                    {formatINR(detailBill.upiAmount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#E5DFD3] pt-2 text-sm font-extrabold text-[#121212]">
                <span>Grand Total ({detailBill.paymentMode})</span>
                <span>{showPrices ? formatINR(detailBill.total) : "Hidden"}</span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handlePrintBill(detailBill)}
                className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#121212] px-4 py-2 font-bold uppercase text-[#D4AF37] hover:bg-neutral-800"
              >
                <PrintIcon className="h-3.5 w-3.5" /> Print Receipt
              </button>
              {(canEditOrDelete || detailBill.syncStatus === "PENDING") && (
                <>
                  <button
                    type="button"
                    onClick={() => openEditBill(detailBill)}
                    className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#E5DFD3] bg-white px-4 py-2 font-bold text-[#121212] hover:border-[#121212]"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(detailBill)}
                    className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#B91C1C]/35 px-4 py-2 font-bold text-[#B91C1C] hover:bg-[#B91C1C]/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setDetailBill(null)}
                className="rounded-[4px] border border-[#E5DFD3] bg-white px-4 py-2 font-bold text-[#121212]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Bill Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          onClick={() => !editSaving && setEditTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[8px] border border-[#E5DFD3] bg-[#F9F6F0] p-5 text-xs text-[#121212] shadow-2xl sm:rounded-[4px]"
          >
            <div className="flex items-center justify-between border-b border-[#E5DFD3] pb-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#121212]">
                  Edit Bill {editTarget.billNo}
                </h2>
                <p className="text-[11px] text-[#666666]">
                  Modify items, quantities, discounts, customer, or payment mode
                </p>
              </div>
              <button
                type="button"
                disabled={editSaving}
                onClick={() => setEditTarget(null)}
                aria-label="Close edit bill"
                className="rounded-[4px] p-1 text-[#666666] hover:bg-white hover:text-[#121212]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-[#666666]">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    value={editCustName}
                    onChange={(e) =>
                      setEditCustName(toTitleCaseName(e.target.value))
                    }
                    placeholder="Walk-in Guest"
                    className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-2 text-xs text-[#121212] outline-none focus:border-[#C5A059]"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold uppercase text-[#666666]">
                    Customer Phone
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={editCustPhone}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const d = raw.replace(/\D/g, "");
                      if (
                        raw.includes("+91") ||
                        raw.trim().startsWith("0") ||
                        (d.length >= 12 && d.startsWith("91"))
                      ) {
                        setEditCustPhone(d.slice(-10));
                      } else {
                        setEditCustPhone(
                          d.length > 10 && editCustPhone.length === 10
                            ? editCustPhone
                            : d.slice(0, 10)
                        );
                      }
                    }}
                    placeholder="10 digits or Walk-in"
                    className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-2 text-xs text-[#121212] outline-none focus:border-[#C5A059]"
                  />
                </div>
              </div>

              {/* Add Product Search */}
              <div className="relative">
                <label className="block text-[10.5px] font-bold uppercase text-[#666666]">
                  Add Product to Bill
                </label>
                <input
                  type="text"
                  value={editProductSearch}
                  onChange={(e) => setEditProductSearch(e.target.value)}
                  placeholder="Search perfume, attar, or SKU to add..."
                  className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-2 text-xs text-[#121212] outline-none focus:border-[#C5A059]"
                />
                {matchingEditProducts.length > 0 && (
                  <div className="mt-1 max-h-48 overflow-y-auto divide-y divide-[#E5DFD3] rounded-[4px] border border-[#C5A059]/60 bg-white shadow-lg">
                    {matchingEditProducts.map((prod) => (
                      <div key={prod.id} className="p-2">
                        <p className="font-bold text-[#121212]">{prod.name}</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {prod.variants
                            .filter((v) => v.isActive !== false)
                            .map((v) => (
                              <button
                                key={v.id}
                                type="button"
                                onClick={() => addProductToEditBill(prod, v)}
                                className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2 py-1 text-[10.5px] font-semibold hover:border-[#121212]"
                              >
                                {v.mlSize}
                                {showPrices && v.price != null
                                  ? ` · ${formatINR(v.price)}`
                                  : ""}
                              </button>
                            ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Single-Line Editable Items with Per-Item Discount Dropdown */}
              <div className="space-y-2">
                <p className="text-[10.5px] font-bold uppercase text-[#666666]">
                  Bill Items ({editItems.reduce((s, i) => s + i.qty, 0)})
                </p>
                {editItems.map((item) => {
                  const gross = Math.max(0, (item.unitPrice ?? 0) * item.qty);
                  const disc = computeItemDiscountAmount(item);
                  const net = Math.max(0, gross - disc);
                  const expanded = Boolean(editExpandedIds[item.variantId]);

                  return (
                    <div
                      key={item.variantId}
                      className="rounded-[4px] border border-[#E5DFD3] bg-white p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-1 items-center gap-1.5">
                          <span className="truncate font-serif font-bold text-[#121212]">
                            {item.productName}
                          </span>
                          <span className="shrink-0 text-[10.5px] text-[#666666]">
                            ({item.mlSize})
                          </span>
                          {showPrices && disc > 0 && (
                            <span className="shrink-0 rounded-[3px] bg-[#157A4F]/10 px-1.5 py-0.5 text-[9.5px] font-bold text-[#157A4F]">
                              -{formatINR(disc)}
                            </span>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Decrease ${item.productName} quantity`}
                            onClick={() =>
                              setEditItems((prev) =>
                                item.qty <= 1
                                  ? prev.filter(
                                      (i) => i.variantId !== item.variantId
                                    )
                                  : prev.map((i) =>
                                      i.variantId === item.variantId
                                        ? { ...i, qty: i.qty - 1 }
                                        : i
                                    )
                              )
                            }
                            className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-1 hover:border-[#121212]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-5 text-center font-bold">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase ${item.productName} quantity`}
                            onClick={() =>
                              setEditItems((prev) =>
                                prev.map((i) =>
                                  i.variantId === item.variantId
                                    ? { ...i, qty: i.qty + 1 }
                                    : i
                                )
                              )
                            }
                            className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-1 hover:border-[#121212]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <span className="w-16 shrink-0 text-right font-bold">
                          {showPrices ? formatINR(net) : "Hidden"}
                        </span>

                        <button
                          type="button"
                          aria-label={`Toggle item discount for ${item.productName}`}
                          onClick={() =>
                            setEditExpandedIds((prev) => ({
                              ...prev,
                              [item.variantId]: !prev[item.variantId],
                            }))
                          }
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border ${
                            expanded || disc > 0
                              ? "border-[#C5A059] bg-[#F4EFE4] text-[#121212]"
                              : "border-[#E5DFD3] bg-[#F9F6F0] text-[#666666]"
                          }`}
                        >
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform ${
                              expanded ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      </div>

                      {expanded && (
                        <div className="mt-2 grid grid-cols-2 gap-2 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-2">
                          <div>
                            <label className="block text-[10px] font-semibold text-[#666666]">
                              Item Discount (%)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              disabled={!canDiscount}
                              value={
                                item.discountPercent
                                  ? String(item.discountPercent)
                                  : ""
                              }
                              onChange={(e) => {
                                const pct = Math.min(
                                  100,
                                  Math.max(0, Number(e.target.value) || 0)
                                );
                                setEditItems((prev) =>
                                  prev.map((i) =>
                                    i.variantId === item.variantId
                                      ? { ...i, discountPercent: pct }
                                      : i
                                  )
                                );
                              }}
                              placeholder="0%"
                              className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-2 py-1 text-xs disabled:bg-[#F4EFE4]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-[#666666]">
                              Item Flat (₹)
                            </label>
                            <input
                              type="number"
                              min={0}
                              disabled={!canDiscount}
                              value={
                                item.discountFlat ? String(item.discountFlat) : ""
                              }
                              onChange={(e) => {
                                const flat = Math.max(
                                  0,
                                  Number(e.target.value) || 0
                                );
                                setEditItems((prev) =>
                                  prev.map((i) =>
                                    i.variantId === item.variantId
                                      ? { ...i, discountFlat: flat }
                                      : i
                                  )
                                );
                              }}
                              placeholder="0"
                              className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-2 py-1 text-xs disabled:bg-[#F4EFE4]"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Overall % and Flat Discount + Totals */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-y border-[#E5DFD3] py-3">
                <div className="min-w-[180px] flex-1 space-y-2">
                  <div>
                    <label className="block font-semibold text-[#121212]">
                      Overall Discount (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      disabled={!canDiscount}
                      value={editOverallPct}
                      onChange={(e) => setEditOverallPct(e.target.value)}
                      placeholder="e.g. 10"
                      className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-1.5 text-xs disabled:bg-[#F4EFE4]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#121212]">
                      Overall Flat Discount (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={!canDiscount}
                      value={editOverallFlat}
                      onChange={(e) => setEditOverallFlat(e.target.value)}
                      placeholder="e.g. 100"
                      className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-1.5 text-xs disabled:bg-[#F4EFE4]"
                    />
                  </div>
                </div>
                <div className="min-w-[130px] space-y-1 text-right">
                  {showPrices && (
                    <>
                      <p className="text-[11px] text-[#666666]">
                        Subtotal: {formatINR(editSummary.subtotal)}
                      </p>
                      {editSummary.itemDiscountTotal > 0 && (
                        <p className="text-[11px] font-semibold text-[#157A4F]">
                          Item Disc: -{formatINR(editSummary.itemDiscountTotal)}
                        </p>
                      )}
                      {editSummary.overallDiscount > 0 && (
                        <p className="text-[11px] font-semibold text-[#157A4F]">
                          Overall Disc: -{formatINR(editSummary.overallDiscount)}
                        </p>
                      )}
                    </>
                  )}
                  <p className="pt-0.5 text-[11px] text-[#666666]">
                    Grand Total
                  </p>
                  <p className="text-xl font-extrabold text-[#121212]">
                    {showPrices
                      ? formatINR(editSummary.grandTotal)
                      : "Price Hidden"}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] font-bold uppercase text-[#666666]">
                  Payment Mode
                </label>
                <div className="mt-1.5 grid grid-cols-4 gap-2 font-bold">
                  {(["CASH", "UPI", "CARD", "SPLIT"] as OfflinePaymentMode[]).map(
                    (m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setEditPayMode(m)}
                        className={`rounded-[4px] border py-2 ${
                          editPayMode === m
                            ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                            : "border-[#E5DFD3] bg-white text-[#666666]"
                        }`}
                      >
                        {m}
                      </button>
                    )
                  )}
                </div>
                {editPayMode === "SPLIT" && showPrices && (
                  <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="font-semibold">Cash (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={editSplitCash}
                        onChange={(e) => setEditSplitCash(e.target.value)}
                        className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-1.5"
                      />
                    </div>
                    <div>
                      <label className="font-semibold">UPI (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={editSplitUpi}
                        onChange={(e) => setEditSplitUpi(e.target.value)}
                        className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-1.5"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[10.5px] font-bold uppercase text-[#666666]">
                  Bill Note
                </label>
                <input
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="Optional bill note..."
                  className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-2 text-xs text-[#121212] outline-none focus:border-[#C5A059]"
                />
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={editSaving}
                onClick={() => setEditTarget(null)}
                className="rounded-[4px] border border-[#E5DFD3] bg-white px-4 py-2 font-bold text-[#121212]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={editSaving || editItems.length === 0}
                onClick={() => void handleSaveEditBill()}
                className="rounded-[4px] bg-[#121212] px-5 py-2 font-bold uppercase text-[#D4AF37] hover:bg-neutral-800 disabled:opacity-60"
              >
                {editSaving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Bill Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-bill-title"
            className="w-full max-w-sm rounded-[4px] border border-[#E5DFD3] bg-white p-5 text-xs text-[#121212] shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#B91C1C]/10 text-[#B91C1C]">
                <Trash2 className="h-4.5 w-4.5" />
              </span>
              <div>
                <h2
                  id="delete-bill-title"
                  className="font-serif text-base font-bold text-[#121212]"
                >
                  Delete Bill {deleteTarget.billNo}?
                </h2>
                <p className="mt-1 text-[11px] leading-relaxed text-[#666666]">
                  Are you sure you want to permanently delete this bill for{" "}
                  <strong className="text-[#121212]">
                    {deleteTarget.customerName}
                  </strong>
                  ? This will remove the bill and restore its stock back into
                  inventory.
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-4 py-2 font-bold text-[#121212] hover:border-[#121212]"
              >
                Keep Bill
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="rounded-[4px] bg-[#B91C1C] px-4 py-2 font-bold uppercase text-white hover:bg-red-800 disabled:opacity-60"
              >
                {deleting ? "Deleting..." : "Yes, Delete Bill"}
              </button>
            </div>
          </div>
        </div>
      )}

      {printSheetBill && <PrintableReceiptSheet bill={printSheetBill} />}
    </div>
  );
}
