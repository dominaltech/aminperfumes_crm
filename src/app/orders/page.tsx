"use client";

import React, { useMemo, useState } from "react";
import { Eye, Lock, RefreshCw, Search, X } from "lucide-react";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { formatDateIST, formatINR } from "@/lib/format";
import { OnlineOrderRecord } from "@/lib/types";

const STATUSES = [
  "ALL",
  "PLACED",
  "CONFIRMED",
  "PACKED",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
] as const;

export default function CrmOrdersPage() {
  const {
    isAdmin,
    permissions,
    showPrices,
    onlineOrders,
    updateOrderStatus,
    refreshAll,
  } = useCrmState();

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<(typeof STATUSES)[number]>("ALL");
  const [selectedOrder, setSelectedOrder] = useState<OnlineOrderRecord | null>(
    null
  );

  const filtered = useMemo(() => {
    return onlineOrders.filter((ord) => {
      if (statusFilter !== "ALL" && ord.orderStatus !== statusFilter) {
        return false;
      }
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          ord.orderNo.toLowerCase().includes(q) ||
          ord.customerName.toLowerCase().includes(q) ||
          ord.customerPhone.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [onlineOrders, statusFilter, query]);

  if (!isAdmin && !permissions.canManageOrders) {
    return (
      <div className="rounded-xl border border-black/10 bg-white p-8 text-center text-xs">
        <Lock className="mx-auto h-7 w-7 text-[#0A0A0B]" />
        <p className="mt-2 font-serif text-xl font-bold">Orders Restricted</p>
        <p className="mt-1 text-neutral-500">
          Online orders are hidden by Admin Settings.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="crm-hero-strip flex flex-wrap items-center justify-between gap-3 rounded-xl p-4 text-white">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-[#D4AF37]">
            Live Storefront Orders
          </p>
          <p className="mt-0.5 text-xs text-neutral-300">
            Synced directly from Supabase PostgreSQL
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshAll()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-bold uppercase text-[#0A0A0B] hover:bg-neutral-200"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      <div className="space-y-3 rounded-xl border border-black/10 bg-white p-3.5">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order no, customer, or phone..."
            className="w-full rounded-lg border border-black/15 bg-white py-2 pl-9 pr-3 text-xs text-[#0A0A0B] outline-none focus:border-black"
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`shrink-0 rounded-full px-3 py-1 text-[10.5px] font-bold uppercase ${
                statusFilter === s
                  ? "bg-[#0A0A0B] text-white"
                  : "border border-black/15 bg-white text-neutral-700 hover:border-black"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-black/10 bg-white p-10 text-center text-xs text-neutral-500">
          No matching online orders.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((ord) => (
            <div
              key={ord.id}
              className="rounded-xl border border-black/10 bg-white p-4 text-xs shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-sm font-bold text-[#0A0A0B]">
                  {ord.orderNo}
                </p>
                <span className="rounded-full border border-black/15 bg-neutral-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#0A0A0B]">
                  {ord.orderStatus}
                </span>
              </div>
              <p className="mt-1 font-semibold">
                {ord.customerName} &middot; {ord.customerPhone}
              </p>
              <p className="mt-1 text-neutral-700">{ord.itemsSummary}</p>
              <p className="mt-1 text-[11px] text-neutral-500">
                {ord.addressText} &middot; {formatDateIST(ord.createdAt)}
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-2.5">
                <span className="text-base font-extrabold text-[#0A0A0B]">
                  {showPrices ? formatINR(ord.total) : "Price Hidden"}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(ord)}
                    className="inline-flex items-center gap-1 rounded-lg border border-black/15 px-3 py-1.5 font-semibold hover:border-black"
                  >
                    <Eye className="h-3.5 w-3.5" /> Details
                  </button>
                  <select
                    value={ord.orderStatus}
                    onChange={(e) =>
                      void updateOrderStatus(ord.id, e.target.value)
                    }
                    className="rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0A0A0B]"
                  >
                    {STATUSES.filter((s) => s !== "ALL").map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl border border-black/10 bg-white p-5 text-xs text-[#0A0A0B] shadow-2xl">
            <div className="flex items-center justify-between border-b border-black/10 pb-3">
              <h2 className="font-serif text-lg font-bold">
                Order {selectedOrder.orderNo}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5">
              <p>
                <span className="font-bold">Customer:</span>{" "}
                {selectedOrder.customerName} ({selectedOrder.customerPhone})
              </p>
              <p>
                <span className="font-bold">Items:</span>{" "}
                {selectedOrder.itemsSummary}
              </p>
              <p>
                <span className="font-bold">Shipping Address:</span>{" "}
                {selectedOrder.addressText || "Not provided"}
              </p>
              <p>
                <span className="font-bold">Payment Status:</span>{" "}
                {selectedOrder.paymentStatus}
              </p>
              <p>
                <span className="font-bold">Order Status:</span>{" "}
                {selectedOrder.orderStatus}
              </p>
              <p>
                <span className="font-bold">Total:</span>{" "}
                {showPrices ? formatINR(selectedOrder.total) : "Price Hidden"}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
