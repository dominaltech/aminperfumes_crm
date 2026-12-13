"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Boxes,
  Download,
  LogOut,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Settings,
  ShoppingBag,
  Users,
  WifiOff,
} from "lucide-react";
import { AminBrandLogo } from "@/components/AminBrandLogo";
import { CrmLoginForm } from "@/components/CrmLoginForm";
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
      <div className="crm-grid-bg flex min-h-screen items-center justify-center text-xs font-semibold uppercase tracking-[0.25em] text-[#0A0A0B]">
        Checking CRM Session...
      </div>
    );
  }

  if (!staffUser) {
    return <CrmLoginForm />;
  }

  const navItems: Array<{
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [];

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

  if (canBill) {
    navItems.push({ label: "Billing", href: "/", icon: ReceiptText });
    navItems.push({ label: "Bills", href: "/bills", icon: Printer });
  }
  if (isAdmin || permissions.canManageStock || permissions.canManageProducts) {
    navItems.push({ label: "Stock", href: "/stock", icon: Boxes });
  }
  if (isAdmin || permissions.canManageOrders) {
    navItems.push({ label: "Orders", href: "/orders", icon: ShoppingBag });
  }
  if (isAdmin || permissions.canViewCustomers) {
    navItems.push({ label: "Customers", href: "/customers", icon: Users });
  }
  if (isAdmin || showAnalytics || showTotalSales) {
    navItems.push({ label: "Dashboard", href: "/dashboard", icon: BarChart3 });
  }
  navItems.push({ label: "Settings", href: "/settings", icon: Settings });

  // Keep mobile bottom navigation compact (at most 5 core tabs)
  const mobileBottomItems = navItems.filter((item) =>
    ["/", "/bills", "/stock", "/customers", "/settings"].includes(item.href)
  ).slice(0, 5);
  const mobileSubStripItems = navItems.filter(
    (item) => !mobileBottomItems.some((m) => m.href === item.href)
  );

  return (
    <div className="crm-grid-bg flex min-h-screen flex-col pb-20 text-[#0A0A0B] lg:pb-0">
      {/* Floating Pill Header matching modern white/navy/plum/champagne aesthetic — zero overlaps */}
      <header className="no-print sticky top-0 z-30 px-2 pt-2 sm:px-5 sm:pt-2.5">
        <div className="mx-auto flex h-13 max-w-7xl items-center justify-between gap-1.5 rounded-2xl border border-slate-900/10 bg-white/88 px-2.5 shadow-[0_8px_28px_rgba(15,23,42,0.06)] backdrop-blur-xl sm:h-14 sm:gap-2 sm:px-4 lg:rounded-full">
          {/* Official Crown Emblem + Single-Line AMIN Brand (Desktop & Mobile unified) */}
          <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap sm:gap-2">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-1.5 text-[#0F172A]"
              aria-label="AMIN Perfumes CRM Home"
            >
              <AminBrandLogo variant="mark" className="h-5 w-auto shrink-0 sm:h-7" />
              <span className="font-serif text-sm font-bold tracking-[0.16em] text-[#0F172A] sm:text-lg sm:tracking-[0.2em]">
                AMIN
              </span>
            </Link>
            <span
              title={`${staffUser.name} (${staffUser.role})`}
              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider sm:px-2 sm:text-[9px] ${
                isAdmin
                  ? "bg-[#0F172A] text-[#E7CF9B]"
                  : "border border-slate-300 bg-slate-100/90 text-[#0F172A]"
              }`}
            >
              {staffUser.role}
            </span>
          </div>

          {/* Desktop Navigation — flex-1 with clean non-overlapping pill links */}
          <nav className="no-scrollbar hidden min-w-0 flex-1 items-center justify-center gap-0.5 overflow-x-auto px-2 lg:flex">
            {navItems.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider transition-colors xl:px-3 ${
                    active
                      ? "bg-[#0F172A] text-white shadow-xs"
                      : "text-neutral-700 hover:bg-slate-900/5 hover:text-[#0F172A]"
                  }`}
                >
                  <item.icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Controls: + New Bill, Install App, Offline Mode, Sync, Sign Out */}
          <div className="flex shrink-0 items-center gap-1 whitespace-nowrap sm:gap-1.5">
            {canBill && (
              <button
                type="button"
                onClick={handleNewBill}
                aria-label="New Bill"
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-linear-to-r from-[#0F172A] to-[#2C122B] p-1.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-xs hover:opacity-95 sm:px-3 sm:py-1.5"
              >
                <Plus className="h-3.5 w-3.5 shrink-0 text-[#E7CF9B]" />
                <span className="hidden sm:inline">New Bill</span>
              </button>
            )}

            {!isStandalone && (
              <button
                type="button"
                onClick={() => void triggerNativeInstall()}
                aria-label="Install CRM App"
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-300 bg-white p-1.5 text-[10px] font-bold uppercase tracking-wider text-[#0F172A] hover:border-[#0F172A] sm:px-2.5 sm:py-1.5"
              >
                <Download className="h-3.5 w-3.5 shrink-0 text-[#7C5D23]" />
                <span className="hidden xl:inline">Install App</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setOfflineQueueMode(!offlineQueueMode)}
              title="Toggle Offline Queue Mode"
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border p-1.5 text-[10px] font-semibold uppercase sm:px-2 sm:py-1.5 ${
                offlineQueueMode
                  ? "border-amber-500 bg-amber-50 text-amber-800"
                  : "border-slate-300 bg-white text-neutral-700 hover:border-[#0F172A]"
              }`}
            >
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden xl:inline">
                {offlineQueueMode ? "Offline" : "Live"}
              </span>
              {pendingOfflineCount > 0 ? ` (${pendingOfflineCount})` : ""}
            </button>

            <button
              type="button"
              onClick={() => void refreshAll()}
              aria-label="Sync with Supabase"
              className="shrink-0 rounded-full border border-slate-300 bg-white p-1.5 text-neutral-700 hover:border-[#0F172A] hover:text-[#0F172A]"
              title="Sync with Supabase"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
            </button>

            <button
              type="button"
              onClick={() => {
                logoutStaff();
                router.push("/login");
              }}
              aria-label="Sign Out"
              className="shrink-0 rounded-full border border-slate-300 bg-white p-1.5 text-neutral-700 hover:border-red-500 hover:text-red-600"
              title="Sign Out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Mobile secondary strip for Orders & Dashboard so every section is 1-tap reachable */}
        {mobileSubStripItems.length > 0 && (
          <div className="mx-auto mt-1.5 flex max-w-7xl items-center gap-2 overflow-x-auto rounded-xl border border-slate-900/10 bg-white/85 px-3 py-1.5 backdrop-blur-md lg:hidden">
            {mobileSubStripItems.map((item) => {
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[10.5px] font-semibold uppercase tracking-wider ${
                    active
                      ? "bg-[#0A0A0B] text-white"
                      : "border border-black/10 bg-white text-neutral-700"
                  }`}
                >
                  <item.icon className="h-3 w-3" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 p-3 sm:p-5">
        {children}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="no-print fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-slate-900/10 bg-white/95 backdrop-blur-md lg:hidden">
        {canBill && (
          <button
            type="button"
            onClick={handleNewBill}
            aria-label="New Bill Mobile"
            className="flex flex-1 flex-col items-center justify-center gap-1 py-1 text-[10px] font-bold text-[#0F172A]"
          >
            <span className="rounded-full bg-linear-to-r from-[#0F172A] to-[#2C122B] px-3 py-1 text-[#E7CF9B] shadow-xs">
              <Plus className="h-4 w-4" />
            </span>
            <span>New Bill</span>
          </button>
        )}
        {mobileBottomItems
          .filter((item) => !(canBill && item.href === "/" && mobileBottomItems.length >= 5))
          .map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-1 flex-col items-center justify-center gap-1 py-1 text-[10px] font-semibold ${
                  active ? "text-[#0F172A]" : "text-neutral-500"
                }`}
              >
                <span
                  className={`rounded-full px-3 py-1 transition-colors ${
                    active ? "bg-[#0F172A] text-white" : ""
                  }`}
                >
                  <item.icon className="h-4 w-4" />
                </span>
                <span>{item.label}</span>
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
