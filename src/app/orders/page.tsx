"use client";

import React from "react";
import { Lock, RefreshCw } from "lucide-react";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { formatDateIST, formatINR } from "@/lib/format";

const STATUSES = ["PLACED", "CONFIRMED", "PACKED", "SHIPPED", "DELIVERED", "CANCELLED"];

export default function CrmOrdersPage() {
  const {
    isAdmin,
    permissions,
    showPrices,
    onlineOrders,
    updateOrderStatus,
    refreshAll,
  } = useCrmState();

  if (!isAdmin && !permissions.canManageOrders) {
    return (
      <div className="rounded-xl border border-[#E5DFD3] bg-white p-8 text-center text-xs">
        <Lock className="mx-auto h-7 w-7 text-[#C5A059]" />
        <p className="mt-2 font-serif text-xl font-bold">Orders Restricted</p>
        <p className="mt-1 text-neutral-500">
          Online orders are hidden by Admin Settings.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#121212] p-4 text-white">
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
          className="inline-flex items-center gap-1.5 rounded bg-[#D4AF37] px-3.5 py-2 text-xs font-bold uppercase text-[#121212]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {onlineOrders.length === 0 ? (
        <div className="rounded-xl border border-[#E5DFD3] bg-white p-10 text-center text-xs text-neutral-500">
          No online orders yet.
        </div>
      ) : (
        <div className="space-y-3">
          {onlineOrders.map((ord) => (
            <div
              key={ord.id}
              className="rounded-xl border border-[#E5DFD3] bg-white p-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <p className="font-bold text-sm">{ord.orderNo}</p>
                <span className="rounded bg-[#F9F6F0] px-2.5 py-1 text-[10px] font-bold uppercase">
                  {ord.orderStatus}
                </span>
              </div>
              <p className="mt-1 font-semibold">
                {ord.customerName} • {ord.customerPhone}
              </p>
              <p className="mt-1 text-neutral-600">{ord.itemsSummary}</p>
              <p className="mt-1 text-[11px] text-neutral-500">
                {ord.addressText} • {formatDateIST(ord.createdAt)}
              </p>

              <div className="mt-3 flex items-center justify-between border-t border-[#F4EFE4] pt-2.5">
                <span className="text-base font-extrabold">
                  {showPrices ? formatINR(ord.total) : "Price Hidden"}
                </span>
                <select
                  value={ord.orderStatus}
                  onChange={(e) => void updateOrderStatus(ord.id, e.target.value)}
                  className="rounded border border-[#E5DFD3] bg-[#F9F6F0] px-2.5 py-1.5 text-xs font-semibold"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

