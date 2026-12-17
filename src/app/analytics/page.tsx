"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Award,
  BarChart3,
  Calendar,
  Clock,
  CreditCard,
  Layers,
  Lock,
  Percent,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Users,
} from "lucide-react";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { formatINR } from "@/lib/format";

type QuickRange = "today" | "7d" | "month" | "all" | "custom";

const RANGE_OPTIONS: Array<{ id: QuickRange; label: string }> = [
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 Days" },
  { id: "month", label: "Last 30 Days" },
  { id: "all", label: "All Time" },
  { id: "custom", label: "Custom" },
];

function istKey(offsetDays = 0): string {
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
  ist.setUTCDate(ist.getUTCDate() + offsetDays);
  return ist.toISOString().slice(0, 10);
}

function toIstDay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function toIstHour(iso: string): number {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 12;
  const hStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    hour12: false,
  }).format(d);
  return Math.min(23, Math.max(0, parseInt(hStr, 10) || 0));
}

function DonutChart({
  segments,
  centerTitle,
  centerSubtitle,
}: {
  segments: Array<{ label: string; value: number; color: string }>;
  centerTitle: string;
  centerSubtitle: string;
}) {
  const total = segments.reduce((s, x) => s + Math.max(0, x.value), 0);
  const r = 46;
  const circ = 2 * Math.PI * r;
  let acc = 0;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative h-32 w-32 shrink-0">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke="#EFE9DD"
            strokeWidth="14"
          />
          {total > 0 &&
            segments.map((seg) => {
              const frac = Math.max(0, seg.value) / total;
              const dash = frac * circ;
              const offset = -acc * circ;
              acc += frac;
              return (
                <circle
                  key={seg.label}
                  cx="60"
                  cy="60"
                  r={r}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="14"
                  strokeDasharray={`${dash} ${circ}`}
                  strokeDashoffset={offset}
                  strokeLinecap="butt"
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-sm font-extrabold text-[#121212]">
            {centerTitle}
          </span>
          <span className="text-[9.5px] font-semibold uppercase tracking-wider text-[#666666]">
            {centerSubtitle}
          </span>
        </div>
      </div>

      <div className="w-full flex-1 space-y-1.5 text-xs">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          return (
            <div
              key={seg.label}
              className="flex items-center justify-between gap-2 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-2.5 py-1.5"
            >
              <span className="flex items-center gap-2 font-semibold text-[#121212]">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                {seg.label}
              </span>
              <span className="font-bold text-[#121212]">
                {pct}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function CrmAnalyticsPage() {
  const {
    loading,
    isAdmin,
    showAnalytics,
    showTotalSales,
    showPrices,
    bills,
    onlineOrders,
    products,
    customers,
    pendingOfflineCount,
    refreshAll,
  } = useCrmState();

  const [range, setRange] = useState<QuickRange>("all");
  const [fromDate, setFromDate] = useState(() => istKey(-6));
  const [toDate, setToDate] = useState(() => istKey(0));

  const startKey =
    range === "today"
      ? istKey(0)
      : range === "7d"
      ? istKey(-6)
      : range === "month"
      ? istKey(-29)
      : range === "custom"
      ? fromDate
      : "";
  const endKey =
    range === "today" || range === "7d" || range === "month"
      ? istKey(0)
      : range === "custom"
      ? toDate
      : "";

  const analyticsData = useMemo(() => {
    const inRange = (iso: string) => {
      if (!startKey && !endKey) return true;
      const d = toIstDay(iso);
      if (!d) return false;
      if (startKey && d < startKey) return false;
      if (endKey && d > endKey) return false;
      return true;
    };

    const rangeBills = bills.filter((b) => inRange(b.createdAt));
    const activeBills = rangeBills.filter((b) => b.status !== "CANCELLED");
    const cancelledBills = rangeBills.filter((b) => b.status === "CANCELLED");
    const rangeOrders = onlineOrders.filter(
      (o) => inRange(o.createdAt) && o.orderStatus !== "CANCELLED"
    );

    // 1. Top 5 Selling Items (from Counter Bills)
    const itemStats = new Map<
      string,
      { name: string; qty: number; revenue: number; subtitle: string }
    >();
    let totalUnitsSold = 0;
    for (const b of activeBills) {
      for (const it of b.items) {
        totalUnitsSold += it.qty;
        const key = it.productName;
        const cur = itemStats.get(key) ?? {
          name: it.productName,
          qty: 0,
          revenue: 0,
          subtitle: it.mlSize,
        };
        cur.qty += it.qty;
        cur.revenue += (it.unitPrice ?? 0) * it.qty;
        itemStats.set(key, cur);
      }
    }
    const top5Items = Array.from(itemStats.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    // 2. Counter vs Online Revenue & Volume
    const offlineRev = activeBills.reduce((s, b) => s + (b.total ?? 0), 0);
    const onlineRev = rangeOrders.reduce((s, o) => s + (o.total ?? 0), 0);
    const combinedRev = offlineRev + onlineRev;

    // 3. 7-Day Daily Trend (last 7 days anchored to today)
    const last7Days: Array<{ key: string; label: string; count: number; total: number }> = [];
    for (let i = -6; i <= 0; i += 1) {
      const k = istKey(i);
      const dayNum = k.slice(8, 10);
      const dayBills = bills.filter(
        (b) => b.status !== "CANCELLED" && toIstDay(b.createdAt) === k
      );
      const dayOrders = onlineOrders.filter(
        (o) => o.orderStatus !== "CANCELLED" && toIstDay(o.createdAt) === k
      );
      last7Days.push({
        key: k,
        label: i === 0 ? "Today" : dayNum,
        count: dayBills.length + dayOrders.length,
        total:
          dayBills.reduce((s, b) => s + (b.total ?? 0), 0) +
          dayOrders.reduce((s, o) => s + (o.total ?? 0), 0),
      });
    }

    // 4. Payment Mode Split
    const payCounts = { UPI: 0, CASH: 0, CARD: 0, SPLIT: 0 };
    for (const b of activeBills) {
      if (b.paymentMode === "CASH") payCounts.CASH += 1;
      else if (b.paymentMode === "CARD") payCounts.CARD += 1;
      else if (b.paymentMode === "SPLIT") payCounts.SPLIT += 1;
      else payCounts.UPI += 1;
    }

    // 5. Catalog Mix (Attars ML vs Perfume Bottles vs Individual Items)
    const catalogMix = {
      ML_POOL: products.filter(
        (p) => !p.stockMode || p.stockMode === "ML_POOL"
      ).length,
      BOTTLES: products.filter((p) => p.stockMode === "BOTTLES").length,
      ITEMS: products.filter((p) => p.stockMode === "ITEMS").length,
    };

    // 6. Top 5 Repeat Customers
    const topCustomers = customers
      .slice()
      .sort((a, b) => (b.visitsCount ?? 0) - (a.visitsCount ?? 0))
      .slice(0, 5);

    // 7. Peak Shop Hours (Morning 6-12, Afternoon 12-17, Evening 17-21, Night 21-6)
    const hourBuckets = [
      { label: "Morning (6-12)", count: 0 },
      { label: "Afternoon (12-17)", count: 0 },
      { label: "Evening (17-21)", count: 0 },
      { label: "Late (21-6)", count: 0 },
    ];
    for (const b of activeBills) {
      const h = toIstHour(b.createdAt);
      if (h >= 6 && h < 12) hourBuckets[0].count += 1;
      else if (h >= 12 && h < 17) hourBuckets[1].count += 1;
      else if (h >= 17 && h < 21) hourBuckets[2].count += 1;
      else hourBuckets[3].count += 1;
    }

    // 8. Average Basket & Peak Bill
    const avgBillValue =
      activeBills.length > 0 ? Math.round(offlineRev / activeBills.length) : 0;
    const avgItemsPerBill =
      activeBills.length > 0
        ? (totalUnitsSold / activeBills.length).toFixed(1)
        : "0";
    const highestBill = activeBills.reduce(
      (max, b) => ((b.total ?? 0) > max ? b.total ?? 0 : max),
      0
    );

    // 9. Low-Stock Inventory Alerts
    const lowStockList = products.filter((p) => {
      if (p.stockMode === "BOTTLES" || p.stockMode === "ITEMS") {
        return (p.variants ?? []).some(
          (v) => v.isActive !== false && v.stock <= (v.lowStockThreshold ?? 5)
        );
      }
      return (p.stockMl ?? 0) <= (p.lowStockMlThreshold ?? 50);
    });

    // 10. Discount, Cancellation & Staff Performance
    const totalDiscount = activeBills.reduce(
      (s, b) => s + (b.discount ?? 0),
      0
    );
    const staffPerfMap = new Map<string, { name: string; count: number; total: number }>();
    for (const b of activeBills) {
      const key = b.createdBy || "Staff";
      const cur = staffPerfMap.get(key) ?? { name: key, count: 0, total: 0 };
      cur.count += 1;
      cur.total += b.total ?? 0;
      staffPerfMap.set(key, cur);
    }
    const staffLeaderboard = Array.from(staffPerfMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);

    return {
      activeBills,
      cancelledBills,
      rangeOrders,
      top5Items,
      offlineRev,
      onlineRev,
      combinedRev,
      last7Days,
      payCounts,
      catalogMix,
      topCustomers,
      hourBuckets,
      avgBillValue,
      avgItemsPerBill,
      highestBill,
      lowStockList,
      totalDiscount,
      staffLeaderboard,
    };
  }, [bills, onlineOrders, products, customers, startKey, endKey]);

  if (!isAdmin && !showAnalytics && !showTotalSales) {
    return (
      <div className="amin-card p-8 text-center text-xs">
        <Lock className="mx-auto h-7 w-7 text-[#121212]" />
        <p className="mt-2 font-serif text-xl font-bold text-[#121212]">
          Analytics Restricted
        </p>
        <p className="mt-1 text-[#666666]">
          Analytics is hidden for Manager logins by Admin Settings.
        </p>
      </div>
    );
  }

  const maxTrendMetric = Math.max(
    1,
    ...analyticsData.last7Days.map((d) =>
      showPrices && showTotalSales ? d.total : d.count
    )
  );
  const maxTopQty = Math.max(1, ...(analyticsData.top5Items.map((i) => i.qty)));
  const maxHourCount = Math.max(
    1,
    ...analyticsData.hourBuckets.map((h) => h.count)
  );

  return (
    <div className="space-y-4 pb-12">
      {/* Header Strip */}
      <div className="crm-hero-strip flex flex-wrap items-center justify-between gap-3 rounded-[4px] p-4 text-white">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-[4px] border border-[#C5A059]/30 bg-white/5 text-[#D4AF37]">
            <BarChart3 className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-serif text-xl font-bold text-white sm:text-2xl">
              10-Point Business Analytics
            </h1>
            <p className="text-xs text-[#C5A059]">
              Top sellers, channel circle diagrams, hourly rush &amp; stock velocity
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void refreshAll(true)}
          className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#D4AF37] px-3.5 py-2 text-xs font-bold uppercase text-[#121212] hover:bg-[#C5A059]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Sync Latest
        </button>
      </div>

      {/* Date Range Filters */}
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
                className="mt-1 rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-1.5 text-xs text-[#121212]"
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
                className="mt-1 rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-1.5 text-xs text-[#121212]"
              />
            </div>
          </div>
        )}
      </section>

      {/* Responsive Grid for All 10 Analytics Modules */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* 1. Top 5 Selling Items */}
        <section className="amin-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif text-base font-bold text-[#121212]">
              <Award className="h-4 w-4 text-[#C5A059]" />
              1. Top 5 Selling Items
            </h2>
            <span className="text-[10px] font-bold uppercase text-[#666666]">
              By Units Sold
            </span>
          </div>
          {analyticsData.top5Items.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#666666]">
              No sales recorded in this period yet.
            </p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {analyticsData.top5Items.map((it, idx) => {
                const widthPct = Math.round((it.qty / maxTopQty) * 100);
                return (
                  <div key={it.name} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-bold text-[#121212]">
                        {idx + 1}. {it.name}
                      </span>
                      <span className="shrink-0 font-semibold text-[#666666]">
                        {it.qty} sold
                        {showPrices && showTotalSales
                          ? ` · ${formatINR(it.revenue)}`
                          : ""}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFE9DD]">
                      <div
                        className="h-full rounded-full bg-[#121212]"
                        style={{
                          width: `${Math.max(8, widthPct)}%`,
                          backgroundColor: idx === 0 ? "#C5A059" : "#121212",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 2. Channel Circle Diagram (Counter vs Online) */}
        <section className="amin-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif text-base font-bold text-[#121212]">
              <ShoppingBag className="h-4 w-4 text-[#C5A059]" />
              2. Counter vs Online Channel Split
            </h2>
            <span className="text-[10px] font-bold uppercase text-[#666666]">
              Circle Diagram
            </span>
          </div>
          <DonutChart
            centerTitle={
              showPrices && showTotalSales
                ? formatINR(analyticsData.combinedRev)
                : String(
                    analyticsData.activeBills.length +
                      analyticsData.rangeOrders.length
                  )
            }
            centerSubtitle={
              showPrices && showTotalSales ? "Total Sales" : "Total Orders"
            }
            segments={[
              {
                label: `Counter POS (${analyticsData.activeBills.length})`,
                value:
                  showPrices && showTotalSales
                    ? analyticsData.offlineRev
                    : analyticsData.activeBills.length,
                color: "#121212",
              },
              {
                label: `Website Online (${analyticsData.rangeOrders.length})`,
                value:
                  showPrices && showTotalSales
                    ? analyticsData.onlineRev
                    : analyticsData.rangeOrders.length,
                color: "#C5A059",
              },
            ]}
          />
        </section>

        {/* 3. 7-Day Daily Sales Bar Graph */}
        <section className="amin-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif text-base font-bold text-[#121212]">
              <TrendingUp className="h-4 w-4 text-[#C5A059]" />
              3. 7-Day Sales Momentum Graph
            </h2>
            <span className="text-[10px] font-bold uppercase text-[#666666]">
              Daily IST
            </span>
          </div>
          <div className="flex h-40 items-end justify-between gap-2 border-b border-[#E5DFD3] pt-4">
            {analyticsData.last7Days.map((day) => {
              const metric =
                showPrices && showTotalSales ? day.total : day.count;
              const barPct = Math.round((metric / maxTrendMetric) * 100);
              return (
                <div
                  key={day.key}
                  className="flex flex-1 flex-col items-center justify-end gap-1 h-full"
                >
                  <span className="text-[9.5px] font-bold text-[#121212]">
                    {metric > 0
                      ? showPrices && showTotalSales
                        ? `₹${Math.round(metric / 1000) >= 1 ? `${(metric / 1000).toFixed(1)}k` : metric}`
                        : metric
                      : ""}
                  </span>
                  <div className="flex w-full max-w-[34px] flex-1 items-end">
                    <div
                      className="w-full rounded-t-[4px] transition-all"
                      style={{
                        height: `${Math.max(4, barPct)}%`,
                        backgroundColor:
                          day.label === "Today" ? "#C5A059" : "#121212",
                      }}
                    />
                  </div>
                  <span className="pb-1 text-[10px] font-semibold text-[#666666]">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4. Payment Mode Circle Diagram */}
        <section className="amin-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif text-base font-bold text-[#121212]">
              <CreditCard className="h-4 w-4 text-[#C5A059]" />
              4. Payment Mode Distribution
            </h2>
            <span className="text-[10px] font-bold uppercase text-[#666666]">
              Circle Diagram
            </span>
          </div>
          <DonutChart
            centerTitle={String(analyticsData.activeBills.length)}
            centerSubtitle="Bills"
            segments={[
              {
                label: `UPI (${analyticsData.payCounts.UPI})`,
                value: analyticsData.payCounts.UPI,
                color: "#157A4F",
              },
              {
                label: `Cash (${analyticsData.payCounts.CASH})`,
                value: analyticsData.payCounts.CASH,
                color: "#121212",
              },
              {
                label: `Card / Split (${analyticsData.payCounts.CARD + analyticsData.payCounts.SPLIT})`,
                value: analyticsData.payCounts.CARD + analyticsData.payCounts.SPLIT,
                color: "#C5A059",
              },
            ]}
          />
        </section>

        {/* 5. Inventory Composition */}
        <section className="amin-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif text-base font-bold text-[#121212]">
              <Layers className="h-4 w-4 text-[#C5A059]" />
              5. Catalog Format Mix
            </h2>
            <span className="text-[10px] font-bold uppercase text-[#666666]">
              {products.length} Active SKUs
            </span>
          </div>
          <DonutChart
            centerTitle={String(products.length)}
            centerSubtitle="Products"
            segments={[
              {
                label: `Attars (ML) · ${analyticsData.catalogMix.ML_POOL}`,
                value: analyticsData.catalogMix.ML_POOL,
                color: "#C5A059",
              },
              {
                label: `Perfume Bottles · ${analyticsData.catalogMix.BOTTLES}`,
                value: analyticsData.catalogMix.BOTTLES,
                color: "#121212",
              },
              {
                label: `Other Items · ${analyticsData.catalogMix.ITEMS}`,
                value: analyticsData.catalogMix.ITEMS,
                color: "#157A4F",
              },
            ]}
          />
        </section>

        {/* 6. Peak Store Hours */}
        <section className="amin-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif text-base font-bold text-[#121212]">
              <Clock className="h-4 w-4 text-[#C5A059]" />
              6. Peak Store Hours
            </h2>
            <span className="text-[10px] font-bold uppercase text-[#666666]">
              Rush Windows
            </span>
          </div>
          <div className="space-y-2.5 text-xs">
            {analyticsData.hourBuckets.map((hb) => {
              const pct = Math.round((hb.count / maxHourCount) * 100);
              return (
                <div key={hb.label} className="space-y-1">
                  <div className="flex justify-between font-semibold text-[#121212]">
                    <span>{hb.label}</span>
                    <span className="text-[#666666]">{hb.count} bills</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFE9DD]">
                    <div
                      className="h-full rounded-full bg-[#C5A059]"
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 7. Top 5 Loyal Customers */}
        <section className="amin-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif text-base font-bold text-[#121212]">
              <Users className="h-4 w-4 text-[#C5A059]" />
              7. Top 5 Repeat Customers
            </h2>
            <span className="text-[10px] font-bold uppercase text-[#666666]">
              Loyalty Rank
            </span>
          </div>
          {analyticsData.topCustomers.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#666666]">
              No repeat customers saved yet.
            </p>
          ) : (
            <div className="divide-y divide-[#E5DFD3] text-xs">
              {analyticsData.topCustomers.map((c, idx) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-[#121212]">
                      {idx + 1}. {c.name}
                    </p>
                    <p className="font-mono text-[10.5px] text-[#666666]">
                      {c.phone}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="rounded bg-[#F4EFE4] px-2 py-0.5 font-bold text-[#121212]">
                      {c.visitsCount} visits
                    </span>
                    {showPrices && showTotalSales && c.totalSpend != null && (
                      <p className="mt-0.5 text-[11px] font-semibold text-[#157A4F]">
                        {formatINR(c.totalSpend)}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 8. Ticket Size & Basket Metrics */}
        <section className="amin-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif text-base font-bold text-[#121212]">
              <Activity className="h-4 w-4 text-[#C5A059]" />
              8. Basket &amp; Ticket Averages
            </h2>
            <span className="text-[10px] font-bold uppercase text-[#666666]">
              Per Bill KPIs
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-3">
              <p className="text-[10px] font-bold uppercase text-[#666666]">
                Avg Bill
              </p>
              <p className="mt-1 font-serif text-base font-extrabold text-[#121212]">
                {showPrices && showTotalSales
                  ? formatINR(analyticsData.avgBillValue)
                  : "Hidden"}
              </p>
            </div>
            <div className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-3">
              <p className="text-[10px] font-bold uppercase text-[#666666]">
                Items / Bill
              </p>
              <p className="mt-1 font-serif text-base font-extrabold text-[#121212]">
                {analyticsData.avgItemsPerBill}
              </p>
            </div>
            <div className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-3">
              <p className="text-[10px] font-bold uppercase text-[#666666]">
                Top Single Bill
              </p>
              <p className="mt-1 font-serif text-base font-extrabold text-[#157A4F]">
                {showPrices && showTotalSales
                  ? formatINR(analyticsData.highestBill)
                  : "Hidden"}
              </p>
            </div>
          </div>
        </section>

        {/* 9. Low-Stock Risk Watchlist */}
        <section className="amin-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif text-base font-bold text-[#121212]">
              <AlertTriangle className="h-4 w-4 text-[#B45309]" />
              9. Low-Stock Watchlist
            </h2>
            <span className="rounded bg-[#B45309]/10 px-2 py-0.5 text-[10px] font-bold text-[#B45309]">
              {analyticsData.lowStockList.length} Alerts
            </span>
          </div>
          {analyticsData.lowStockList.length === 0 ? (
            <p className="py-5 text-center text-xs font-semibold text-[#157A4F]">
              All Attars &amp; Perfumes are well stocked.
            </p>
          ) : (
            <div className="max-h-44 space-y-1.5 overflow-y-auto text-xs">
              {analyticsData.lowStockList.slice(0, 6).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-[4px] border border-[#B45309]/30 bg-[#B45309]/5 px-3 py-2"
                >
                  <span className="truncate font-bold text-[#121212]">
                    {p.name}
                  </span>
                  <span className="shrink-0 font-bold text-[#B45309]">
                    {p.stockMode === "BOTTLES" || p.stockMode === "ITEMS"
                      ? `${p.variants.reduce((s, v) => s + v.stock, 0)} pcs`
                      : `${p.stockMl} ml`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 10. Discounts, Cancellations & Staff Activity */}
        <section className="amin-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif text-base font-bold text-[#121212]">
              <Percent className="h-4 w-4 text-[#C5A059]" />
              10. Discounts, Cancels &amp; Staff Pulse
            </h2>
            <span className="text-[10px] font-bold uppercase text-[#666666]">
              Health Check
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-2.5">
              <p className="text-[10px] font-bold uppercase text-[#666666]">
                Discounts Given
              </p>
              <p className="mt-1 font-bold text-[#121212]">
                {showPrices ? formatINR(analyticsData.totalDiscount) : "Hidden"}
              </p>
            </div>
            <div className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-2.5">
              <p className="text-[10px] font-bold uppercase text-[#666666]">
                Cancelled Bills
              </p>
              <p className="mt-1 font-bold text-[#B91C1C]">
                {analyticsData.cancelledBills.length}
              </p>
            </div>
            <div className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-2.5">
              <p className="text-[10px] font-bold uppercase text-[#666666]">
                Sync Pending
              </p>
              <p className="mt-1 font-bold text-[#157A4F]">
                {pendingOfflineCount}
              </p>
            </div>
          </div>

          {analyticsData.staffLeaderboard.length > 0 && (
            <div className="space-y-1.5 border-t border-[#E5DFD3] pt-2 text-xs">
              <p className="text-[10px] font-bold uppercase text-[#666666]">
                Staff Billing Breakdown
              </p>
              {analyticsData.staffLeaderboard.map((st) => (
                <div key={st.name} className="flex justify-between font-semibold">
                  <span>{st.name}</span>
                  <span>
                    {st.count} bills
                    {showPrices && showTotalSales
                      ? ` · ${formatINR(st.total)}`
                      : ""}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

