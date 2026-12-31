"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Lock,
  Minus,
  Phone,
  Plus,
  Search,
  StickyNote,
  User,
  UserPlus,
  X,
} from "lucide-react";
import { PosIcon, ReceiptLongIcon } from "@/components/FlutterIcons";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { PrintableReceiptSheet } from "@/components/ThermalReceiptModal";
import {
  computeItemDiscountAmount,
  formatINR,
  formatVolumeMl,
  parseMlAmount,
  toTitleCaseName,
} from "@/lib/format";
import { dispatchDirectPrintWithLogs } from "@/lib/printer-diagnostics";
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
  "Items",
  "Accessories",
];

export default function CrmBillingPage() {
  const {
    staffUser,
    settings,
    paperWidth,
    products,
    customers,
    customerPhone,
    customerName,
    matchedCustomer,
    updateCustomerPhone,
    setCustomerName,
    selectCustomerForBill,
    billNote,
    setBillNote,
    cart,
    cartSubtotal,
    itemDiscountTotal,
    overallDiscount,
    cartTotal,
    discount,
    setOverallDiscount,
    updateCartItemDiscount,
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
  const [productDropdownOpen, setProductDropdownOpen] = useState(false);
  const [activeCustDropdown, setActiveCustDropdown] = useState<
    "NAME" | "PHONE" | null
  >(null);
  const [discountPercentInput, setDiscountPercentInput] = useState("");
  const [discountFlatInput, setDiscountFlatInput] = useState("");
  const [expandedDiscountIds, setExpandedDiscountIds] = useState<
    Record<string, boolean>
  >({});
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printSheetBill, setPrintSheetBill] =
    useState<OfflineBillRecord | null>(null);
  const [quickCustSaving, setQuickCustSaving] = useState(false);
  const [vvHeight, setVvHeight] = useState<number | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const custBoxRef = useRef<HTMLDivElement>(null);
  const phoneBoxRef = useRef<HTMLDivElement>(null);
  const perfumeSearchRowRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const canDiscount = isAdmin || permissions.canApplyDiscounts;
  const canBill =
    isAdmin || permissions.canViewBills || staffUser?.role === "HELPER";

  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;
    const vv = window.visualViewport;
    const updateHeight = () => {
      setVvHeight(Math.round(vv.height));
    };
    updateHeight();
    vv.addEventListener("resize", updateHeight);
    vv.addEventListener("scroll", updateHeight);
    return () => {
      vv.removeEventListener("resize", updateHeight);
      vv.removeEventListener("scroll", updateHeight);
    };
  }, []);

  const bringFieldAboveKeyboard = (el: HTMLElement | null) => {
    if (typeof window === "undefined" || !el) return;
    if (window.innerWidth >= 1024) return;
    window.setTimeout(() => {
      const rect = el.getBoundingClientRect();
      const targetY = Math.max(0, window.scrollY + rect.top - 64);
      window.scrollTo({ top: targetY, behavior: "smooth" });
    }, 90);
  };

  const dismissMobileKeyboard = () => {
    nameInputRef.current?.blur();
    phoneInputRef.current?.blur();
    searchInputRef.current?.blur();
  };

  useEffect(() => {
    const handleOutside = (e: Event) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(e.target as Node)
      ) {
        setProductDropdownOpen(false);
      }
      const inName =
        custBoxRef.current && custBoxRef.current.contains(e.target as Node);
      const inPhone =
        phoneBoxRef.current && phoneBoxRef.current.contains(e.target as Node);
      if (!inName && !inPhone) {
        setActiveCustDropdown(null);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
    };
  }, []);

  const applyDualDiscount = (nextPctRaw: string, nextFlatRaw: string) => {
    setDiscountPercentInput(nextPctRaw);
    setDiscountFlatInput(nextFlatRaw);
    const pct = Math.min(100, Math.max(0, Number(nextPctRaw) || 0));
    const flat = Math.max(0, Number(nextFlatRaw) || 0);
    setOverallDiscount(pct, flat);
  };

  const toggleItemDiscountBox = (variantId: string) => {
    setExpandedDiscountIds((prev) => ({
      ...prev,
      [variantId]: !prev[variantId],
    }));
  };

  const renderExpandableCartRow = (
    item: (typeof cart)[number],
    variant: "card" | "checkout"
  ) => {
    const gross = Math.max(0, (item.unitPrice ?? 0) * item.qty);
    const itemDisc = computeItemDiscountAmount(item);
    const net = Math.max(0, gross - itemDisc);
    const isExpanded = Boolean(expandedDiscountIds[item.variantId]);

    return (
      <div
        key={`${variant}-${item.variantId}`}
        className={
          variant === "checkout"
            ? "rounded-[4px] border border-[#E5DFD3] bg-white p-2.5 text-xs"
            : "py-2.5 text-xs"
        }
      >
        {/* Single-line product row with dropdown arrow */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className="truncate font-serif font-bold text-[#121212]">
              {item.productName}
            </span>
            <span className="shrink-0 text-[10.5px] text-[#666666]">
              ({item.mlSize})
            </span>
            {showPrices && itemDisc > 0 && (
              <span className="shrink-0 rounded-[3px] bg-[#157A4F]/10 px-1.5 py-0.5 text-[9.5px] font-bold text-[#157A4F]">
                -{formatINR(itemDisc)}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              aria-label="Decrease quantity"
              onClick={() => updateCartQty(item.variantId, item.qty - 1)}
              className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-1 text-[#121212] hover:border-[#121212]"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="w-5 text-center font-bold text-[#121212]">
              {item.qty}
            </span>
            <button
              type="button"
              aria-label="Increase quantity"
              onClick={() => updateCartQty(item.variantId, item.qty + 1)}
              className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-1 text-[#121212] hover:border-[#121212]"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          <span className="w-16 shrink-0 text-right font-bold text-[#121212]">
            {showPrices ? formatINR(net) : "Hidden"}
          </span>

          <button
            type="button"
            aria-expanded={isExpanded}
            aria-label={`Toggle discount for ${item.productName}`}
            onClick={() => toggleItemDiscountBox(item.variantId)}
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
              isExpanded || itemDisc > 0
                ? "border-[#C5A059] bg-[#F4EFE4] text-[#121212]"
                : "border-[#E5DFD3] bg-[#F9F6F0] text-[#666666] hover:border-[#121212] hover:text-[#121212]"
            }`}
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${
                isExpanded ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>

        {/* Expanded per-product discount box */}
        {isExpanded && (
          <div className="mt-2 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-[10.5px] font-bold uppercase tracking-wider text-[#121212]">
                {canDiscount
                  ? `Item Discount · ${item.productName}`
                  : "Item Discount (Restricted)"}
              </p>
              {canDiscount && itemDisc > 0 && (
                <button
                  type="button"
                  onClick={() => updateCartItemDiscount(item.variantId, 0, 0)}
                  className="text-[10px] font-bold uppercase text-[#B91C1C] hover:underline"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-[#666666]">
                  Discount (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!canDiscount}
                  value={item.discountPercent ? String(item.discountPercent) : ""}
                  onChange={(e) =>
                    updateCartItemDiscount(
                      item.variantId,
                      Number(e.target.value) || 0,
                      item.discountFlat ?? 0
                    )
                  }
                  placeholder="e.g. 10"
                  aria-label={`Percent discount for ${item.productName}`}
                  className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-1.5 text-xs text-[#121212] outline-none focus:border-[#C5A059] disabled:bg-[#F4EFE4]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[#666666]">
                  Flat Amount (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={!canDiscount}
                  value={item.discountFlat ? String(item.discountFlat) : ""}
                  onChange={(e) =>
                    updateCartItemDiscount(
                      item.variantId,
                      item.discountPercent ?? 0,
                      Number(e.target.value) || 0
                    )
                  }
                  placeholder="e.g. 50"
                  aria-label={`Flat discount for ${item.productName}`}
                  className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-1.5 text-xs text-[#121212] outline-none focus:border-[#C5A059] disabled:bg-[#F4EFE4]"
                />
              </div>
            </div>
            {showPrices && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DFD3] pt-1.5 text-[10.5px] text-[#666666]">
                <span>
                  {item.qty} × {formatINR(item.unitPrice)} = {formatINR(gross)}
                </span>
                <span className="font-bold text-[#121212]">
                  {itemDisc > 0
                    ? `Off -${formatINR(itemDisc)} · Net ${formatINR(net)}`
                    : `Net ${formatINR(net)}`}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  if (!canBill) {
    return (
      <div className="amin-card p-8 text-center text-xs">
        <Lock className="mx-auto h-7 w-7 text-[#121212]" />
        <p className="mt-2 font-serif text-xl font-bold text-[#121212]">
          Counter Billing Restricted
        </p>
        <p className="mt-1 text-[#666666]">
          Counter billing permissions are disabled by Admin Settings.
        </p>
      </div>
    );
  }

  const filterCustomers = (raw: string) => {
    const q = raw.trim().toLowerCase();
    if (!q) return [];
    const digits = q.replace(/\D/g, "");
    return customers
      .filter((c) => {
        if (c.name.toLowerCase().includes(q)) return true;
        if (c.phone.includes(q)) return true;
        if (digits && c.phone.includes(digits)) return true;
        return false;
      })
      .slice(0, 6);
  };

  const matchingByName = filterCustomers(customerName);
  const matchingByPhone = filterCustomers(customerPhone);

  const dropdownMaxPx = vvHeight ? Math.max(175, Math.min(340, vvHeight - 175)) : 240;

  const renderCustomerDropdown = (list: typeof customers) => {
    if (list.length === 0) return null;
    return (
      <div
        style={{ maxHeight: `${dropdownMaxPx}px` }}
        className="absolute left-0 right-0 top-full z-40 mt-1 overflow-y-auto overscroll-contain rounded-[4px] border border-[#C5A059]/60 bg-white shadow-2xl divide-y divide-[#E5DFD3]"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between bg-[#F9F6F0] px-3 py-1.5 text-[10px] font-bold uppercase text-[#666666]">
          <span>Tap customer to fill</span>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => dismissMobileKeyboard()}
            className="rounded border border-[#E5DFD3] bg-white px-2 py-0.5 text-[10px] font-bold text-[#121212]"
          >
            Hide Keyboard
          </button>
        </div>
        {list.map((c) => (
          <button
            key={c.id}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              selectCustomerForBill(c);
              setActiveCustDropdown(null);
              dismissMobileKeyboard();
            }}
            className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs active:bg-[#F4EFE4] hover:bg-[#F9F6F0]"
          >
            <div className="min-w-0">
              <p className="truncate font-bold text-[#121212]">{c.name}</p>
              <p className="font-mono text-[10.5px] text-[#666666]">{c.phone}</p>
            </div>
            <span className="shrink-0 rounded-[4px] bg-[#F4EFE4] px-2 py-0.5 text-[10px] font-semibold text-[#121212]">
              {c.visitsCount} visits
            </span>
          </button>
        ))}
      </div>
    );
  };

  const filtered = products
    .filter((p) => p.isActive)
    .filter((p) => {
      if (category !== "All" && p.category !== category) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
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
        name: toTitleCaseName(customerName.trim()),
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
      setProductDropdownOpen(false);
      setActiveCustDropdown(null);
      setDiscountPercentInput("");
      setDiscountFlatInput("");
      setExpandedDiscountIds({});
      setQuery("");

      const isAndroid =
        typeof navigator !== "undefined" && /android/i.test(navigator.userAgent);
      setPrintSheetBill(created);
      if (isAndroid) {
        // Trigger Android RawBT official confirmation directly with zero custom modal
        void dispatchDirectPrintWithLogs({
          kind: "BILL",
          bill: created,
          settings,
          paperWidth,
          showPrices,
        });
      } else {
        // Desktop / non-Android: render thermal sheet off-screen and open OS Print dialog directly
        void dispatchDirectPrintWithLogs({
          kind: "BILL",
          bill: created,
          settings,
          paperWidth,
          showPrices,
          onFallbackSystemPrint: () => {
            window.requestAnimationFrame(() => window.print());
          },
        });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save bill");
    } finally {
      setSaving(false);
    }
  };

  const showDropdown =
    productDropdownOpen || query.trim().length > 0 || category !== "All";

  return (
    <div
      className={`space-y-4 ${
        activeCustDropdown || showDropdown ? "pb-72 lg:pb-28" : "pb-28"
      }`}
    >
      {/* Quick Counter Bill Header - Flutter Ivory/Obsidian style */}
      <div className="amin-card flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[4px] bg-[#121212] text-[#D4AF37]">
            <PosIcon className="h-4.5 w-4.5" />
          </span>
          <div>
            <h1 className="font-serif text-base font-bold text-[#121212]">
              Counter Billing
            </h1>
            <p className="text-[11px] text-[#666666]">
              {cart.length > 0
                ? `${cart.reduce((s, c) => s + c.qty, 0)} item(s) in current bill`
                : "Enter customer details & search perfume to add to bill"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {(cart.length > 0 || customerPhone || customerName || billNote) && (
            <button
              type="button"
              onClick={() => {
                clearBillDraft();
                setQuery("");
                setCategory("All");
                setDiscountPercentInput("");
                setDiscountFlatInput("");
                setExpandedDiscountIds({});
                setProductDropdownOpen(false);
                setActiveCustDropdown(null);
                showToast("Started a fresh bill");
              }}
              className="inline-flex items-center gap-1 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-3 py-1.5 text-[11px] font-bold text-[#121212] hover:border-[#121212]"
            >
              <Plus className="h-3.5 w-3.5" /> New Bill
            </button>
          )}
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#121212] px-3.5 py-1.5 text-[11px] font-bold text-[#D4AF37] hover:bg-neutral-800"
            >
              Checkout {showPrices ? formatINR(cartTotal) : ""}
            </button>
          )}
        </div>
      </div>

      {/* Customer Lookup + Search Card */}
      <section
        ref={searchBoxRef}
        className="amin-card relative space-y-3 p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {/* 1. Customer Name First (with Keyboard-Safe Autocomplete Dropdown) */}
          <div ref={custBoxRef} className="relative">
            <User className="absolute left-3 top-2.5 h-4 w-4 text-[#666666]" />
            <input
              ref={nameInputRef}
              type="text"
              autoCapitalize="words"
              value={customerName}
              onFocus={() => {
                setActiveCustDropdown("NAME");
                bringFieldAboveKeyboard(custBoxRef.current);
              }}
              onChange={(e) => {
                setCustomerName(toTitleCaseName(e.target.value));
                setActiveCustDropdown("NAME");
                bringFieldAboveKeyboard(custBoxRef.current);
              }}
              placeholder="Customer Name"
              className="w-full rounded-[4px] border border-[#E5DFD3] bg-white py-2 pl-9 pr-3 text-xs text-[#121212] outline-none focus:border-[#C5A059]"
            />
            {activeCustDropdown === "NAME" &&
              renderCustomerDropdown(matchingByName)}
          </div>

          {/* 2. Customer Phone Second (with Keyboard-Safe Autocomplete Dropdown + Quick Save) */}
          <div ref={phoneBoxRef} className="relative flex gap-2">
            <div className="relative flex-1">
              <Phone className="absolute left-3 top-2.5 h-4 w-4 text-[#666666]" />
              <input
                ref={phoneInputRef}
                type="tel"
                inputMode="numeric"
                value={customerPhone}
                onFocus={() => {
                  setActiveCustDropdown("PHONE");
                  bringFieldAboveKeyboard(phoneBoxRef.current);
                }}
                onChange={(e) => {
                  const raw = e.target.value;
                  const digits = raw.replace(/\D/g, "");
                  const cleaned =
                    raw.includes("+91") ||
                    raw.trim().startsWith("0") ||
                    (digits.length >= 12 && digits.startsWith("91"))
                      ? digits.slice(-10)
                      : digits.length > 10 && customerPhone.length === 10
                        ? customerPhone
                        : digits.slice(0, 10);
                  updateCustomerPhone(cleaned);
                  setActiveCustDropdown("PHONE");
                  bringFieldAboveKeyboard(phoneBoxRef.current);
                }}
                placeholder="Customer Phone (10 digits or blank)"
                className="w-full rounded-[4px] border border-[#E5DFD3] bg-white py-2 pl-9 pr-3 text-xs text-[#121212] outline-none focus:border-[#C5A059]"
              />
              {activeCustDropdown === "PHONE" &&
                renderCustomerDropdown(matchingByPhone)}
            </div>
            {canQuickSaveCustomer && (
              <button
                type="button"
                disabled={quickCustSaving}
                onClick={() => void handleQuickCreateCustomer()}
                className="inline-flex shrink-0 items-center gap-1 rounded-[4px] bg-[#121212] px-3 py-2 text-[11px] font-bold text-[#D4AF37] hover:bg-neutral-800 disabled:opacity-50"
                title="Save New Customer"
              >
                <UserPlus className="h-3.5 w-3.5" /> Save
              </button>
            )}
          </div>
        </div>

        {matchedCustomer && (
          <div className="flex items-center gap-2 rounded-[4px] border border-[#157A4F]/30 bg-[#157A4F]/10 px-3 py-2 text-[11px] font-semibold text-[#157A4F]">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#157A4F]" />
            <span>
              Customer: {matchedCustomer.name} &middot;{" "}
              {matchedCustomer.visitsCount} visits
              {showTotalSales && matchedCustomer.totalSpend != null
                ? ` · Spend ${formatINR(matchedCustomer.totalSpend)}`
                : ""}
            </span>
          </div>
        )}

        {/* Perfume Search Input */}
        <div
          ref={perfumeSearchRowRef}
          className="relative flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#666666]" />
            <input
              ref={searchInputRef}
              value={query}
              onFocus={() => {
                setProductDropdownOpen(true);
                bringFieldAboveKeyboard(perfumeSearchRowRef.current);
              }}
              onChange={(e) => {
                setQuery(e.target.value);
                setProductDropdownOpen(true);
                bringFieldAboveKeyboard(perfumeSearchRowRef.current);
              }}
              placeholder="Search perfume, attar, or SKU to select..."
              className="w-full rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] py-2 pl-9 pr-9 text-xs text-[#121212] outline-none focus:border-[#C5A059] focus:bg-white"
            />
            {showDropdown && (
              <button
                type="button"
                aria-label="Close product dropdown"
                onClick={() => {
                  setProductDropdownOpen(false);
                  setQuery("");
                  setCategory("All");
                }}
                className="absolute right-2.5 top-2 rounded p-0.5 text-[#666666] hover:text-[#121212]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setProductDropdownOpen((prev) => !prev)}
            className="inline-flex shrink-0 items-center gap-1 rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-2 text-[11px] font-bold text-[#121212] hover:border-[#121212]"
          >
            Browse
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${
                showDropdown ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>

        {/* Category Filter Pills (shown cleanly when dropdown open or interactive) */}
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setCategory(c);
                if (c !== "All") {
                  setProductDropdownOpen(true);
                }
              }}
              className={`shrink-0 rounded-[4px] border px-3 py-1 text-[11px] font-semibold transition-colors ${
                category === c
                  ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                  : "border-[#E5DFD3] bg-white text-[#666666] hover:border-[#121212] hover:text-[#121212]"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {/* Searchable Product Dropdown with Images (Keyboard-Safe above soft keyboard) */}
        {showDropdown && (
          <div
            style={{
              maxHeight: vvHeight
                ? `${Math.max(190, Math.min(380, vvHeight - 175))}px`
                : "24rem",
            }}
            className="overflow-y-auto overscroll-contain rounded-[4px] border border-[#C5A059]/45 bg-white shadow-xl divide-y divide-[#E5DFD3]"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between bg-[#F9F6F0] px-3 py-1.5 text-[10px] font-bold uppercase text-[#666666]">
              <span>{filtered.length} fragrance(s)</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => dismissMobileKeyboard()}
                  className="rounded border border-[#E5DFD3] bg-white px-2 py-0.5 text-[10px] font-bold text-[#121212]"
                >
                  Hide Keyboard
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setProductDropdownOpen(false);
                    dismissMobileKeyboard();
                  }}
                  className="rounded border border-[#E5DFD3] bg-white px-2 py-0.5 text-[10px] font-bold text-[#B91C1C]"
                >
                  Close
                </button>
              </div>
            </div>
            {filtered.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#666666]">
                No matching active fragrances found. Adjust search or add stock
                in Stock tab.
              </div>
            ) : (
              filtered.map((product) => {
                const isItemMode = product.stockMode === "ITEMS";
                const isBottleMode =
                  product.stockMode === "BOTTLES" || isItemMode;
                const cartUsedMl = cart
                  .filter((c) => c.productId === product.id)
                  .reduce(
                    (sum, c) => sum + c.qty * parseMlAmount(c.mlSize),
                    0
                  );
                const remainingMl = Math.max(
                  0,
                  (product.stockMl ?? 0) - cartUsedMl
                );
                const activeVariants = product.variants.filter(
                  (v) => v.isActive !== false
                );
                const remainingBottles = activeVariants.reduce(
                  (sum, v) =>
                    sum +
                    Math.max(
                      0,
                      v.stock - (cart.find((c) => c.variantId === v.id)?.qty ?? 0)
                    ),
                  0
                );
                const isLowBottleStock = activeVariants.some(
                  (v) => v.stock <= (v.lowStockThreshold ?? 5)
                );

                return (
                  <div
                    key={product.id}
                    className="flex flex-col gap-2.5 p-3 hover:bg-[#F9F6F0]/70 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={product.images[0] || "/images/prod-oud-elixir.webp"}
                        alt={product.name}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = "/images/prod-oud-elixir.webp";
                        }}
                        className="h-12 w-12 shrink-0 rounded-[4px] border border-[#E5DFD3] bg-[#F4EFE4] object-cover"
                      />
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#666666]">
                          {product.category} &middot; {product.brand} &middot;{" "}
                          {isItemMode
                            ? "Item · Pcs"
                            : isBottleMode
                            ? "Bottles"
                            : "Attar ML"}
                        </p>
                        <p className="truncate font-serif text-sm font-bold text-[#121212]">
                          {product.name}
                        </p>
                        <p
                          className={`text-[11px] font-semibold ${
                            (
                              isBottleMode
                                ? remainingBottles <= 0 || isLowBottleStock
                                : remainingMl <=
                                  (product.lowStockMlThreshold ?? 50)
                            )
                              ? "text-[#B45309]"
                              : "text-[#157A4F]"
                          }`}
                        >
                          {isItemMode
                            ? `${remainingBottles} pcs left`
                            : isBottleMode
                            ? `${remainingBottles} bottles left`
                            : `${formatVolumeMl(remainingMl)} left`}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {activeVariants.map((v) => {
                        const mlVal = parseMlAmount(v.mlSize);
                        const inQty =
                          cart.find((c) => c.variantId === v.id)?.qty ?? 0;
                        const bottleLeft = Math.max(0, v.stock - inQty);
                        const soldOut = isBottleMode
                          ? bottleLeft <= 0
                          : remainingMl < mlVal;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            disabled={soldOut}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => addItemToBill(product, v)}
                            className={`rounded-[4px] border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                              soldOut
                                ? "border-[#B91C1C]/30 bg-[#B91C1C]/10 text-[#B91C1C]"
                                : inQty > 0
                                ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                                : "border-[#E5DFD3] bg-[#F9F6F0] text-[#121212] hover:border-[#C5A059]"
                            }`}
                          >
                            {soldOut
                              ? `${v.mlSize} (Out)`
                              : isBottleMode
                              ? showPrices
                                ? `${v.mlSize} · ${formatINR(v.price)} · ${bottleLeft} pcs${
                                    inQty > 0 ? ` (×${inQty})` : ""
                                  }`
                                : `${v.mlSize} · ${bottleLeft} pcs${
                                    inQty > 0 ? ` (×${inQty})` : ""
                                  }`
                              : showPrices
                              ? `${v.mlSize} · ${formatINR(v.price)}${
                                  inQty > 0 ? ` ×${inQty}` : ""
                                }`
                              : `${v.mlSize}${inQty > 0 ? ` ×${inQty}` : ""}`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>

      {/* Clean Blank State OR Active Bill Cart Items */}
      {cart.length > 0 ? (
        <section className="amin-card p-4 space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#E5DFD3] pb-2">
            <h2 className="font-serif text-sm font-bold text-[#121212]">
              Current Bill Items
            </h2>
            <span className="text-[11px] font-semibold text-[#666666]">
              {cart.some((c) => {
                const p = products.find((it) => it.id === c.productId);
                return p?.stockMode === "BOTTLES" || p?.stockMode === "ITEMS";
              })
                ? `${cart.reduce((s, c) => s + c.qty, 0)} items`
                : `${cart.reduce(
                    (s, c) => s + c.qty * parseMlAmount(c.mlSize),
                    0
                  )} ml total`}
            </span>
          </div>

          <div className="divide-y divide-[#E5DFD3]">
            {cart.map((item) => renderExpandableCartRow(item, "card"))}
          </div>
        </section>
      ) : (
        !showDropdown && (
          <div className="amin-card px-6 py-12 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[#C5A059]/30 bg-[#F4EFE4] text-[#9C7A38]">
              <Search className="h-5 w-5" />
            </div>
            <p className="font-serif text-base font-bold text-[#121212]">
              Ready for a New Bill
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-[#666666]">
              Tap the search bar above or select a category to browse fragrances
              and pick 3ml, 6ml, or 12ml bottles.
            </p>
            <button
              type="button"
              onClick={() => setProductDropdownOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-[4px] bg-[#121212] px-4 py-2 text-xs font-bold text-[#D4AF37] hover:bg-neutral-800"
            >
              <Search className="h-3.5 w-3.5" /> Search Perfumes
            </button>
          </div>
        )
      )}

      {/* Sticky Obsidian Bottom Summary Bar (Flutter BillingScreen) */}
      {cart.length > 0 && (
        <div className="no-print fixed bottom-16 left-0 right-0 z-20 border-t border-[#C5A059]/30 bg-[#121212] px-4 py-3 text-white shadow-2xl lg:bottom-0">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <div>
              <p className="text-[11px] text-[#C5A059]">
                {cart.reduce((s, i) => s + i.qty, 0)} item(s) in current bill
              </p>
              <p className="text-lg font-extrabold text-[#D4AF37]">
                {showPrices ? formatINR(cartTotal) : "Price Hidden"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              className="inline-flex items-center gap-2 rounded-[4px] bg-[#D4AF37] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#121212] hover:bg-[#C5A059]"
            >
              <ReceiptLongIcon className="h-4 w-4" /> Review &amp; Print
            </button>
          </div>
        </div>
      )}

      {/* Counter Bill Checkout Sheet */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-[8px] border border-[#E5DFD3] bg-[#F9F6F0] p-5 text-[#121212] shadow-2xl sm:rounded-[4px]">
            <div className="flex items-center justify-between border-b border-[#E5DFD3] pb-3">
              <h2 className="font-serif text-xl font-bold text-[#121212]">
                Counter Bill Checkout
              </h2>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                aria-label="Close checkout"
                className="rounded-[4px] p-1 text-[#666666] hover:bg-white hover:text-[#121212]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {cart.map((item) => renderExpandableCartRow(item, "checkout"))}
            </div>

            <div className="mt-4 flex flex-wrap items-start justify-between gap-4 border-y border-[#E5DFD3] py-3 text-xs">
              <div className="min-w-[200px] flex-1 space-y-2">
                <div>
                  <label className="font-semibold text-[#121212]">
                    {canDiscount
                      ? "Overall Discount (%)"
                      : "Overall Discount (Restricted)"}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    disabled={!canDiscount}
                    value={discountPercentInput}
                    onChange={(e) =>
                      applyDualDiscount(e.target.value, discountFlatInput)
                    }
                    placeholder="e.g. 10%"
                    aria-label="Overall Discount (%)"
                    className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-1.5 text-sm disabled:bg-[#F4EFE4]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#121212]">
                    {canDiscount
                      ? "Overall Flat Discount (₹)"
                      : "Overall Flat Discount (Restricted)"}
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={!canDiscount}
                    value={discountFlatInput}
                    onChange={(e) =>
                      applyDualDiscount(discountPercentInput, e.target.value)
                    }
                    placeholder="e.g. 100"
                    aria-label="Overall Flat Discount (₹)"
                    className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-1.5 text-sm disabled:bg-[#F4EFE4]"
                  />
                </div>
              </div>
              <div className="min-w-[140px] space-y-1 text-right">
                {showPrices && (
                  <>
                    <p className="text-[11px] text-[#666666]">
                      Subtotal: {formatINR(cartSubtotal)}
                    </p>
                    {itemDiscountTotal > 0 && (
                      <p className="text-[11px] font-semibold text-[#157A4F]">
                        Item Discounts: -{formatINR(itemDiscountTotal)}
                      </p>
                    )}
                    {overallDiscount > 0 && (
                      <p className="text-[11px] font-semibold text-[#157A4F]">
                        Overall Discount: -{formatINR(overallDiscount)}
                      </p>
                    )}
                  </>
                )}
                <p className="pt-0.5 text-[11px] text-[#666666]">Grand Total</p>
                <p className="text-xl font-extrabold text-[#121212]">
                  {showPrices ? formatINR(cartTotal) : "Price Hidden"}
                </p>
              </div>
            </div>

            <div className="mt-3">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#666666]">
                <StickyNote className="h-3.5 w-3.5" /> Bill Note (optional)
              </label>
              <input
                type="text"
                value={billNote}
                onChange={(e) => setBillNote(e.target.value)}
                placeholder="Gift wrap, VIP request, courier note..."
                className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-2 text-xs outline-none focus:border-[#C5A059]"
              />
            </div>

            <div className="mt-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#666666]">
                Payment Mode
              </p>
              <div className="mt-2 grid grid-cols-4 gap-2 text-xs font-bold">
                {(["CASH", "UPI", "CARD", "SPLIT"] as OfflinePaymentMode[]).map(
                  (m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMode(m)}
                      className={`rounded-[4px] border py-2 transition-colors ${
                        paymentMode === m
                          ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                          : "border-[#E5DFD3] bg-white text-[#666666] hover:border-[#121212]"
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
                      className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-1.5"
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
                      className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-2.5 py-1.5"
                    />
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleCheckout()}
              className="mt-5 w-full rounded-[4px] bg-[#121212] py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-[#D4AF37] hover:bg-neutral-800 disabled:opacity-60"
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

      {printSheetBill && <PrintableReceiptSheet bill={printSheetBill} />}
    </div>
  );
}
