"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Lock, ShieldCheck, User, UserCog } from "lucide-react";
import { AminBrandLogo } from "@/components/AminBrandLogo";
import { useCrmState } from "@/components/providers/CrmStateProvider";

export function CrmLoginForm({ redirectTo }: { redirectTo?: string }) {
  const router = useRouter();
  const { loginStaff } = useCrmState();
  const [roleTab, setRoleTab] = useState<"ADMIN" | "MANAGER">("ADMIN");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await loginStaff(identifier.trim(), password, roleTab);
    setSubmitting(false);
    if (res.ok) {
      if (redirectTo) {
        router.replace(redirectTo);
      }
    } else {
      setError(res.error || "Invalid credentials");
    }
  };

  return (
    <div className="crm-grid-bg flex min-h-screen items-center justify-center px-4 py-10 text-[#0A0A0B]">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-black/15 bg-white shadow-[0_20px_60px_rgba(0,0,0,0.08)]">
        {/* Midnight Navy & Deep Plum Header with Official AMIN Emblem */}
        <div className="crm-hero-strip px-6 py-7 text-center text-white">
          <AminBrandLogo
            variant="compact"
            className="mx-auto h-16 w-auto text-white drop-shadow-xs"
            label="AMIN Perfumes Official Logo"
          />
          <p className="mt-2.5 text-[10px] font-bold uppercase tracking-[0.32em] text-[#E7CF9B]">
            Boutique Billing CRM &bull; PWA
          </p>
          <p className="mt-2 text-[11px] text-neutral-300">
            {roleTab === "ADMIN"
              ? "Full Executive Controls, Analytics & Boutique Settings"
              : "Role-Scoped Counter POS & Inventory Operations"}
          </p>
        </div>

        <div className="p-6 sm:p-7">
          {/* Dual Login Role Selector */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-black/10 bg-neutral-100 p-1 text-xs font-bold uppercase">
            <button
              type="button"
              onClick={() => {
                setRoleTab("ADMIN");
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 transition-colors ${
                roleTab === "ADMIN"
                  ? "bg-[#0A0A0B] text-white shadow-xs"
                  : "text-neutral-600 hover:text-black"
              }`}
            >
              <ShieldCheck className="h-4 w-4" /> Admin Login
            </button>
            <button
              type="button"
              onClick={() => {
                setRoleTab("MANAGER");
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 transition-colors ${
                roleTab === "MANAGER"
                  ? "bg-[#0A0A0B] text-white shadow-xs"
                  : "text-neutral-600 hover:text-black"
              }`}
            >
              <UserCog className="h-4 w-4" /> Manager Login
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="crm-identifier"
                className="block text-[11px] font-bold uppercase tracking-wider text-neutral-700"
              >
                {roleTab === "ADMIN"
                  ? "Admin Username or Mobile Number"
                  : "Manager Mobile Number or Username"}
              </label>
              <div className="relative mt-1.5">
                <User className="absolute left-3.5 top-3 h-4 w-4 text-neutral-500" />
                <input
                  id="crm-identifier"
                  type="text"
                  required
                  autoComplete="username"
                  placeholder={
                    roleTab === "ADMIN"
                      ? "admin.amin or 9820155410"
                      : "Mobile number or manager.amin"
                  }
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full rounded-lg border border-black/15 bg-white py-2.5 pl-10 pr-3 text-sm text-[#0A0A0B] outline-none focus:border-[#0A0A0B]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="crm-password"
                className="block text-[11px] font-bold uppercase tracking-wider text-neutral-700"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <KeyRound className="absolute left-3.5 top-3 h-4 w-4 text-neutral-500" />
                <input
                  id="crm-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="Enter password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-black/15 bg-white py-2.5 pl-10 pr-3 text-sm text-[#0A0A0B] outline-none focus:border-[#0A0A0B]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0A0A0B] py-3.5 text-xs font-bold uppercase tracking-[0.18em] text-white transition-colors hover:bg-neutral-800 disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              {submitting ? "Signing In..." : `Open CRM as ${roleTab}`}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
