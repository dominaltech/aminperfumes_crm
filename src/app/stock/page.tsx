"use client";

import React from "react";
import { Lock, MinusCircle, PlusCircle } from "lucide-react";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { formatINR } from "@/lib/format";

export default function CrmStockPage() {
  const { isAdmin, permissions, showPrices, products, adjustStock } =
    useCrmState();

  if (!isAdmin && !permissions.canManageStock) {
    return (
      <div className="rounded-xl border border-[#E5DFD3] bg-white p-8 text-center text-xs">
        <Lock className="mx-auto h-7 w-7 text-[#C5A059]" />
        <p className="mt-2 font-serif text-xl font-bold">Stock Restricted</p>
        <p className="mt-1 text-neutral-500">
          Stock adjustments are hidden by Admin Settings.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h1 className="font-serif text-2xl font-bold">Central Inventory Stock</h1>
      {products.map((prod) => (
        <div
          key={prod.id}
          className="rounded-xl border border-[#E5DFD3] bg-white p-4 text-xs"
        >
          <p className="font-serif text-lg font-bold">{prod.name}</p>
          <p className="text-[11px] text-neutral-500">
            {prod.brand} • {prod.category}
          </p>
          <div className="mt-3 space-y-2">
            {prod.variants.map((v) => {
              const isLow = v.stock <= v.lowStockThreshold;
              return (
                <div
                  key={v.id}
                  className="flex items-center justify-between border-t border-[#F4EFE4] pt-2"
                >
                  <div>
                    <p className="font-semibold">
                      {v.mlSize}
                      {showPrices ? ` • ${formatINR(v.price)}` : ""}
                    </p>
                    <p className="font-mono text-[11px] text-neutral-500">
                      SKU {v.sku}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        isLow
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {v.stock} qty
                    </span>
                    <button
                      type="button"
                      onClick={() => void adjustStock(v.id, -1)}
                      className="text-neutral-600 hover:text-red-600"
                      aria-label="Decrease stock"
                    >
                      <MinusCircle className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void adjustStock(v.id, 1)}
                      className="text-neutral-600 hover:text-emerald-700"
                      aria-label="Increase stock"
                    >
                      <PlusCircle className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

