"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  BatteryCharging,
  Calendar,
  ChevronRight,
  Lock,
  RefreshCw,
} from "lucide-react";
import {
  DashboardIcon,
  PrintIcon,
  ReceiptLongIcon,
  ShoppingBagIcon,
} from "@/components/FlutterIcons";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { formatINR } from "@/lib/format";

type QuickRange = "today" | "7d" | "month" | "all" | "custom";

function istTodayKey(offsetDays = 0): string {
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
  ist.setUTCDate(ist.getUTCDate() + offsetDays);
  return ist.toISOString().slice(0, 10);
}

const RANGE_OPTIONS: Array<{ id: QuickRange; label: string }> = [
  { id: "today", label: "Today's Sales" },
  { id: "7d", label: "Last 7 Days" },
  { id: "month", label: "Last Month" },
  { id: "all", label: "All Time" },
  { id: "custom", label: "Custom" },
];

export default function CrmDashboardPage() {
  const {
    isAdmin,
    permissions,
    showAnalytics,
    showTotalSales,
    analytics,
    products,
    customers,
    refreshAll,
    fetchAnalyticsRange,
    updateSettings,
    showToast,
  } = useCrmState();

  const [range, setRange] = useState<QuickRange>("all");
  const [fromDate, setFromDate] = useState(
    analytics?.fromDate || istTodayKey(0)
  );
  const [toDate, setToDate] = useState(
    analytics?.toDate || istTodayKey(0)
  );
  const [filtering, setFiltering] = useState(false);

  const lowStockCount = products.filter((p) => {
    if (p.stockMode === "BOTTLES" || p.stockMode === "ITEMS") {
      return (p.variants ?? []).some(
        (v) => v.isActive !== false && v.stock <= (v.lowStockThreshold ?? 5)
      );
    }
    return (p.stockMl ?? 0) <= (p.lowStockMlThreshold ?? 50);
  }).length;

  if (!isAdmin && !showAnalytics && !showTotalSales) {
    return (
      <div className="amin-card p-8 text-center text-xs">
        <Lock className="mx-auto h-7 w-7 text-[#121212]" />
        <p className="mt-2 font-serif text-xl font-bold text-[#121212]">
          Analytics Restricted
        </p>
        <p className="mt-1 text-[#666666]">
          Dashboard Analytics &amp; Total Sales are restricted by Admin Settings.
        </p>
      </div>
    );
  }

  const handleSelectRange = async (next: QuickRange) => {
    setRange(next);
    if (next === "custom") return;
    setFiltering(true);
    try {
      await fetchAnalyticsRange(next);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not load analytics");
    } finally {
      setFiltering(false);
    }
  };

  const handleApplyCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromDate || !toDate) {
      showToast("Select both From and To dates");
      return;
    }
    setFiltering(true);
    try {
      await fetchAnalyticsRange("custom", fromDate, toDate);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not load range");
    } finally {
      setFiltering(false);
    }
  };

  return (
    <div className="space-y-4 pb-10">
      {/* Header Strip */}
      <div className="crm-hero-strip flex flex-wrap items-center justify-between gap-3 rounded-[4px] p-4 text-white">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-[4px] border border-[#C5A059]/30 bg-white/5 text-[#D4AF37]">
            <DashboardIcon className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-serif text-xl font-bold text-white sm:text-2xl">
              Analytics &amp; Store Controls
            </h1>
            <p className="text-xs text-[#C5A059]">
              Unified Counter POS &amp; Online performance
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            void (range === "custom"
              ? fetchAnalyticsRange("custom", fromDate, toDate)
              : range === "all"
              ? refreshAll()
              : fetchAnalyticsRange(range))
          }
          className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#D4AF37] px-3.5 py-2 text-xs font-bold uppercase text-[#121212] hover:bg-[#C5A059]"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${filtering ? "animate-spin" : ""}`}
          />{" "}
          Refresh
        </button>
      </div>

      {/* Date Range Quick Filter Bar */}
      {showAnalytics && showTotalSales && (
        <section className="amin-card space-y-3 p-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => void handleSelectRange(opt.id)}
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
            <form
              onSubmit={handleApplyCustom}
              className="flex flex-wrap items-end gap-3 border-t border-[#E5DFD3] pt-3 text-xs"
            >
              <div>
                <label className="block text-[10px] font-bold uppercase text-[#666666]">
                  From Date
                </label>
                <input
                  type="date"
                  required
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
                  required
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="mt-1 rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-1.5 text-xs text-[#121212] outline-none focus:border-[#C5A059]"
                />
              </div>
              <button
                type="submit"
                disabled={filtering}
                className="rounded-[4px] bg-[#121212] px-4 py-2 text-[11px] font-bold uppercase text-[#D4AF37] hover:bg-neutral-800 disabled:opacity-50"
              >
                {filtering ? "Loading..." : "Apply Range"}
              </button>
            </form>
          )}
        </section>
      )}

      {/* Flutter OwnerHubScreen Obsidian Snapshot */}
      {showAnalytics && showTotalSales ? (
        <div className="space-y-3">
          <div className="crm-hero-strip rounded-[4px] p-5 text-white">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#D4AF37]">
              OWNER ANALYTICS SNAPSHOT
            </p>
            <p className="mt-1.5 font-serif text-3xl font-bold text-white">
              {formatINR(analytics?.combinedTotal ?? 0)}
            </p>
            <p className="mt-1 text-xs text-[#CCCCCC]">
              Combined Revenue (
              {(analytics?.onlineOrdersCount ?? 0) +
                (analytics?.offlineBillsCount ?? 0)}{" "}
              txns)
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="amin-card p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#666666]">
                <ShoppingBagIcon className="h-4 w-4 text-[#121212]" /> Online
                Orders
              </p>
              <p className="mt-2 font-serif text-2xl font-bold text-[#121212]">
                {formatINR(analytics?.onlineTotal ?? 0)}
              </p>
              <p className="mt-1 text-[11px] text-[#666666]">
                {analytics?.onlineOrdersCount ?? 0} online orders
              </p>
            </div>

            <div className="amin-card p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#666666]">
                <ReceiptLongIcon className="h-4 w-4 text-[#121212]" /> Counter
                CRM
              </p>
              <p className="mt-2 font-serif text-2xl font-bold text-[#121212]">
                {formatINR(analytics?.offlineTotal ?? 0)}
              </p>
              <p className="mt-1 text-[11px] text-[#666666]">
                {analytics?.offlineBillsCount ?? 0} bills created
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="amin-card flex items-center gap-3 p-5 text-xs">
          <Lock className="h-5 w-5 shrink-0 text-[#121212]" />
          <p className="font-semibold text-[#666666]">
            Analytics &amp; Total Sales are restricted for Manager logins by Admin
            Settings.
          </p>
        </div>
      )}

      {/* Quick Store Totals */}
      <div className="grid gap-3 text-xs sm:grid-cols-3">
        <div className="amin-card p-4">
          <p className="text-[11px] font-semibold uppercase text-[#666666]">
            Active Fragrances
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#121212]">
            {products.length}
          </p>
        </div>
        <div className="amin-card p-4">
          <p className="text-[11px] font-semibold uppercase text-[#666666]">
            Registered Customers
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#121212]">
            {customers.length}
          </p>
        </div>
        <div className="amin-card p-4">
          <p className="text-[11px] font-semibold uppercase text-[#666666]">
            Low Stock Items (&le;50ml)
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#B45309]">
            {lowStockCount}
          </p>
        </div>
      </div>

      {/* Flutter Operational Controls */}
      <section className="space-y-2.5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#666666]">
          OPERATIONAL CONTROLS
        </p>

        <Link
          href="/settings"
          className="amin-card flex items-center justify-between p-3.5 text-xs hover:border-[#C5A059]"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-[4px] bg-[#F4EFE4] text-[#121212]">
              <PrintIcon className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="font-bold text-[#121212]">
                Thermal Printer Setup &amp; Staff Controls
              </p>
              <p className="text-[11px] text-[#666666]">
                Configure remembered paper width &amp; permissions
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-[#666666]" />
        </Link>

        {isAdmin && (
          <div className="amin-card flex items-center justify-between p-3.5 text-xs">
            <div>
              <p className="font-bold text-[#121212]">
                Allow Helpers to Apply Discounts
              </p>
              <p className="text-[11px] text-[#666666]">
                Lets Manager accounts add ₹ discounts during checkout
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={permissions.canApplyDiscounts}
              onClick={() =>
                void updateSettings({
                  managerPermissions: {
                    ...permissions,
                    canApplyDiscounts: !permissions.canApplyDiscounts,
                  },
                })
              }
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                permissions.canApplyDiscounts ? "bg-[#157A4F]" : "bg-[#E5DFD3]"
              }`}
            >
              <span
                className={`block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow transition-transform ${
                  permissions.canApplyDiscounts
                    ? "translate-x-5.5"
                    : "translate-x-0.5"
                }`}
              />
            </button>
          </div>
        )}
      </section>

      {/* Flutter OEM Battery Guide */}
      <section className="amin-card space-y-2.5 p-4 text-xs">
        <div className="flex items-center gap-2 text-[#121212]">
          <BatteryCharging className="h-4 w-4 text-[#9C7A38]" />
          <h2 className="font-bold">Background Sync &amp; OEM Battery Guide</h2>
        </div>
        <div className="divide-y divide-[#E5DFD3] text-[11px]">
          <div className="py-2">
            <span className="font-bold text-[#121212]">
              Xiaomi / Redmi / POCO:{" "}
            </span>
            <span className="text-[#666666]">
              App Info &rarr; Battery Saver &rarr; Set &quot;No
              Restrictions&quot; + Enable Autostart
            </span>
          </div>
          <div className="py-2">
            <span className="font-bold text-[#121212]">Vivo / iQOO: </span>
            <span className="text-[#666666]">
              Settings &rarr; Battery &rarr; Background Power Consumption &rarr;
              Allow High Usage
            </span>
          </div>
          <div className="py-2">
            <span className="font-bold text-[#121212]">
              OnePlus / Realme / Oppo:{" "}
            </span>
            <span className="text-[#666666]">
              App Info &rarr; Battery Usage &rarr; Allow Background Activity
              &amp; Auto-launch
            </span>
          </div>
          <div className="pt-2">
            <span className="font-bold text-[#121212]">Samsung: </span>
            <span className="text-[#666666]">
              App Info &rarr; Battery &rarr; Select &quot;Unrestricted&quot;
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
