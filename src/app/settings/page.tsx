"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Printer,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  WifiOff,
} from "lucide-react";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { ManagerPermissions } from "@/lib/types";

const PERMISSION_LABELS: Array<{
  key: keyof ManagerPermissions;
  label: string;
}> = [
  { key: "canViewPrices", label: "Show Product Prices & Bill Totals to Manager" },
  { key: "canViewAnalytics", label: "Show Dashboard Analytics Tab to Manager" },
  { key: "canViewTotalSales", label: "Show Total Revenue & Customer Spend to Manager" },
  { key: "canApplyDiscounts", label: "Allow Manager to Apply POS Discounts" },
  { key: "canManageProducts", label: "Allow Manager to Edit Products" },
  { key: "canManageStock", label: "Allow Manager to Adjust Inventory Stock" },
  { key: "canManageOrders", label: "Allow Manager to Manage Online Orders" },
  { key: "canViewBills", label: "Allow Manager to View & Cancel Counter Bills" },
  { key: "canViewCustomers", label: "Allow Manager to Access Customers Directory" },
];

export default function CrmSettingsPage() {
  const {
    staffUser,
    isAdmin,
    settings,
    paperWidth,
    setPaperWidth,
    offlineQueueMode,
    setOfflineQueueMode,
    pendingOfflineCount,
    canPromptNativeInstall,
    isStandalone,
    triggerNativeInstall,
    setInstallModalOpen,
    refreshAll,
    updateSettings,
    showToast,
  } = useCrmState();

  const [shopName, setShopName] = useState(settings.shopName);
  const [phone, setPhone] = useState(settings.phone);
  const [address, setAddress] = useState(settings.address);
  const [gstin, setGstin] = useState(settings.gstin);
  const [invoiceFooter, setInvoiceFooter] = useState(settings.invoiceFooter);
  const [managerPermissions, setManagerPermissions] =
    useState<ManagerPermissions>(settings.managerPermissions);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setShopName(settings.shopName);
    setPhone(settings.phone);
    setAddress(settings.address);
    setGstin(settings.gstin);
    setInvoiceFooter(settings.invoiceFooter);
    setManagerPermissions(settings.managerPermissions);
  }, [settings]);

  const handleSaveAdminSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    try {
      await updateSettings({
        shopName,
        phone,
        address,
        gstin,
        invoiceFooter,
        managerPermissions,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="crm-hero-strip rounded-xl p-4 text-white">
        <h1 className="font-serif text-2xl font-bold">CRM Settings &amp; App</h1>
        <p className="text-xs text-neutral-300">
          Mobile PWA install, thermal printer, offline queue &amp; permissions
        </p>
      </div>

      {/* PWA Mobile Install Card */}
      <section className="rounded-xl border border-black/15 bg-white p-5 text-xs shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0A0A0B] text-white">
              <Smartphone className="h-5 w-5 text-[#D4AF37]" />
            </span>
            <div>
              <h2 className="font-serif text-lg font-bold">
                Install AMIN CRM Mobile App (PWA)
              </h2>
              <p className="text-[11px] text-neutral-500">
                Add to home screen for fast counter POS on phones and tablets
              </p>
            </div>
          </div>

          {isStandalone ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 font-bold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Installed
            </span>
          ) : (
            <button
              type="button"
              onClick={() =>
                canPromptNativeInstall
                  ? void triggerNativeInstall()
                  : setInstallModalOpen(true)
              }
              className="inline-flex items-center gap-2 rounded-lg bg-[#0A0A0B] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-neutral-800"
            >
              <Download className="h-4 w-4 text-[#D4AF37]" /> Install App
            </button>
          )}
        </div>
      </section>

      {/* Thermal Receipt & Offline Sync Card */}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-black/10 bg-white p-5 text-xs space-y-3">
          <div className="flex items-center gap-2 font-bold text-[#0A0A0B]">
            <Printer className="h-4 w-4" /> Thermal Receipt Paper Width
          </div>
          <div className="flex gap-2">
            {(["58mm", "80mm"] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setPaperWidth(w)}
                className={`flex-1 rounded-lg border px-4 py-2.5 font-bold ${
                  paperWidth === w
                    ? "border-[#0A0A0B] bg-[#0A0A0B] text-white"
                    : "border-black/15 bg-white text-neutral-700 hover:border-black"
                }`}
              >
                {w} Roll
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-black/10 bg-white p-5 text-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-bold text-[#0A0A0B]">
              <WifiOff className="h-4 w-4" /> Offline Queue &amp; Sync
            </span>
            <span className="text-[11px] font-semibold text-neutral-500">
              Pending: {pendingOfflineCount}
            </span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setOfflineQueueMode(!offlineQueueMode)}
              className={`flex-1 rounded-lg border px-3 py-2.5 font-semibold ${
                offlineQueueMode
                  ? "border-amber-500 bg-amber-50 text-amber-900"
                  : "border-black/15 bg-white text-neutral-700"
              }`}
            >
              {offlineQueueMode ? "Offline Queue: ON" : "Live Cloud Mode"}
            </button>
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-black/15 px-4 py-2.5 font-semibold hover:border-black"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Sync Now
            </button>
          </div>
        </section>
      </div>

      {/* Staff Security Summary */}
      <section className="rounded-xl border border-black/10 bg-white p-5 text-xs space-y-2">
        <div className="flex items-center gap-2 font-bold text-[#0A0A0B]">
          <ShieldCheck className="h-4 w-4" /> Active Session &amp; Role Security
        </div>
        <p className="text-neutral-700">
          Signed in as <span className="font-bold">{staffUser?.name}</span> (@
          {staffUser?.username} &middot; {staffUser?.phone}) with role{" "}
          <span className="rounded bg-[#0A0A0B] px-2 py-0.5 text-[10px] font-bold text-white">
            {staffUser?.role}
          </span>
        </p>
      </section>

      {/* Admin-Only Boutique Settings & Manager Access Toggles */}
      {isAdmin && (
        <form
          onSubmit={handleSaveAdminSettings}
          className="rounded-xl border border-black/15 bg-white p-5 text-xs space-y-4 shadow-xs"
        >
          <div className="border-b border-black/10 pb-3">
            <h2 className="font-serif text-xl font-bold">
              Admin Controls &amp; Manager Visibility Toggles
            </h2>
            <p className="text-[11px] text-neutral-500">
              Changes sync live across CRM and Admin Portal via Supabase
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="font-semibold">Boutique Name</label>
              <input
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold">Contact Phone</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold">GSTIN</label>
              <input
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-semibold">Address</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="font-semibold">Thermal Invoice Footer</label>
            <input
              value={invoiceFooter}
              onChange={(e) => setInvoiceFooter(e.target.value)}
              className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2"
            />
          </div>

          <div className="space-y-2 border-t border-black/10 pt-3">
            <p className="font-bold uppercase tracking-wider text-neutral-600">
              Manager Role Permissions
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {PERMISSION_LABELS.map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between rounded-lg border border-black/10 bg-neutral-50 px-3 py-2.5 cursor-pointer"
                >
                  <span className="font-medium text-[#0A0A0B]">
                    {item.label}
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(managerPermissions[item.key])}
                    onChange={(e) =>
                      setManagerPermissions((prev) => ({
                        ...prev,
                        [item.key]: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#0A0A0B]"
                  />
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-[#0A0A0B] py-3 font-bold uppercase tracking-wider text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            {saving ? "Saving Settings..." : "Save Boutique & Manager Settings"}
          </button>
        </form>
      )}
    </div>
  );
}

