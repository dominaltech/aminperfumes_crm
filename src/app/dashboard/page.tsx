"use client";

import React from "react";
import { BarChart3, Lock, Receipt, RefreshCw, ShoppingBag } from "lucide-react";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { formatINR } from "@/lib/format";

export default function CrmDashboardPage() {
  const {
    showAnalytics,
    showTotalSales,
    analytics,
    products,
    customers,
    refreshAll,
  } = useCrmState();

  const lowStockCount = products
    .flatMap((p) => p.variants)
    .filter((v) => v.stock <= v.lowStockThreshold).length;

  return (
    <div className="space-y-4">
      <div className="crm-hero-strip flex flex-wrap items-center justify-between gap-3 rounded-xl p-4 text-white">
        <div>
          <h1 className="font-serif text-2xl font-bold">CRM Analytics</h1>
          <p className="text-xs text-neutral-300">
            Unified Counter POS &amp; Storefront performance metrics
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

      {showAnalytics && showTotalSales ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="crm-hero-strip rounded-xl p-5 text-white">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#D4AF37]">
              <BarChart3 className="h-3.5 w-3.5" /> Combined Revenue
            </p>
            <p className="mt-2 font-serif text-3xl font-bold">
              {formatINR(analytics?.combinedTotal ?? 0)}
            </p>
            <p className="mt-1 text-[11px] text-neutral-300">
              {(analytics?.onlineOrdersCount ?? 0) +
                (analytics?.offlineBillsCount ?? 0)}{" "}
              active transactions
            </p>
          </div>

          <div className="rounded-xl border border-black/10 bg-white p-5">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-neutral-500">
              <ShoppingBag className="h-3.5 w-3.5 text-[#0A0A0B]" /> Online Orders
            </p>
            <p className="mt-2 font-serif text-2xl font-bold text-[#0A0A0B]">
              {formatINR(analytics?.onlineTotal ?? 0)}
            </p>
            <p className="mt-1 text-[11px] text-neutral-500">
              {analytics?.onlineOrdersCount ?? 0} storefront orders
            </p>
          </div>

          <div className="rounded-xl border border-black/10 bg-white p-5">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-neutral-500">
              <Receipt className="h-3.5 w-3.5 text-[#0A0A0B]" /> Counter CRM Bills
            </p>
            <p className="mt-2 font-serif text-2xl font-bold text-[#0A0A0B]">
              {formatINR(analytics?.offlineTotal ?? 0)}
            </p>
            <p className="mt-1 text-[11px] text-neutral-500">
              {analytics?.offlineBillsCount ?? 0} counter receipts
            </p>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-black/10 bg-white p-5 text-xs">
          <Lock className="h-5 w-5 shrink-0 text-[#0A0A0B]" />
          <p className="font-semibold text-neutral-700">
            Analytics &amp; Total Sales are restricted for Manager logins by Admin
            Settings.
          </p>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3 text-xs">
        <div className="rounded-xl border border-black/10 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase text-neutral-500">
            Active Fragrances
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#0A0A0B]">
            {products.length}
          </p>
        </div>
        <div className="rounded-xl border border-black/10 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase text-neutral-500">
            Registered Customers
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#0A0A0B]">
            {customers.length}
          </p>
        </div>
        <div className="rounded-xl border border-black/10 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase text-neutral-500">
            Low Stock Variants
          </p>
          <p className="mt-1 text-2xl font-extrabold text-amber-700">
            {lowStockCount}
          </p>
        </div>
      </div>
    </div>
  );
}
