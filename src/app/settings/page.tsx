"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Edit3,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  UserPlus,
  WifiOff,
  X,
} from "lucide-react";
import { PrintIcon } from "@/components/FlutterIcons";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import { buildRawBtUri, buildTestPrintEscPosBase64 } from "@/lib/escpos";
import { toTitleCaseName } from "@/lib/format";
import { ManagerPermissions, StaffAccountRecord } from "@/lib/types";

const PERMISSION_LABELS: Array<{
  key: keyof ManagerPermissions;
  label: string;
}> = [
  {
    key: "canViewPrices",
    label: "Show Product Prices & Bill Totals to Manager",
  },
  {
    key: "canViewAnalytics",
    label: "Show Dashboard Analytics Tab to Manager",
  },
  {
    key: "canViewTotalSales",
    label: "Show Total Revenue & Customer Spend to Manager",
  },
  {
    key: "canApplyDiscounts",
    label: "Allow Manager to Apply POS Discounts",
  },
  { key: "canManageProducts", label: "Allow Manager to Edit Products" },
  {
    key: "canManageStock",
    label: "Allow Manager to Adjust Inventory Stock",
  },
  { key: "canManageOrders", label: "Allow Manager to Manage Online Orders" },
  {
    key: "canViewBills",
    label: "Allow Manager to View & Cancel Counter Bills",
  },
  {
    key: "canViewCustomers",
    label: "Allow Manager to Access Customers Directory",
  },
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
    staffAccounts,
    fetchStaffAccounts,
    createStaffAccount,
    updateStaffAccount,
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

  // Staff credentials modal state (Admin-only)
  const [credModalOpen, setCredModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffAccountRecord | null>(
    null
  );
  const [credName, setCredName] = useState("");
  const [credUsername, setCredUsername] = useState("");
  const [credPhone, setCredPhone] = useState("");
  const [credPassword, setCredPassword] = useState("");
  const [credActive, setCredActive] = useState(true);
  const [credSaving, setCredSaving] = useState(false);

  useEffect(() => {
    if (isAdmin && staffAccounts.length === 0) {
      void fetchStaffAccounts().catch(() => {});
    }
  }, [isAdmin, staffAccounts.length, fetchStaffAccounts]);

  const openEditCredentials = (acc: StaffAccountRecord) => {
    setEditingStaff(acc);
    setCredName(acc.name);
    setCredUsername(acc.username);
    setCredPhone(acc.phone);
    setCredPassword("");
    setCredActive(acc.isActive);
    setCredModalOpen(true);
  };

  const openCreateManager = () => {
    setEditingStaff(null);
    setCredName("");
    setCredUsername("");
    setCredPhone("");
    setCredPassword("");
    setCredActive(true);
    setCredModalOpen(true);
  };

  const handleSaveCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setCredSaving(true);
    try {
      if (editingStaff) {
        await updateStaffAccount(editingStaff.id, {
          name: toTitleCaseName(credName.trim()),
          username: credUsername.trim().toLowerCase(),
          phone: credPhone.trim(),
          password: credPassword ? credPassword : undefined,
          isActive: editingStaff.id !== staffUser?.id ? credActive : undefined,
        });
      } else {
        await createStaffAccount({
          name: toTitleCaseName(credName.trim()),
          username: credUsername.trim().toLowerCase(),
          phone: credPhone.trim(),
          password: credPassword,
          role: "MANAGER",
        });
      }
      setCredModalOpen(false);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not save credentials"
      );
    } finally {
      setCredSaving(false);
    }
  };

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
    <div className="space-y-4 pb-10">
      <div className="crm-hero-strip flex items-center gap-3 rounded-[4px] p-4 text-white">
        <span className="flex h-10 w-10 items-center justify-center rounded-[4px] border border-[#C5A059]/30 bg-white/5 text-[#D4AF37]">
          <PrintIcon className="h-5 w-5" />
        </span>
        <div>
          <h1 className="font-serif text-xl font-bold text-white sm:text-2xl">
            CRM Settings &amp; Printer
          </h1>
          <p className="text-xs text-[#C5A059]">
            Mobile app install, thermal printer, offline queue &amp; access
          </p>
        </div>
      </div>

      {/* PWA Mobile Install Card */}
      <section className="amin-card space-y-3 p-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-[4px] bg-[#121212] text-[#D4AF37]">
              <Smartphone className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-serif text-lg font-bold text-[#121212]">
                Install AMIN CRM Mobile App
              </h2>
              <p className="text-[11px] text-[#666666]">
                Add to home screen for fast counter POS on phones and tablets
              </p>
            </div>
          </div>

          {isStandalone ? (
            <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#157A4F]/10 px-3 py-1.5 font-bold text-[#157A4F]">
              <CheckCircle2 className="h-4 w-4" /> Installed
            </span>
          ) : (
            <button
              type="button"
              onClick={() =>
                canPromptNativeInstall
                  ? void triggerNativeInstall()
                  : setInstallModalOpen(true)
              }
              className="inline-flex items-center gap-2 rounded-[4px] bg-[#121212] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#D4AF37] hover:bg-neutral-800"
            >
              <Download className="h-4 w-4" /> Install App
            </button>
          )}
        </div>
      </section>

      {/* Thermal Receipt & Offline Sync Card */}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="amin-card space-y-3 p-5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-bold text-[#121212]">
              <PrintIcon className="h-4 w-4 text-[#9C7A38]" /> Thermal Receipt
              Printer (PeriPeri BT-802)
            </span>
            <span className="text-[10.5px] font-semibold text-[#666666]">
              {paperWidth === "80mm" ? "48 cols (72mm)" : "32 cols"}
            </span>
          </div>
          <div className="flex gap-2">
            {(["58mm", "80mm"] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setPaperWidth(w)}
                className={`flex-1 rounded-[4px] border px-4 py-2.5 font-bold transition-colors ${
                  paperWidth === w
                    ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                    : "border-[#E5DFD3] bg-[#F9F6F0] text-[#666666] hover:border-[#121212]"
                }`}
              >
                {w} Roll
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DFD3] pt-2.5 text-[11px] text-[#666666]">
            <span>
              Android: Pair BT-802 (PIN 0000) &rarr; Select in RawBT (80mm / 48
              cols)
            </span>
            <button
              type="button"
              onClick={() => {
                const isAndroid = /android/i.test(navigator.userAgent);
                if (!isAndroid) {
                  showToast(
                    "Connect via Android mobile with RawBT for direct Bluetooth test print"
                  );
                  return;
                }
                const uri = buildRawBtUri(
                  buildTestPrintEscPosBase64(settings, paperWidth)
                );
                window.location.href = uri;
              }}
              className="rounded-[4px] bg-[#121212] px-3 py-1.5 text-[10.5px] font-bold uppercase text-[#D4AF37] hover:bg-neutral-800"
            >
              Test Print BT-802
            </button>
          </div>
        </section>

        <section className="amin-card space-y-3 p-5 text-xs">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-bold text-[#121212]">
              <WifiOff className="h-4 w-4 text-[#9C7A38]" /> Offline Queue
              &amp; Sync
            </span>
            <span className="text-[11px] font-semibold text-[#666666]">
              Pending: {pendingOfflineCount}
            </span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setOfflineQueueMode(!offlineQueueMode)}
              className={`flex-1 rounded-[4px] border px-3 py-2.5 font-semibold ${
                offlineQueueMode
                  ? "border-[#B45309]/40 bg-[#B45309]/10 text-[#B45309]"
                  : "border-[#E5DFD3] bg-[#F9F6F0] text-[#121212]"
              }`}
            >
              {offlineQueueMode ? "Offline Queue: ON" : "Live Cloud Mode"}
            </button>
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#E5DFD3] bg-white px-4 py-2.5 font-semibold text-[#121212] hover:border-[#121212]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Sync Now
            </button>
          </div>
        </section>
      </div>

      {/* Staff Security Summary */}
      <section className="amin-card space-y-2 p-5 text-xs">
        <div className="flex items-center gap-2 font-bold text-[#121212]">
          <ShieldCheck className="h-4 w-4 text-[#9C7A38]" /> Active Session
          &amp; Role Security
        </div>
        <p className="text-[#666666]">
          Signed in as{" "}
          <span className="font-bold text-[#121212]">{staffUser?.name}</span>{" "}
          (@{staffUser?.username} &middot; {staffUser?.phone}) with role{" "}
          <span className="rounded-[4px] bg-[#121212] px-2 py-0.5 text-[10px] font-bold text-[#D4AF37]">
            {staffUser?.role}
          </span>
        </p>
      </section>

      {/* Admin-Only Boutique Settings & Manager Access Toggles */}
      {isAdmin && (
        <form
          onSubmit={handleSaveAdminSettings}
          className="amin-card space-y-4 p-5 text-xs"
        >
          <div className="border-b border-[#E5DFD3] pb-3">
            <h2 className="font-serif text-xl font-bold text-[#121212]">
              Admin Controls &amp; Manager Visibility Toggles
            </h2>
            <p className="text-[11px] text-[#666666]">
              Changes sync live across CRM and Admin Portal
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="font-semibold">Boutique Name</label>
              <input
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-3 py-2 focus:border-[#C5A059] focus:bg-white"
              />
            </div>
            <div>
              <label className="font-semibold">Contact Phone</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-3 py-2 focus:border-[#C5A059] focus:bg-white"
              />
            </div>
            <div>
              <label className="font-semibold">GSTIN</label>
              <input
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-3 py-2 focus:border-[#C5A059] focus:bg-white"
              />
            </div>
            <div>
              <label className="font-semibold">Address</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-3 py-2 focus:border-[#C5A059] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="font-semibold">Thermal Invoice Footer</label>
            <input
              value={invoiceFooter}
              onChange={(e) => setInvoiceFooter(e.target.value)}
              className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-3 py-2 focus:border-[#C5A059] focus:bg-white"
            />
          </div>

          <div className="space-y-2 border-t border-[#E5DFD3] pt-3">
            <p className="font-bold uppercase tracking-wider text-[#666666]">
              Manager Role Permissions
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {PERMISSION_LABELS.map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center justify-between rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-3 py-2.5"
                >
                  <span className="font-medium text-[#121212]">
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
                    className="h-4 w-4 accent-[#121212]"
                  />
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-[4px] bg-[#121212] py-3 font-bold uppercase tracking-wider text-[#D4AF37] hover:bg-neutral-800 disabled:opacity-50"
          >
            {saving
              ? "Saving Settings..."
              : "Save Boutique & Manager Settings"}
          </button>
        </form>
      )}

      {/* Admin-Only Owner & Manager Login Credentials */}
      {isAdmin && (
        <section className="amin-card space-y-4 p-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DFD3] pb-3">
            <div>
              <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-[#121212]">
                <KeyRound className="h-4.5 w-4.5 text-[#9C7A38]" /> Owner &amp;
                Manager Credentials
              </h2>
              <p className="mt-0.5 text-[11px] text-[#666666]">
                Change Admin / Owner name, Login ID, mobile number, or password
                and manage Manager logins
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateManager}
              className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#121212] px-3.5 py-2 text-[11px] font-bold uppercase text-[#D4AF37] hover:bg-neutral-800"
            >
              <UserPlus className="h-3.5 w-3.5" /> Add Manager
            </button>
          </div>

          <div className="space-y-2.5">
            {staffAccounts.map((acc) => {
              const isSelf = acc.id === staffUser?.id;
              return (
                <div
                  key={acc.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-3.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-serif text-base font-bold text-[#121212]">
                        {acc.name}
                      </span>
                      <span
                        className={`rounded-[4px] px-2 py-0.5 text-[10px] font-bold uppercase ${
                          acc.role === "ADMIN"
                            ? "bg-[#121212] text-[#D4AF37]"
                            : "border border-[#E5DFD3] bg-white text-[#121212]"
                        }`}
                      >
                        {acc.role}
                      </span>
                      {isSelf && (
                        <span className="rounded-[4px] bg-[#157A4F]/10 px-2 py-0.5 text-[10px] font-bold text-[#157A4F]">
                          YOU
                        </span>
                      )}
                      {!acc.isActive && (
                        <span className="rounded-[4px] bg-[#B91C1C]/10 px-2 py-0.5 text-[10px] font-bold text-[#B91C1C]">
                          INACTIVE
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-[11px] text-[#666666]">
                      ID: <strong className="text-[#121212]">{acc.username}</strong>{" "}
                      &middot; Mobile:{" "}
                      <strong className="text-[#121212]">{acc.phone}</strong>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openEditCredentials(acc)}
                    aria-label={`Edit credentials for ${acc.name}`}
                    className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-2 text-[11px] font-bold text-[#121212] hover:border-[#121212]"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Change ID / Password
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Edit / Create Staff Credentials Modal */}
      {credModalOpen && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleSaveCredentials}
            className="w-full max-w-md space-y-3.5 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-5 text-xs text-[#121212] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5DFD3] pb-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-[#121212]">
                  {editingStaff
                    ? `Update ${editingStaff.role === "ADMIN" ? "Owner / Admin" : "Manager"} Credentials`
                    : "Create Manager Account"}
                </h2>
                <p className="text-[11px] text-[#666666]">
                  Applies to CRM &amp; Store Admin login
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCredModalOpen(false)}
                aria-label="Close credentials modal"
                className="rounded-[4px] p-1 text-[#666666] hover:bg-white hover:text-[#121212]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="font-semibold">Full Name</label>
              <input
                required
                autoCapitalize="words"
                value={credName}
                onChange={(e) => setCredName(toTitleCaseName(e.target.value))}
                placeholder="e.g. Mudassar Shaikh"
                className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-2 text-xs outline-none focus:border-[#C5A059]"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="font-semibold">Login ID (Username)</label>
                <input
                  required
                  value={credUsername}
                  onChange={(e) =>
                    setCredUsername(e.target.value.toLowerCase())
                  }
                  placeholder="e.g. admin.amin"
                  className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-2 font-mono text-xs outline-none focus:border-[#C5A059]"
                />
              </div>
              <div>
                <label className="font-semibold">10-Digit Mobile Number</label>
                <input
                  required
                  type="tel"
                  inputMode="numeric"
                  value={credPhone}
                  onChange={(e) => setCredPhone(e.target.value)}
                  placeholder="9820155410"
                  className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-2 font-mono text-xs outline-none focus:border-[#C5A059]"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold">
                {editingStaff
                  ? "New Password (leave blank to keep current)"
                  : "Password (min 6 characters)"}
              </label>
              <input
                type="password"
                required={!editingStaff}
                minLength={editingStaff ? undefined : 6}
                value={credPassword}
                onChange={(e) => setCredPassword(e.target.value)}
                placeholder={
                  editingStaff
                    ? "Enter new password only if changing"
                    : "At least 6 characters"
                }
                className="mt-1 w-full rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-2 text-xs outline-none focus:border-[#C5A059]"
              />
            </div>

            {editingStaff && editingStaff.id !== staffUser?.id && (
              <label className="flex cursor-pointer items-center gap-2 rounded-[4px] border border-[#E5DFD3] bg-white px-3 py-2 font-semibold">
                <input
                  type="checkbox"
                  checked={credActive}
                  onChange={(e) => setCredActive(e.target.checked)}
                  className="h-4 w-4 accent-[#121212]"
                />
                Account Active (allowed to sign in)
              </label>
            )}

            <button
              type="submit"
              disabled={credSaving}
              className="w-full rounded-[4px] bg-[#121212] py-3 font-bold uppercase tracking-wider text-[#D4AF37] hover:bg-neutral-800 disabled:opacity-50"
            >
              {credSaving
                ? "Saving Credentials..."
                : editingStaff
                ? "Save Credentials"
                : "Create Manager"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
