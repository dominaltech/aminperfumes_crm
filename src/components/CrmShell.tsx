"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Download, Plus, Settings, WifiOff } from "lucide-react";
import { AminBrandLogo } from "@/components/AminBrandLogo";
import { CrmLoginForm } from "@/components/CrmLoginForm";
import {
  DashboardIcon,
  GroupIcon,
  InventoryIcon,
  LogoutIcon,
  PosIcon,
  PrintIcon,
  ReceiptLongIcon,
  ShoppingBagIcon,
  SyncIcon,
} from "@/components/FlutterIcons";
import { PwaInstallModal } from "@/components/PwaInstallModal";
import { useCrmState } from "@/components/providers/CrmStateProvider";

export function CrmShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    ready,
    loading,
    staffUser,
    isAdmin,
    permissions,
    showAnalytics,
    showTotalSales,
    offlineQueueMode,
    setOfflineQueueMode,
    pendingOfflineCount,
    canPromptNativeInstall,
    isStandalone,
    installModalOpen,
    setInstallModalOpen,
    triggerNativeInstall,
    clearBillDraft,
    showToast,
    refreshAll,
    logoutStaff,
  } = useCrmState();

  if (pathname === "/login") {
    return <>{children}</>;
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F9F6F0] text-xs font-bold uppercase tracking-[0.25em] text-[#121212]">
        Loading CRM...
      </div>
    );
  }

  if (!staffUser) {
    return <CrmLoginForm />;
  }

  const canBill = isAdmin || permissions.canViewBills || staffUser.role === "HELPER";

  const handleNewBill = () => {
    clearBillDraft();
    if (pathname !== "/") {
      router.push("/");
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    showToast("Ready for a new bill");
  };

  const navItems: Array<{
    label: string;
    href: string;
    Icon: React.ComponentType<{ className?: string; filled?: boolean }>;
  }> = [];

  if (canBill) {
    navItems.push({ label: "Billing", href: "/", Icon: PosIcon });
    navItems.push({ label: "Bills", href: "/bills", Icon: ReceiptLongIcon });
  }
  if (isAdmin || permissions.canManageOrders) {
    navItems.push({ label: "Orders", href: "/orders", Icon: ShoppingBagIcon });
  }
  if (isAdmin || permissions.canManageStock || permissions.canManageProducts) {
    navItems.push({ label: "Stock", href: "/stock", Icon: InventoryIcon });
  }
  if (isAdmin || permissions.canViewCustomers) {
    navItems.push({ label: "Customers", href: "/customers", Icon: GroupIcon });
  }
  if (isAdmin || showAnalytics || showTotalSales) {
    navItems.push({ label: "Dashboard", href: "/dashboard", Icon: DashboardIcon });
  } else {
    navItems.push({ label: "Printer", href: "/settings", Icon: PrintIcon });
  }

  // Exact Flutter Material NavigationBar up to 5 bottom destinations
  const mobileBottomItems = navItems.slice(0, 5);
  const mobileExtraItems = navItems.slice(5);

  return (
    <div className="flex min-h-screen flex-col bg-[#F9F6F0] pb-20 text-[#121212] lg:pb-6">
      {/* Exact Flutter Obsidian/Jet AppBar (#0A0A0B) */}
      <header className="no-print sticky top-0 z-30 w-full overflow-x-hidden bg-[#0A0A0B] text-white shadow-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:px-4">
          {/* AppBar Left: Official Emblem + AMIN CRM & Staff • Role */}
          <Link href="/" className="flex min-w-0 flex-1 items-center gap-2 lg:flex-initial lg:shrink-0">
            <AminBrandLogo
              variant="mark"
              className="h-6 w-auto shrink-0 text-[#D4AF37] sm:h-7"
              label="AMIN Perfumes CRM"
            />
            <div className="min-w-0 flex-1 leading-tight">
              <p
                className="truncate text-sm font-bold tracking-[0.14em] text-white sm:text-lg sm:tracking-[0.18em]"
                style={{ fontFamily: "Georgia, 'Playfair Display', serif" }}
              >
                AMIN CRM
              </p>
              <p className="truncate text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#D4AF37] sm:text-[10px] sm:tracking-[0.12em]">
                {staffUser.name} &bull; {staffUser.role}
              </p>
            </div>
          </Link>

          {/* Desktop Navigation Tabs (exact Flutter tabs inline on wide viewports) */}
          <nav className="no-scrollbar hidden min-w-0 flex-1 items-center justify-start gap-1 overflow-x-auto px-2 lg:flex 2xl:justify-center">
            {navItems.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-[4px] px-2.5 py-1.5 text-[11px] font-semibold tracking-wide transition-colors xl:gap-1.5 xl:px-3 ${
                    active
                      ? "bg-[#D4AF37] text-[#121212]"
                      : "text-white/80 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <item.Icon className="h-4 w-4" filled={active} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <Link
              href="/settings"
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-[11px] font-semibold tracking-wider transition-colors ${
                pathname.startsWith("/settings")
                  ? "bg-[#D4AF37] text-[#121212]"
                  : "text-white/80 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Settings</span>
            </Link>
          </nav>

          {/* AppBar Right Actions: New Bill, Install App, Offline Toggle, Sync, Settings (mobile), Logout */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {canBill && (
              <button
                type="button"
                onClick={handleNewBill}
                aria-label="New Bill"
                className="inline-flex shrink-0 items-center gap-1 rounded-[4px] bg-[#D4AF37] px-2 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#121212] hover:opacity-90 sm:px-2.5"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">New Bill</span>
              </button>
            )}

            {!isStandalone && (
              <button
                type="button"
                onClick={() => void triggerNativeInstall()}
                aria-label="Install CRM App"
                title="Install CRM App"
                className="inline-flex shrink-0 items-center gap-1 rounded-[4px] border border-white/25 bg-white/5 p-1.5 text-[10px] font-semibold uppercase tracking-wider text-white hover:bg-white/15 sm:px-2"
              >
                <Download className="h-3.5 w-3.5 text-[#D4AF37]" />
                <span className="hidden 2xl:inline">Install App</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setOfflineQueueMode(!offlineQueueMode)}
              title="Toggle Offline Queue Mode"
              className={`inline-flex shrink-0 items-center gap-1 rounded-[4px] border p-1.5 text-[10px] font-bold uppercase sm:px-2 ${
                offlineQueueMode
                  ? "border-amber-400 bg-amber-500/20 text-amber-200"
                  : "border-white/20 bg-white/5 text-white/85 hover:bg-white/15"
              }`}
            >
              <WifiOff className="h-3.5 w-3.5" />
              <span className="hidden 2xl:inline">
                {offlineQueueMode ? "Offline" : "Live"}
              </span>
              {pendingOfflineCount > 0 ? ` (${pendingOfflineCount})` : ""}
            </button>

            <button
              type="button"
              onClick={() => void refreshAll()}
              aria-label="Sync Data"
              title="Sync Live Data"
              className="shrink-0 rounded-[4px] p-1 text-white/90 hover:bg-white/10 hover:text-[#D4AF37] sm:p-1.5"
            >
              <SyncIcon className={`h-4.5 w-4.5 sm:h-5 sm:w-5 ${loading ? "animate-spin text-[#D4AF37]" : ""}`} />
            </button>

            <Link
              href="/settings"
              aria-label="Settings"
              title="Settings"
              className="shrink-0 rounded-[4px] p-1 text-white/90 hover:bg-white/10 hover:text-[#D4AF37] sm:p-1.5 lg:hidden"
            >
              <Settings className="h-4 w-4" />
            </Link>

            <button
              type="button"
              onClick={() => {
                logoutStaff();
                router.push("/login");
              }}
              aria-label="Sign Out"
              title="Sign Out"
              className="shrink-0 rounded-[4px] p-1 text-white/90 hover:bg-white/10 hover:text-red-400 sm:p-1.5"
            >
              <LogoutIcon className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
            </button>
          </div>
        </div>

        {/* Mobile secondary row for extra tabs (e.g. Dashboard if >5 tabs) */}
        {mobileExtraItems.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto border-t border-white/10 bg-[#121212] px-3 py-1.5 lg:hidden">
            {mobileExtraItems.map((item) => {
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-[4px] px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider ${
                    active ? "bg-[#D4AF37] text-[#121212]" : "bg-white/10 text-white/85"
                  }`}
                >
                  <item.Icon className="h-3.5 w-3.5" filled={active} />
                  {item.label}
                </Link>
              );
            })}
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 p-3.5 sm:p-5">
        {children}
      </main>

      {/* Exact Flutter Material 3 Bottom NavigationBar */}
      <nav className="no-print fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-[#E5DFD3] bg-white lg:hidden">
        {mobileBottomItems.map((item) => {
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[10.5px] ${
                active ? "font-bold text-[#121212]" : "font-medium text-[#666666]"
              }`}
            >
              <span
                className={`rounded-full px-4 py-1 transition-colors ${
                  active ? "bg-[#D4AF37]/25 text-[#121212]" : ""
                }`}
              >
                <item.Icon className="h-5 w-5" filled={active} />
              </span>
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <PwaInstallModal
        open={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        canPromptNative={canPromptNativeInstall}
        isStandalone={isStandalone}
        onNativeInstall={triggerNativeInstall}
      />
    </div>
  );
}
