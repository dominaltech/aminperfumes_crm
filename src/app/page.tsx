"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Minus,
  Phone,
  Plus,
  ReceiptText,
  Search,
  StickyNote,
  User,
  UserPlus,
  X,
} from "lucide-react";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { ThermalReceiptModal } from "@/components/ThermalReceiptModal";
import { formatINR } from "@/lib/format";
import { OfflineBillRecord, OfflinePaymentMode } from "@/lib/types";

const CATEGORIES = [
  "All",
  "Oud",
  "Attar",
  "Men",
  "Women",
  "Unisex",
  "Bakhoor",
  "Gift Sets",
];

function perfumeCardWash(category: string): string {
  switch (category) {
    case "Oud":
    case "Bakhoor":
      return "bg-[radial-gradient(circle_at_95%_5%,rgba(43,29,22,0.06),transparent_55%)]";
    case "Attar":
      return "bg-[radial-gradient(circle_at_95%_5%,rgba(120,74,18,0.06),transparent_55%)]";
    case "Men":
      return "bg-[radial-gradient(circle_at_95%_5%,rgba(15,23,42,0.06),transparent_55%)]";
    case "Women":
      return "bg-[radial-gradient(circle_at_95%_5%,rgba(76,29,36,0.06),transparent_55%)]";
    default:
      return "bg-[radial-gradient(circle_at_95%_5%,rgba(10,10,11,0.04),transparent_55%)]";
  }
}

