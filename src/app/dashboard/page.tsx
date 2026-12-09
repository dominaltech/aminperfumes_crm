"use client";

import React from "react";
import { Lock, Printer, RefreshCw } from "lucide-react";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { formatINR } from "@/lib/format";

export default function CrmDashboardPage() {
  const {
    showAnalytics,
    showTotalSales,
    analytics,
    paperWidth,
    setPaperWidth,
    refreshAll,
  } = useCrmState();

  return (
    <div className="space-y-4">
      <h1 className="font-serif text-2xl font-bold">CRM Dashboard &amp; Print</h1>

      {showAnalytics && showTotalSales ? (
        <div className="rounded-xl bg-[#121212] p-5 text-white">
          <p className="text-[10px] font-bold uppercase tracking-widest text-[#D4AF37]">
            Owner Analytics Snapshot
          </p>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div>
              <p className="text-[11px] text-neutral-400">Online Orders</p>
              <p className="mt-0.5 text-xl font-extrabold text-[#D4AF37]">
                {formatINR(analytics?.onlineTotal ?? 0)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-neutral-400">Counter CRM</p>
              <p className="mt-0.5 text-xl font-extrabold text-[#D4AF37]">
                {formatINR(analytics?.offlineTotal ?? 0)}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-[#E5DFD3] bg-white p-4 text-xs">
          <Lock className="h-5 w-5 text-[#C5A059] shrink-0" />
          <p className="font-semibold text-neutral-700">
            Analytics &amp; Total Sales are hidden for Manager logins by Admin
            Settings.
          </p>
        </div>
      )}

      <div className="rounded-xl border border-[#E5DFD3] bg-white p-5 text-xs space-y-3">
        <div className="flex items-center gap-2 font-bold">
          <Printer className="h-4 w-4 text-[#C5A059]" /> Thermal Receipt Paper
          Width
        </div>
        <div className="flex gap-2">
          {(["58mm", "80mm"] as const).map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setPaperWidth(w)}
              className={`rounded border px-4 py-2 font-semibold ${
                paperWidth === w
                  ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                  : "border-[#E5DFD3] bg-[#F9F6F0]"
              }`}
            >
              {w} Thermal Roll
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void refreshAll()}
          className="inline-flex items-center gap-2 rounded border border-[#E5DFD3] px-4 py-2 font-semibold hover:border-[#C5A059]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Force Sync With Supabase
        </button>
      </div>
    </div>
  );
}

