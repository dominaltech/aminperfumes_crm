"use client";

import React from "react";
import { CheckCircle2, Download, MoreVertical, Share, X } from "lucide-react";
import { AminBrandLogo } from "@/components/AminBrandLogo";

export function PwaInstallModal({
  open,
  onClose,
  canPromptNative,
  isStandalone,
  onNativeInstall,
}: {
  open: boolean;
  onClose: () => void;
  canPromptNative: boolean;
  isStandalone: boolean;
  onNativeInstall: () => Promise<void>;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4">
      <div className="w-full max-w-md rounded-t-2xl border border-black/10 bg-white p-6 text-[#0A0A0B] shadow-2xl sm:rounded-2xl">
        <div className="flex items-start justify-between border-b border-black/10 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F172A] text-[#E7CF9B]">
              <AminBrandLogo variant="mark" className="h-5 w-auto" />
            </span>
            <div>
              <h2 className="font-serif text-lg font-bold">Install AMIN CRM App</h2>
              <p className="text-[11px] text-neutral-500">
                Full-screen mobile POS &amp; offline billing PWA
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install guide"
            className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 hover:text-black"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs">
          {isStandalone ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-900">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="font-bold">App Already Installed</p>
                <p className="text-[11px] text-emerald-800">
                  AMIN CRM is running in standalone app mode on this device.
                </p>
              </div>
            </div>
          ) : canPromptNative ? (
            <div className="space-y-3">
              <p className="text-neutral-700 leading-relaxed">
                Install AMIN CRM directly onto your phone or desktop home screen for instant full-screen counter billing and offline queue support.
              </p>
              <button
                type="button"
                onClick={async () => {
                  await onNativeInstall();
                  onClose();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0A0A0B] py-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-neutral-800"
              >
                <Download className="h-4 w-4" /> Install App Now
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="rounded-xl border border-black/10 bg-neutral-50 p-3.5">
                <p className="flex items-center gap-2 font-bold text-[#0A0A0B]">
                  <MoreVertical className="h-4 w-4 shrink-0" /> Android Chrome / Edge
                </p>
                <p className="mt-1 text-[11px] text-neutral-600">
                  Tap the browser menu icon at the top-right, then select{" "}
                  <span className="font-semibold text-black">Add to Home screen</span> or{" "}
                  <span className="font-semibold text-black">Install app</span>.
                </p>
              </div>
              <div className="rounded-xl border border-black/10 bg-neutral-50 p-3.5">
                <p className="flex items-center gap-2 font-bold text-[#0A0A0B]">
                  <Share className="h-4 w-4 shrink-0" /> iPhone / iPad Safari
                </p>
                <p className="mt-1 text-[11px] text-neutral-600">
                  Tap the <span className="font-semibold text-black">Share</span> button in Safari, scroll down, and tap{" "}
                  <span className="font-semibold text-black">Add to Home Screen</span>.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

