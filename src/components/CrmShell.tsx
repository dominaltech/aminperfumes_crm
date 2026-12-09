"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Boxes,
  Download,
  LayoutDashboard,
  LogOut,
  Package,
  Printer,
  ReceiptText,
  RefreshCw,
  ShoppingBag,
  WifiOff,
} from "lucide-react";
import { useCrmState } from "@/components/providers/CrmStateProvider";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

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
    refreshAll,
    logoutStaff,
  } = useCrmState();

  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  useEffect(() => {
    if (ready && !staffUser && pathname !== "/login") {
      router.replace("/login");
    }
  }, [ready, staffUser, pathname, router]);

  if (pathname === "/login") {
    return <>{children}</>;
  }

  if (!ready || !staffUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0A0A0B] text-xs uppercase tracking-[0.25em] text-[#D4AF37]">
        Loading AMIN CRM PWA...
      </div>
    );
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
  if (isAdmin || permissions.canManageOrders) {
    navItems.push({ label: "Orders", href: "/orders", icon: ShoppingBag });
  }
  if (isAdmin || permissions.canManageStock) {
    navItems.push({ label: "Stock", href: "/stock", icon: Boxes });
  }
  navItems.push({
    label: showAnalytics || showTotalSales ? "Dashboard" : "Settings",
    href: "/dashboard",
    icon: LayoutDashboard,
  });

  return (
    <div className="flex min-h-screen flex-col bg-[#F9F6F0] pb-16 lg:pb-0">
      {/* Top App Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-white/10 bg-[#0A0A0B] text-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <div>
              <span className="font-serif text-lg font-bold tracking-[0.22em]">
                AMIN CRM
              </span>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#D4AF37]">
                {staffUser.name} • {staffUser.role}
              </p>
            </div>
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
                  className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider ${
                    active
                      ? "bg-[#C5A059] text-[#0A0A0B]"
                      : "text-neutral-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <item.icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {installPrompt && (
              <button
                type="button"
                onClick={async () => {
                  await installPrompt.prompt();
                  setInstallPrompt(null);
                }}
                className="inline-flex items-center gap-1 rounded-full bg-[#C5A059] px-2.5 py-1 text-[10px] font-bold uppercase text-[#0A0A0B]"
              >
                <Download className="h-3 w-3" /> Install App
              </button>
            )}

            <button
              type="button"
              onClick={() => setOfflineQueueMode(!offlineQueueMode)}
              title="Toggle Offline Queue Mode"
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase ${
                offlineQueueMode
                  ? "border-amber-400 bg-amber-500/20 text-amber-300"
                  : "border-white/15 text-neutral-300"
              }`}
            >
              <WifiOff className="h-3 w-3" />
              {offlineQueueMode ? "Offline" : "Live"}
              {pendingOfflineCount > 0 ? ` (${pendingOfflineCount})` : ""}
            </button>

            <button
              type="button"
              onClick={() => void refreshAll()}
              className="rounded-full border border-white/15 p-1.5 text-neutral-300 hover:text-[#D4AF37]"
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
              className="rounded-full border border-white/15 p-1.5 text-neutral-300 hover:text-red-400"
              title="Sign Out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 p-4">{children}</main>

      {/* Mobile PWA Bottom Navigation */}
      <nav className="no-print fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-[#E5DFD3] bg-white lg:hidden">
        {navItems.map((item) => {
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-1 flex-col items-center justify-center gap-1 py-1 text-[10px] font-semibold ${
                active ? "text-[#121212]" : "text-neutral-500"
              }`}
            >
              <span
                className={`rounded-full px-3 py-1 ${
                  active ? "bg-[#C5A059]/25 text-[#9C7A38]" : ""
                }`}
              >
                <item.icon className="h-4 w-4" />
              </span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