export default function CrmBillingPage() {
  const {
    products,
    customerPhone,
    customerName,
    matchedCustomer,
    updateCustomerPhone,
    setCustomerName,
    billNote,
    setBillNote,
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
    clearBillDraft,
    saveAndCreateBill,
    createCustomer,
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
  const [receiptBill, setReceiptBill] = useState<OfflineBillRecord | null>(
    null
  );
  const [quickCustSaving, setQuickCustSaving] = useState(false);

  const canDiscount = isAdmin || permissions.canApplyDiscounts;

  const filtered = products
    .filter((p) => p.isActive)
    .filter((p) => {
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

  const cleanPhoneDigits = customerPhone.replace(/\D/g, "");
  const canQuickSaveCustomer =
    !matchedCustomer &&
    cleanPhoneDigits.length === 10 &&
    customerName.trim().length > 0 &&
    (isAdmin || permissions.canViewCustomers);

  const handleQuickCreateCustomer = async () => {
    if (!canQuickSaveCustomer) return;
    setQuickCustSaving(true);
    try {
      await createCustomer({
        name: customerName.trim(),
        phone: cleanPhoneDigits,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save customer");
    } finally {
      setQuickCustSaving(false);
    }
  };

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
    <div className="space-y-4 pb-28">
      {/* Quick Counter Bill Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-900/10 bg-white/90 px-4 py-2.5 shadow-xs backdrop-blur-xs">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F172A] text-[#E7CF9B]">
            <ReceiptText className="h-4 w-4" />
          </span>
          <div>
            <h1 className="font-serif text-base font-bold text-[#0F172A]">
              Counter Billing POS
            </h1>
            <p className="text-[11px] text-neutral-500">
              {cart.length > 0
                ? `${cart.reduce((s, c) => s + c.qty, 0)} item(s) in current bill`
                : "Tap any perfume size below to add to bill"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {(cart.length > 0 || customerPhone || customerName || billNote) && (
            <button
              type="button"
              onClick={() => {
                clearBillDraft();
                showToast("Cleared draft for a new bill");
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-[#0F172A] hover:border-[#0F172A]"
            >
              <Plus className="h-3.5 w-3.5" /> Start New Bill
            </button>
          )}
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-linear-to-r from-[#0F172A] to-[#2C122B] px-3.5 py-1.5 text-[11px] font-bold text-white hover:opacity-95"
            >
              Checkout {showPrices ? formatINR(cartTotal) : ""}
            </button>
          )}
        </div>
      </div>

      {/* Top Customer Lookup + Search Card */}
      <section className="rounded-xl border border-slate-900/10 bg-white/95 p-4 shadow-xs space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="relative">
            <Phone className="absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
            <input
              type="tel"
              inputMode="numeric"
              value={customerPhone}
              onChange={(e) => updateCustomerPhone(e.target.value)}
              placeholder="Customer Phone (10 digits or blank for Walk-in)"
              className="w-full rounded-lg border border-black/15 bg-white py-2 pl-9 pr-3 text-xs text-[#0A0A0B] outline-none focus:border-black"
            />
          </div>
          <div className="relative flex gap-2">
            <div className="relative flex-1">
              <User className="absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer Name (auto-fills on 10 digits)"
                className="w-full rounded-lg border border-black/15 bg-white py-2 pl-9 pr-3 text-xs text-[#0A0A0B] outline-none focus:border-black"
              />
            </div>
            {canQuickSaveCustomer && (
              <button
                type="button"
                disabled={quickCustSaving}
                onClick={() => void handleQuickCreateCustomer()}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#0A0A0B] px-3 py-2 text-[11px] font-bold text-white hover:bg-neutral-800 disabled:opacity-50"
                title="Save New Customer"
              >
                <UserPlus className="h-3.5 w-3.5" /> Save
              </button>
            )}
          </div>
        </div>

        {matchedCustomer && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              Customer: {matchedCustomer.name} &middot;{" "}
              {matchedCustomer.visitsCount} visits
              {showTotalSales && matchedCustomer.totalSpend != null
                ? ` &middot; Spend ${formatINR(matchedCustomer.totalSpend)}`
                : ""}
            </span>
          </div>
        )}

        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search perfume, attar, or SKU..."
            className="w-full rounded-lg border border-black/15 bg-white py-2 pl-9 pr-3 text-xs text-[#0A0A0B] outline-none focus:border-black"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-[11px] font-semibold transition-colors ${
                category === c
                  ? "bg-[#0A0A0B] text-white"
                  : "border border-black/15 bg-white text-neutral-700 hover:border-black"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </section>

      {/* Product Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-black/10 bg-white p-10 text-center text-xs text-neutral-500">
          No matching active fragrances found. Adjust filters or add items in Stock.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((product) => (
            <div
              key={product.id}
              className={`flex gap-3 rounded-xl border border-black/10 bg-white p-3.5 shadow-xs ${perfumeCardWash(
                product.category
              )}`}
            >
              <img
                src={product.images[0] || "/images/prod-oud-elixir.webp"}
                alt={product.name}
                className="h-16 w-16 shrink-0 rounded-lg border border-black/10 bg-neutral-50 object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                  {product.category} &middot; {product.brand}
                </p>
                <h2 className="truncate font-serif text-base font-bold text-[#0A0A0B]">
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
                            ? "border-red-200 bg-red-50 text-red-600"
                            : inQty > 0
                            ? "border-[#0A0A0B] bg-[#0A0A0B] text-white"
                            : "border-black/15 bg-white text-[#0A0A0B] hover:border-black"
                        }`}
                      >
                        {soldOut
                          ? `${v.mlSize} (Out)`
                          : showPrices
                          ? `${v.mlSize} · ${formatINR(v.price)} (${v.stock})${
                              inQty > 0 ? ` x${inQty}` : ""
                            }`
                          : `${v.mlSize} · Stock ${v.stock}${
                              inQty > 0 ? ` x${inQty}` : ""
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
        <div className="no-print fixed bottom-16 left-0 right-0 z-20 border-t border-black/15 bg-[#0A0A0B] px-4 py-3 text-white shadow-2xl lg:bottom-0">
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
              className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#0A0A0B] hover:bg-neutral-200"
            >
              <ReceiptText className="h-4 w-4" /> Review &amp; Print
            </button>
          </div>
        </div>
      )}

      {/* Checkout Modal */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-black/10 bg-white p-5 text-[#0A0A0B] shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-black/10 pb-3">
              <h2 className="font-serif text-xl font-bold">
                Counter Bill Checkout
              </h2>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                aria-label="Close checkout"
                className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 hover:text-black"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {cart.map((item) => (
                <div
                  key={item.variantId}
                  className="flex items-center justify-between rounded-lg border border-black/10 bg-neutral-50 p-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1 pr-2">
                    <p className="truncate font-bold">{item.productName}</p>
                    <p className="text-[11px] text-neutral-500">
                      {item.mlSize}
                      {showPrices ? ` · ${formatINR(item.unitPrice)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      onClick={() =>
                        updateCartQty(item.variantId, item.qty - 1)
                      }
                      className="rounded border border-black/15 bg-white p-1 hover:border-black"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-5 text-center font-bold">
                      {item.qty}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      onClick={() =>
                        updateCartQty(item.variantId, item.qty + 1)
                      }
                      className="rounded border border-black/15 bg-white p-1 hover:border-black"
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

            <div className="mt-4 flex items-center justify-between gap-4 border-y border-black/10 py-3 text-xs">
              <div className="flex-1">
                <label className="font-semibold text-neutral-700">
                  {canDiscount ? "Discount (₹)" : "Discount (Restricted)"}
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={!canDiscount}
                  value={discount || ""}
                  onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                  placeholder="0"
                  className="mt-1 w-full rounded-lg border border-black/15 px-3 py-1.5 text-sm disabled:bg-neutral-100"
                />
              </div>
              <div className="text-right">
                <p className="text-[11px] text-neutral-500">Grand Total</p>
                <p className="text-xl font-extrabold text-[#0A0A0B]">
                  {showPrices ? formatINR(cartTotal) : "Price Hidden"}
                </p>
              </div>
            </div>

            <div className="mt-3">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-neutral-600">
                <StickyNote className="h-3.5 w-3.5" /> Bill Note (optional)
              </label>
              <input
                type="text"
                value={billNote}
                onChange={(e) => setBillNote(e.target.value)}
                placeholder="Gift wrap, VIP request, courier note..."
                className="mt-1 w-full rounded-lg border border-black/15 bg-white px-3 py-2 text-xs outline-none focus:border-black"
              />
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
                      className={`rounded-lg border py-2 transition-colors ${
                        paymentMode === m
                          ? "border-[#0A0A0B] bg-[#0A0A0B] text-white"
                          : "border-black/15 bg-white text-neutral-700 hover:border-black"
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
                      min={0}
                      value={splitCash}
                      onChange={(e) =>
                        setSplitCash(Number(e.target.value) || 0)
                      }
                      className="mt-1 w-full rounded-lg border border-black/15 px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">UPI (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={splitUpi}
                      onChange={(e) =>
                        setSplitUpi(Number(e.target.value) || 0)
                      }
                      className="mt-1 w-full rounded-lg border border-black/15 px-2.5 py-1.5"
                    />
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleCheckout()}
              className="mt-5 w-full rounded-lg bg-[#0A0A0B] py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-white hover:bg-neutral-800 disabled:opacity-60"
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
