"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Lock, ShieldCheck, User, UserCog } from "lucide-react";
import { useCrmState } from "@/components/providers/CrmStateProvider";

export default function CrmLoginPage() {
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
      router.push("/");
    } else {
      setError(res.error || "Invalid credentials");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0A0A0B] px-4 py-12 text-white">
      <div className="w-full max-w-md rounded-2xl border border-[#C5A059]/30 bg-[#161619] p-7 shadow-2xl">
        <div className="text-center">
          <h1 className="font-serif text-4xl font-semibold tracking-[0.28em]">
            AMIN
          </h1>
          <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.3em] text-[#D4AF37]">
            Boutique Billing CRM • PWA
          </p>
        </div>

        {/* Dual Login Tabs */}
        <div className="mt-6 grid grid-cols-2 gap-2 rounded-xl bg-[#0A0A0B] p-1.5 text-xs font-bold uppercase">
          <button
            type="button"
            onClick={() => {
              setRoleTab("ADMIN");
              setError(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 ${
              roleTab === "ADMIN"
                ? "bg-[#D4AF37] text-[#0A0A0B]"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <ShieldCheck className="h-4 w-4" /> Admin
          </button>
          <button
            type="button"
            onClick={() => {
              setRoleTab("MANAGER");
              setError(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 ${
              roleTab === "MANAGER"
                ? "bg-[#D4AF37] text-[#0A0A0B]"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <UserCog className="h-4 w-4" /> Manager
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-300">
              {roleTab === "ADMIN"
                ? "Admin Username or Mobile"
                : "Manager Username or Mobile"}
            </label>
            <div className="relative mt-1.5">
              <User className="absolute left-3 top-3 h-4 w-4 text-[#D4AF37]" />
              <input
                type="text"
                required
                placeholder={roleTab === "ADMIN" ? "admin.amin" : "manager.amin"}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="w-full rounded border border-white/15 bg-[#0A0A0B] py-2.5 pl-10 pr-3 text-sm text-white outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-300">
              Password
            </label>
            <div className="relative mt-1.5">
              <KeyRound className="absolute left-3 top-3 h-4 w-4 text-[#D4AF37]" />
              <input
                type="password"
                required
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded border border-white/15 bg-[#0A0A0B] py-2.5 pl-10 pr-3 text-sm text-white outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded bg-[#D4AF37] py-3.5 text-xs font-bold uppercase tracking-[0.2em] text-[#0A0A0B] hover:bg-[#C5A059] disabled:opacity-60"
          >
            <Lock className="h-3.5 w-3.5" />
            {submitting
              ? "Signing In..."
              : roleTab === "ADMIN"
              ? "Sign In as Admin"
              : "Sign In as Manager"}
          </button>
        </form>

        <p className="mt-5 rounded-xl border border-white/10 bg-white/5 p-3.5 text-[11px] leading-relaxed text-neutral-300">
          {roleTab === "ADMIN"
            ? "Admin Mode: Full counter billing, live stock sync, online orders, analytics, total sales, and pricing."
            : "Manager Mode: Live counter POS & stock synced to Supabase. Analytics, total sales, and prices follow Admin Settings toggles."}
        </p>
      </div>
    </div>
  );
}

