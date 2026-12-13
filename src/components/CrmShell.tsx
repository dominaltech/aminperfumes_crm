"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Boxes,
  Download,
  LogOut,
  Printer,
  ReceiptText,
  RefreshCw,
  Settings,
  ShoppingBag,
  Users,
  WifiOff,
} from "lucide-react";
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

  if (isAdmin || permissions.canViewBills || staffUser.role === "HELPER") {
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
      {/* Crisp White Header with subtle black borders */}
      <header className="no-print sticky top-0 z-30 border-b border-black/10 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-serif text-lg font-bold tracking-[0.2em] text-[#0A0A0B]">
                AMIN
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                  isAdmin
                    ? "bg-[#0A0A0B] text-[#D4AF37]"
                    : "border border-black/20 bg-neutral-100 text-[#0A0A0B]"
                }`}
              >
                {staffUser.role}
              </span>
            </div>
            <p className="truncate text-[10px] font-medium text-neutral-500">
              {staffUser.name}
            </p>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-1 lg:flex">
            {navItems.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                    active
                      ? "bg-[#0A0A0B] text-white"
                      : "text-neutral-700 hover:bg-neutral-100 hover:text-black"
                  }`}
                >
                  <item.icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Controls: Install App, Offline Mode, Sync, Settings, Sign Out */}
          <div className="flex shrink-0 items-center gap-1.5">
            {!isStandalone && (
              <button
                type="button"
                onClick={() => void triggerNativeInstall()}
                aria-label="Install CRM App"
                className="inline-flex items-center gap-1 rounded-full bg-[#0A0A0B] px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white hover:bg-neutral-800"
              >
                <Download className="h-3 w-3 text-[#D4AF37]" />
                <span className="hidden sm:inline">Install App</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setOfflineQueueMode(!offlineQueueMode)}
              title="Toggle Offline Queue Mode"
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-1.5 text-[10px] font-semibold uppercase ${
                offlineQueueMode
                  ? "border-amber-500 bg-amber-50 text-amber-800"
                  : "border-black/15 bg-white text-neutral-700 hover:border-black"
              }`}
            >
              <WifiOff className="h-3 w-3" />
              <span className="hidden sm:inline">
                {offlineQueueMode ? "Offline" : "Live"}
              </span>
              {pendingOfflineCount > 0 ? ` (${pendingOfflineCount})` : ""}
            </button>

            <button
              type="button"
              onClick={() => void refreshAll()}
              aria-label="Sync with Supabase"
              className="rounded-full border border-black/15 bg-white p-1.5 text-neutral-700 hover:border-black hover:text-black"
              title="Sync with Supabase"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
            </button>

            <Link
              href="/settings"
              aria-label="Open Settings"
              className={`hidden rounded-full border p-1.5 sm:inline-flex ${
                pathname.startsWith("/settings")
                  ? "border-[#0A0A0B] bg-[#0A0A0B] text-white"
                  : "border-black/15 bg-white text-neutral-700 hover:border-black hover:text-black"
              }`}
              title="CRM Settings"
            >
              <Settings className="h-3.5 w-3.5" />
            </Link>

            <button
              type="button"
              onClick={() => {
                logoutStaff();
                router.push("/login");
              }}
              aria-label="Sign Out"
              className="rounded-full border border-black/15 bg-white p-1.5 text-neutral-700 hover:border-red-500 hover:text-red-600"
              title="Sign Out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Mobile secondary strip for Orders & Dashboard so every section is 1-tap reachable */}
        {mobileSubStripItems.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto border-t border-black/5 bg-neutral-50/90 px-3 py-1.5 lg:hidden">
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
      <nav className="no-print fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-black/10 bg-white/95 backdrop-blur-md lg:hidden">
        {mobileBottomItems.map((item) => {
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-1 flex-col items-center justify-center gap-1 py-1 text-[10px] font-semibold ${
                active ? "text-[#0A0A0B]" : "text-neutral-500"
              }`}
            >
              <span
                className={`rounded-full px-3 py-1 transition-colors ${
                  active ? "bg-[#0A0A0B] text-white" : ""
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
