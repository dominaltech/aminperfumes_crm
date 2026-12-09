"use client";

import React, { useState } from "react";
import {
  Minus,
  Phone,
  Plus,
  ReceiptText,
  Search,
  User,
  X,
} from "lucide-react";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { ThermalReceiptModal } from "@/components/ThermalReceiptModal";
import { formatINR } from "@/lib/format";
import { OfflineBillRecord, OfflinePaymentMode } from "@/lib/types";

const CATEGORIES = ["All", "Oud", "Attar", "Men", "Women", "Unisex", "Bakhoor", "Gift Sets"];

export default function CrmBillingPage() {
  const {
    products,
    customerPhone,
    customerName,
    matchedCustomer,
    updateCustomerPhone,
    setCustomerName,
    cart,
    cartTotal,
    discount,
    setDiscount,
    paymentMode,
    setPaymentMode,
    splitCash,
    splitUpi,
    setSplitCash,
    setSplitUpi,
    addItemToBill,
    updateCartQty,
    saveAndCreateBill,
    offlineQueueMode,
    isAdmin,
    permissions,
    showPrices,
    showTotalSales,
    showToast,
  } = useCrmState();

  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [receiptBill, setReceiptBill] = useState<OfflineBillRecord | null>(null);

  const canDiscount = isAdmin || permissions.canApplyDiscounts;

  const filtered = products.filter((p) => {
    if (category !== "All" && p.category !== category) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.variants.some((v) => v.sku.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setSaving(true);
    try {
      const created = await saveAndCreateBill();
      setCheckoutOpen(false);
      setReceiptBill(created);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save bill");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 pb-20">
      {/* Customer Lookup + Search Card */}
      <section className="rounded-xl border border-[#E5DFD3] bg-white p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="relative">
            <Phone className="absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => updateCustomerPhone(e.target.value)}
              placeholder="Customer Phone (10 digits)"
              className="w-full rounded border border-[#E5DFD3] bg-[#F9F6F0] py-2 pl-9 pr-3 text-xs outline-none focus:border-[#C5A059]"
            />
          </div>
          <div className="relative">
            <User className="absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer Name (auto-fills)"
              className="w-full rounded border border-[#E5DFD3] bg-[#F9F6F0] py-2 pl-9 pr-3 text-xs outline-none focus:border-[#C5A059]"
            />
          </div>
        </div>

        {matchedCustomer && (
          <div className="rounded bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-800">
            Existing Customer: {matchedCustomer.name} •{" "}
            {matchedCustomer.visitsCount} visits
            {showTotalSales ? ` • Spend ${formatINR(matchedCustomer.totalSpend)}` : ""}
          </div>
        )}

        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search perfume, attar, or SKU..."
            className="w-full rounded border border-[#E5DFD3] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#C5A059]"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold ${
                category === c
                  ? "bg-[#121212] text-[#D4AF37]"
                  : "border border-[#E5DFD3] bg-[#F9F6F0] text-neutral-700"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </section>

      {/* Product Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E5DFD3] bg-white p-10 text-center text-xs text-neutral-500">
          No products found. Add products in Admin Portal or tap Sync.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((product) => (
            <div
              key={product.id}
              className="flex gap-3 rounded-xl border border-[#E5DFD3] bg-white p-3.5"
            >
              <img
                src={product.images[0] || "/images/prod-oud-elixir.jpg"}
                alt={product.name}
                className="h-16 w-16 shrink-0 rounded-lg border border-[#E5DFD3] object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#9C7A38]">
                  {product.category}
                </p>
                <h2 className="truncate font-serif text-base font-bold">
                  {product.name}
                </h2>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {product.variants.map((v) => {
                    const inQty =
                      cart.find((c) => c.variantId === v.id)?.qty ?? 0;
                    const soldOut = v.stock <= 0;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        disabled={soldOut}
                        onClick={() => addItemToBill(product, v)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          soldOut
                            ? "border-red-200 bg-red-50 text-red-500"
                            : inQty > 0
                            ? "border-[#C5A059] bg-[#121212] text-[#D4AF37]"
                            : "border-[#E5DFD3] bg-[#F9F6F0] text-[#121212] hover:border-[#C5A059]"
                        }`}
                      >
                        {soldOut
                          ? `${v.mlSize} • Out`
                          : showPrices
                          ? `${v.mlSize} • ${formatINR(v.price)} (${v.stock})${
                              inQty > 0 ? ` ×${inQty}` : ""
                            }`
                          : `${v.mlSize} • Stock ${v.stock}${
                              inQty > 0 ? ` ×${inQty}` : ""
                            }`}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Sticky Bottom Summary Bar */}
      {cart.length > 0 && (
        <div className="no-print fixed bottom-16 left-0 right-0 z-20 border-t border-[#C5A059]/40 bg-[#121212] px-4 py-3 text-white shadow-2xl lg:bottom-0">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <div>
              <p className="text-[11px] text-neutral-300">
                {cart.reduce((s, i) => s + i.qty, 0)} item(s) in current bill
              </p>
              <p className="text-lg font-extrabold text-[#D4AF37]">
                {showPrices ? formatINR(cartTotal) : "Price Hidden"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              className="inline-flex items-center gap-2 rounded bg-[#D4AF37] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#121212]"
            >
              <ReceiptText className="h-4 w-4" /> Review &amp; Print
            </button>
          </div>
        </div>
      )}

      {/* Checkout Modal */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-[#E5DFD3] pb-3">
              <h2 className="font-serif text-xl font-bold">
                Counter Bill Checkout
              </h2>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                aria-label="Close checkout"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {cart.map((item) => (
                <div
                  key={item.variantId}
                  className="flex items-center justify-between rounded-lg border border-[#E5DFD3] bg-[#F9F6F0] p-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1 pr-2">
                    <p className="truncate font-bold">{item.productName}</p>
                    <p className="text-[11px] text-neutral-500">
                      {item.mlSize}
                      {showPrices ? ` • ${formatINR(item.unitPrice)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateCartQty(item.variantId, item.qty - 1)
                      }
                      className="rounded border border-[#E5DFD3] bg-white p-1"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-5 text-center font-bold">
                      {item.qty}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateCartQty(item.variantId, item.qty + 1)
                      }
                      className="rounded border border-[#E5DFD3] bg-white p-1"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <span className="ml-3 font-bold">
                    {showPrices
                      ? formatINR((item.unitPrice ?? 0) * item.qty)
                      : "Hidden"}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center justify-between gap-4 border-y border-[#E5DFD3] py-3 text-xs">
              <div className="flex-1">
                <label className="font-semibold text-neutral-600">
                  {canDiscount ? "Discount (₹)" : "Discount (Admin Only)"}
                </label>
                <input
                  type="number"
                  disabled={!canDiscount}
                  value={discount || ""}
                  onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                  placeholder="0"
                  className="mt-1 w-full rounded border border-[#E5DFD3] px-3 py-1.5 text-sm disabled:bg-neutral-100"
                />
              </div>
              <div className="text-right">
                <p className="text-[11px] text-neutral-500">Grand Total</p>
                <p className="text-xl font-extrabold">
                  {showPrices ? formatINR(cartTotal) : "Price Hidden"}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                Payment Mode
              </p>
              <div className="mt-2 grid grid-cols-4 gap-2 text-xs font-bold">
                {(["CASH", "UPI", "CARD", "SPLIT"] as OfflinePaymentMode[]).map(
                  (m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMode(m)}
                      className={`rounded border py-2 ${
                        paymentMode === m
                          ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                          : "border-[#E5DFD3] bg-white text-neutral-700"
                      }`}
                    >
                      {m}
                    </button>
                  )
                )}
              </div>

              {paymentMode === "SPLIT" && showPrices && (
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="font-semibold">Cash (₹)</label>
                    <input
                      type="number"
                      value={splitCash}
                      onChange={(e) => setSplitCash(Number(e.target.value) || 0)}
                      className="mt-1 w-full rounded border border-[#E5DFD3] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">UPI (₹)</label>
                    <input
                      type="number"
                      value={splitUpi}
                      onChange={(e) => setSplitUpi(Number(e.target.value) || 0)}
                      className="mt-1 w-full rounded border border-[#E5DFD3] px-2.5 py-1.5"
                    />
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleCheckout()}
              className="mt-5 w-full rounded bg-[#121212] py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-[#D4AF37] disabled:opacity-60"
            >
              {saving
                ? "Saving..."
                : offlineQueueMode
                ? "Queue Offline & Print Receipt"
                : "Save Bill & Print Receipt"}
            </button>
          </div>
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

