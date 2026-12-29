"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  ChevronRight,
  Download,
  Menu,
  Plus,
  Settings,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { AminBrandLogo } from "@/components/AminBrandLogo";
import { CrmLoginForm } from "@/components/CrmLoginForm";
import {
  DashboardIcon,
  GroupIcon,
  InventoryIcon,
  LogoutIcon,
  PosIcon,
  ReceiptLongIcon,
  ShoppingBagIcon,
  SyncIcon,
} from "@/components/FlutterIcons";
import { PwaInstallModal } from "@/components/PwaInstallModal";
import { useCrmState } from "@/components/providers/CrmStateProvider";

export function CrmShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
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

  const canBill =
    isAdmin || permissions.canViewBills || staffUser.role === "HELPER";

  const handleNewBill = () => {
    clearBillDraft();
    setMenuOpen(false);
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

  // Keep taskbar strictly to 5 core tabs so bottom bar never overflows or splits
  const mobileBottomItems = navItems.slice(0, 5);
  const canViewInsights = isAdmin || showAnalytics || showTotalSales;

  return (
    <div className="flex min-h-screen flex-col bg-[#F9F6F0] pb-20 text-[#121212] lg:pb-6">
      {/* Obsidian/Jet AppBar (#0A0A0B) */}
      <header className="no-print sticky top-0 z-30 w-full overflow-x-hidden bg-[#0A0A0B] text-white shadow-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:px-4">
          {/* AppBar Left: Brand Emblem + Staff • Role */}
          <Link
            href="/"
            className="flex min-w-0 flex-1 items-center gap-2 lg:flex-initial lg:shrink-0"
          >
            <AminBrandLogo
              variant="mark"
              className="h-6 w-auto shrink-0 text-[#D4AF37] sm:h-7"
              label="AMIN Perfumes CRM"
            />
            <div className="min-w-0 flex-1 leading-tight">
              <div className="flex items-center gap-1.5">
                <AminBrandLogo
                  variant="name"
                  className="h-[17px] w-auto shrink-0 text-white sm:h-[20px]"
                  label="AMIN"
                />
                <span className="rounded-[2px] border border-[#D4AF37]/40 px-1 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-[#D4AF37]">
                  CRM
                </span>
              </div>
              <p className="mt-0.5 truncate text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#D4AF37] sm:text-[10px] sm:tracking-[0.12em]">
                {staffUser.name} &bull; {staffUser.role}
              </p>
            </div>
          </Link>

          {/* Desktop Taskbar: Clean 5 core tabs */}
          <nav className="no-scrollbar hidden min-w-0 flex-1 items-center justify-center gap-1 overflow-x-auto px-2 lg:flex">
            {navItems.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-[11px] font-semibold tracking-wide transition-colors ${active
                      ? "bg-[#D4AF37] text-[#121212]"
                      : "text-white/80 hover:bg-white/10 hover:text-white"
                    }`}
                >
                  <item.Icon className="h-4 w-4" filled={active} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* AppBar Right: New Bill, Install App, Sync, and Menu button */}
          <div className="flex shrink-0 items-center gap-1.5">
            {canBill && (
              <button
                type="button"
                onClick={handleNewBill}
                aria-label="New Bill"
                className="inline-flex shrink-0 items-center gap-1 rounded-[4px] bg-[#D4AF37] px-2.5 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#121212] hover:opacity-90"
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
                <span className="hidden xl:inline">Install App</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void refreshAll(true)}
              aria-label="Sync Data"
              title="Sync Live Data"
              className="relative shrink-0 rounded-[4px] p-1.5 text-white/90 hover:bg-white/10 hover:text-[#D4AF37]"
            >
              <SyncIcon
                className={`h-4.5 w-4.5 sm:h-5 sm:w-5 ${loading ? "animate-spin text-[#D4AF37]" : ""
                  }`}
              />
              {pendingOfflineCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-bold text-[#121212]">
                  {pendingOfflineCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open CRM Menu"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-[4px] border border-white/25 bg-white/10 px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white hover:border-[#D4AF37] hover:text-[#D4AF37]"
            >
              <Menu className="h-4 w-4 text-[#D4AF37]" />
              <span className="hidden sm:inline">Menu</span>
            </button>
          </div>
        </div>
      </header>

      {/* Slide-Out CRM Menu Drawer (Analytics, Dashboard, Settings, Offline Queue, Sign Out) */}
      {menuOpen && (
        <div className="no-print fixed inset-0 z-[70] flex h-[100dvh] w-full justify-end">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-[86vw] max-w-xs flex-col bg-[#F9F6F0] text-[#121212] shadow-2xl">
            <div className="flex items-center justify-between bg-[#0A0A0B] px-4 py-4 text-white">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <AminBrandLogo
                    variant="name"
                    className="h-[16px] w-auto shrink-0 text-[#D4AF37]"
                    label="AMIN"
                  />
                  <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
                    CRM Menu
                  </span>
                </div>
                <p className="mt-0.5 truncate font-serif text-base font-bold text-white">
                  {staffUser.name}
                </p>
                <p className="text-[10px] uppercase tracking-wider text-white/70">
                  {staffUser.role} Account
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close Menu"
                className="rounded-[4px] p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-3.5 text-xs">
              {canViewInsights && (
                <div className="space-y-1.5">
                  <p className="px-1 text-[10px] font-bold uppercase tracking-widest text-[#666666]">
                    Insights &amp; Analytics
                  </p>
                  <Link
                    href="/analytics"
                    onClick={() => setMenuOpen(false)}
                    className={`flex items-center justify-between rounded-[4px] border p-3 transition-colors ${pathname.startsWith("/analytics")
                        ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                        : "border-[#E5DFD3] bg-white text-[#121212] hover:border-[#C5A059]"
                      }`}
                  >
                    <span className="flex items-center gap-2.5 font-bold">
                      <BarChart3 className="h-4 w-4 text-[#D4AF37]" />
                      10-Point Analytics
                    </span>
                    <ChevronRight className="h-4 w-4 opacity-60" />
                  </Link>
                  <Link
                    href="/dashboard"
                    onClick={() => setMenuOpen(false)}
                    className={`flex items-center justify-between rounded-[4px] border p-3 transition-colors ${pathname.startsWith("/dashboard")
                        ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                        : "border-[#E5DFD3] bg-white text-[#121212] hover:border-[#C5A059]"
                      }`}
                  >
                    <span className="flex items-center gap-2.5 font-bold">
                      <DashboardIcon className="h-4 w-4" />
                      Dashboard Overview
                    </span>
                    <ChevronRight className="h-4 w-4 opacity-60" />
                  </Link>
                </div>
              )}

              <div className="space-y-1.5">
                <p className="px-1 text-[10px] font-bold uppercase tracking-widest text-[#666666]">
                  CRM Sections
                </p>
                {navItems.map((item) => {
                  const active =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMenuOpen(false)}
                      className={`flex items-center justify-between rounded-[4px] border p-2.5 font-semibold transition-colors ${active
                          ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                          : "border-[#E5DFD3] bg-white text-[#121212] hover:border-[#C5A059]"
                        }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <item.Icon className="h-4 w-4" filled={active} />
                        {item.label}
                      </span>
                      <ChevronRight className="h-4 w-4 opacity-50" />
                    </Link>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <p className="px-1 text-[10px] font-bold uppercase tracking-widest text-[#666666]">
                  Preferences &amp; System
                </p>
                <Link
                  href="/settings"
                  onClick={() => setMenuOpen(false)}
                  className={`flex items-center justify-between rounded-[4px] border p-3 font-bold transition-colors ${pathname.startsWith("/settings")
                      ? "border-[#121212] bg-[#121212] text-[#D4AF37]"
                      : "border-[#E5DFD3] bg-white text-[#121212] hover:border-[#C5A059]"
                    }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Settings className="h-4 w-4 text-[#9C7A38]" />
                    Settings &amp; Printer
                  </span>
                  <ChevronRight className="h-4 w-4 opacity-60" />
                </Link>

                <button
                  type="button"
                  onClick={() => {
                    setOfflineQueueMode(!offlineQueueMode);
                  }}
                  className={`flex w-full items-center justify-between rounded-[4px] border p-3 font-bold transition-colors ${offlineQueueMode
                      ? "border-amber-500 bg-amber-50 text-amber-900"
                      : "border-[#E5DFD3] bg-white text-[#121212] hover:border-[#C5A059]"
                    }`}
                >
                  <span className="flex items-center gap-2.5">
                    {offlineQueueMode ? (
                      <WifiOff className="h-4 w-4 text-amber-700" />
                    ) : (
                      <Wifi className="h-4 w-4 text-[#157A4F]" />
                    )}
                    {offlineQueueMode
                      ? "Offline Queue Mode (On)"
                      : "Live Cloud Sync (Active)"}
                  </span>
                  {pendingOfflineCount > 0 && (
                    <span className="rounded bg-amber-600 px-1.5 py-0.5 text-[10px] text-white">
                      {pendingOfflineCount}
                    </span>
                  )}
                </button>

                {!isStandalone && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      void triggerNativeInstall();
                    }}
                    className="flex w-full items-center justify-between rounded-[4px] border border-[#E5DFD3] bg-white p-3 font-bold text-[#121212] hover:border-[#C5A059]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Download className="h-4 w-4 text-[#9C7A38]" />
                      Install CRM App (PWA)
                    </span>
                    <ChevronRight className="h-4 w-4 opacity-60" />
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-[#E5DFD3] bg-white p-3.5">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  logoutStaff();
                  router.push("/login");
                }}
                className="flex w-full items-center justify-center gap-2 rounded-[4px] border border-[#B91C1C]/35 bg-[#B91C1C]/10 py-2.5 text-xs font-bold uppercase tracking-wider text-[#B91C1C] hover:bg-[#B91C1C] hover:text-white"
              >
                <LogoutIcon className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 p-3.5 sm:p-5">
        {children}
      </main>

      {/* Clean 5-Item Mobile Bottom NavigationBar */}
      <nav className="no-print fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-[#E5DFD3] bg-white lg:hidden">
        {mobileBottomItems.map((item) => {
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[10.5px] ${active ? "font-bold text-[#121212]" : "font-medium text-[#666666]"
                }`}
            >
              <span
                className={`rounded-full px-4 py-1 transition-colors ${active ? "bg-[#D4AF37]/25 text-[#121212]" : ""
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
