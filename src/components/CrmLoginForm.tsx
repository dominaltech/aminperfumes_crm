"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, User } from "lucide-react";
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#121212] px-6 py-8 text-white">
      <div className="w-full max-w-[420px]">
        {/* Exact Flutter Login Brand Header */}
        <div className="mb-8 text-center">
          <AminBrandLogo
            variant="mark"
            className="mx-auto mb-3 h-10 w-auto text-[#D4AF37]"
            label="AMIN Perfumes Official Logo"
          />
          <h1
            className="text-[40px] font-semibold tracking-[0.25em] text-white leading-none"
            style={{ fontFamily: "Georgia, 'Playfair Display', serif" }}
          >
            AMIN
          </h1>
          <p className="mt-1.5 text-[11px] font-bold uppercase tracking-[0.32em] text-[#D4AF37]">
            Boutique Billing CRM
          </p>
        </div>

        {/* Exact Flutter Dark Login Card (#161619) */}
        <div className="rounded-[16px] border border-[#D4AF37]/25 bg-[#161619] p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
            SELECT STAFF LOGIN
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              aria-label="Admin Login"
              onClick={() => {
                setRoleTab("ADMIN");
                setError(null);
              }}
              className={`rounded-[10px] border px-3 py-2.5 text-left transition-colors ${
                roleTab === "ADMIN"
                  ? "border-[#D4AF37] bg-[#D4AF37] text-[#121212]"
                  : "border-white/25 bg-[#121212] text-white hover:border-white/50"
              }`}
            >
              <p className="text-xs font-extrabold">ADMIN</p>
              <p
                className={`mt-0.5 text-[10px] ${
                  roleTab === "ADMIN" ? "text-black/80" : "text-white/60"
                }`}
              >
                Full CRM + Analytics
              </p>
            </button>

            <button
              type="button"
              aria-label="Manager Login"
              onClick={() => {
                setRoleTab("MANAGER");
                setError(null);
              }}
              className={`rounded-[10px] border px-3 py-2.5 text-left transition-colors ${
                roleTab === "MANAGER"
                  ? "border-[#D4AF37] bg-[#D4AF37] text-[#121212]"
                  : "border-white/25 bg-[#121212] text-white hover:border-white/50"
              }`}
            >
              <p className="text-xs font-extrabold">MANAGER</p>
              <p
                className={`mt-0.5 text-[10px] ${
                  roleTab === "MANAGER" ? "text-black/80" : "text-white/60"
                }`}
              >
                Admin-Toggled Scope
              </p>
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-[8px] border border-red-400 bg-red-900/45 px-3 py-2.5 text-xs text-white"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <div>
              <label
                htmlFor="crm-identifier"
                className="mb-1 block text-[11px] font-medium text-white/60"
              >
                {roleTab === "ADMIN"
                  ? "Admin Username or Phone"
                  : "Manager Username or Phone"}
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-3.5 h-4 w-4 text-[#D4AF37]" />
                <input
                  id="crm-identifier"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={roleTab === "ADMIN" ? "admin.amin" : "manager.amin"}
                  className="w-full rounded-[4px] border border-[#E5DFD3]/25 bg-[#121212] py-3 pl-10 pr-3.5 text-sm text-white placeholder:text-white/30 outline-none focus:border-[#C5A059]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="crm-password"
                className="mb-1 block text-[11px] font-medium text-white/60"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-[#D4AF37]" />
                <input
                  id="crm-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-[4px] border border-[#E5DFD3]/25 bg-[#121212] py-3 pl-10 pr-3.5 text-sm text-white placeholder:text-white/30 outline-none focus:border-[#C5A059]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full rounded-[3px] bg-[#D4AF37] py-3.5 text-[11.5px] font-bold uppercase tracking-[0.16em] text-[#121212] transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              {submitting
                ? "SIGNING IN..."
                : roleTab === "ADMIN"
                ? "SIGN IN AS ADMIN"
                : "SIGN IN AS MANAGER"}
            </button>
          </form>
        </div>

        <div className="mt-5 rounded-[12px] border border-white/12 bg-white/5 p-3.5 text-xs leading-relaxed text-white/75">
          {roleTab === "ADMIN"
            ? "Admin Mode: Full POS billing, live stock edits, online order fulfillment, analytics, total sales, and pricing."
            : "Manager Mode: Role-authenticated access. Analytics, total sales, and prices follow Admin Settings toggles."}
        </div>
      </div>
    </div>
  );
}
