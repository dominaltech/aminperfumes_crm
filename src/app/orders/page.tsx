"use client";

import React, { useMemo, useState } from "react";
import { Eye, Lock, RefreshCw, Search, X } from "lucide-react";
import { ShoppingBagIcon } from "@/components/FlutterIcons";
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
      <div className="amin-card p-8 text-center text-xs">
        <Lock className="mx-auto h-7 w-7 text-[#121212]" />
        <p className="mt-2 font-serif text-xl font-bold text-[#121212]">
          Orders Restricted
        </p>
        <p className="mt-1 text-[#666666]">
          Online orders are hidden by Admin Settings.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-10">
      <div className="crm-hero-strip flex flex-wrap items-center justify-between gap-3 rounded-[4px] p-4 text-white">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-[4px] border border-[#C5A059]/30 bg-white/5 text-[#D4AF37]">
            <ShoppingBagIcon className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-serif text-xl font-bold text-white sm:text-2xl">
              Online Storefront Orders
            </h1>
            <p className="text-xs text-[#C5A059]">
              Live order queue &amp; fulfillment tracking
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void refreshAll()}
          className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#D4AF37] px-3.5 py-2 text-xs font-bold uppercase text-[#121212] hover:bg-[#C5A059]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      <div className="amin-card space-y-3 p-3.5">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#666666]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order no, customer, or phone..."
            className="w-full rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] py-2 pl-9 pr-3 text-xs text-[#121212] outline-none focus:border-[#C5A059] focus:bg-white"
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`shrink-0 rounded-[4px] px-3 py-1 text-[10.5px] font-bold uppercase transition-colors ${
                statusFilter === s
                  ? "bg-[#121212] text-[#D4AF37]"
                  : "border border-[#E5DFD3] bg-white text-[#666666] hover:border-[#121212]"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="amin-card p-10 text-center text-xs text-[#666666]">
          No matching online orders.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((ord) => (
            <div key={ord.id} className="amin-card p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-sm font-bold text-[#121212]">
                  {ord.orderNo}
                </p>
                <span className="rounded-[4px] border border-[#E5DFD3] bg-[#F4EFE4] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#121212]">
                  {ord.orderStatus}
                </span>
              </div>
              <p className="mt-1 font-semibold text-[#121212]">
                {ord.customerName} &middot; {ord.customerPhone}
              </p>
              <p className="mt-1 text-[#121212]">{ord.itemsSummary}</p>
              <p className="mt-1 text-[11px] text-[#666666]">
                {ord.addressText} &middot; {formatDateIST(ord.createdAt)}
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DFD3] pt-2.5">
                <span className="text-base font-extrabold text-[#121212]">
                  {showPrices ? formatINR(ord.total) : "Price Hidden"}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(ord)}
                    className="inline-flex items-center gap-1 rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-1.5 font-semibold text-[#121212] hover:border-[#121212]"
                  >
                    <Eye className="h-3.5 w-3.5" /> Details
                  </button>
                  <select
                    value={ord.orderStatus}
                    onChange={(e) =>
                      void updateOrderStatus(ord.id, e.target.value)
                    }
                    className="rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#121212]"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-5 text-xs text-[#121212] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E5DFD3] pb-3">
              <h2 className="font-serif text-lg font-bold">
                Order {selectedOrder.orderNo}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close details"
                className="rounded-[4px] p-1 text-[#666666] hover:bg-white hover:text-[#121212]"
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
