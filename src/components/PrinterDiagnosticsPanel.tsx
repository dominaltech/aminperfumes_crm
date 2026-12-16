"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Info,
  Printer,
  RefreshCw,
  Trash2,
  XCircle,
} from "lucide-react";
import { useCrmState } from "@/components/providers/CrmStateProvider";
import {
  buildCopyableDiagnosticBundle,
  clearPrinterLogs,
  dispatchDirectPrintWithLogs,
  PrinterCheckLevel,
  PrinterHealthReport,
  PrinterLogEntry,
  readLastDispatchStatus,
  readPrinterLogs,
  runPrinterDiagnostics,
} from "@/lib/printer-diagnostics";

function levelBadge(level: PrinterCheckLevel) {
  switch (level) {
    case "OK":
      return {
        text: "OK",
        cls: "bg-[#157A4F]/15 text-[#157A4F] border-[#157A4F]/30",
        Icon: CheckCircle2,
      };
    case "NOT_OK":
      return {
        text: "NOT OK",
        cls: "bg-[#B91C1C]/15 text-[#B91C1C] border-[#B91C1C]/30",
        Icon: XCircle,
      };
    case "WARN":
      return {
        text: "CHECK",
        cls: "bg-[#B45309]/15 text-[#B45309] border-[#B45309]/30",
        Icon: AlertTriangle,
      };
    default:
      return {
        text: "INFO",
        cls: "bg-[#F4EFE4] text-[#121212] border-[#E5DFD3]",
        Icon: Info,
      };
  }
}

function formatLogClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(d);
}

export function PrinterDiagnosticsPanel() {
  const { settings, paperWidth, showPrices, showToast } = useCrmState();
  const [report, setReport] = useState<PrinterHealthReport | null>(null);
  const [logs, setLogs] = useState<PrinterLogEntry[]>([]);
  const [lastStatus, setLastStatus] = useState<{
    level: PrinterCheckLevel;
    summary: string;
    timestamp: string;
  } | null>(null);
  const [checking, setChecking] = useState(false);
  const [testingPrint, setTestingPrint] = useState(false);
  const [copied, setCopied] = useState(false);

  const syncFromStorage = useCallback(() => {
    setLogs(readPrinterLogs());
    setLastStatus(readLastDispatchStatus());
  }, []);

  const handleRunHealthCheck = useCallback(async () => {
    setChecking(true);
    try {
      const next = await runPrinterDiagnostics(settings, paperWidth);
      setReport(next);
      syncFromStorage();
    } finally {
      setChecking(false);
    }
  }, [settings, paperWidth, syncFromStorage]);

  useEffect(() => {
    syncFromStorage();
    void handleRunHealthCheck();
    const onUpdated = () => syncFromStorage();
    window.addEventListener("amin-printer-logs-updated", onUpdated);
    return () =>
      window.removeEventListener("amin-printer-logs-updated", onUpdated);
  }, [handleRunHealthCheck, syncFromStorage]);

  const handleRunTestPrint = async () => {
    setTestingPrint(true);
    try {
      const res = await dispatchDirectPrintWithLogs({
        kind: "TEST",
        settings,
        paperWidth,
        showPrices,
        onFallbackSystemPrint: () => window.print(),
      });
      syncFromStorage();
      showToast(res.message);
    } finally {
      setTestingPrint(false);
    }
  };

  const handleCopyLogs = async () => {
    const bundle = buildCopyableDiagnosticBundle(
      report,
      logs,
      settings,
      paperWidth
    );
    try {
      await navigator.clipboard.writeText(bundle);
      setCopied(true);
      showToast("All printer diagnostic logs copied");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      showToast("Clipboard blocked — please select logs manually");
    }
  };

  const handleClear = () => {
    clearPrinterLogs();
    syncFromStorage();
    showToast("Cleared saved printer logs");
  };

  return (
    <section
      id="printer-diagnostics"
      className="amin-card space-y-4 p-5 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DFD3] pb-3">
        <div>
          <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-[#121212]">
            <Printer className="h-4.5 w-4.5 text-[#9C7A38]" /> Printer
            Diagnostics &amp; Field Logs
          </h2>
          <p className="mt-0.5 text-[11px] text-[#666666]">
            Live PeriPeri BT-802 connection checks, failure reasons, and raw logs
            (for mobile troubleshooting)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleRunHealthCheck()}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] px-3 py-2 text-[11px] font-bold text-[#121212] hover:border-[#121212] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`}
            />{" "}
            Check Status
          </button>

          <button
            type="button"
            disabled={testingPrint}
            onClick={() => void handleRunTestPrint()}
            className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#121212] px-3 py-2 text-[11px] font-bold uppercase text-[#D4AF37] hover:bg-neutral-800 disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" />{" "}
            {testingPrint ? "Testing..." : "Test Print BT-802"}
          </button>

          <button
            type="button"
            onClick={() => void handleCopyLogs()}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#C5A059] bg-[#D4AF37]/15 px-3 py-2 text-[11px] font-bold text-[#121212] hover:bg-[#D4AF37]/30"
          >
            <Copy className="h-3.5 w-3.5" />{" "}
            {copied ? "Copied!" : "Copy All Logs"}
          </button>
        </div>
      </div>

      {/* Summary Cards: Last Print Attempt + Individual Pre-Flight Checks */}
      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[#121212]">
              Last Print Dispatch
            </span>
            {lastStatus ? (
              (() => {
                const badge = levelBadge(lastStatus.level);
                return (
                  <span
                    className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}
                  >
                    <badge.Icon className="h-3 w-3" /> {badge.text}
                  </span>
                );
              })()
            ) : (
              <span className="rounded-[4px] border border-[#E5DFD3] bg-white px-2 py-0.5 text-[10px] font-bold text-[#666666]">
                NOT TESTED YET
              </span>
            )}
          </div>
          <p className="mt-1.5 text-[11px] text-[#121212]">
            {lastStatus
              ? lastStatus.summary
              : "Tap 'Test Print BT-802' above to run a live print check."}
          </p>
          {lastStatus && (
            <p className="mt-1 text-[10px] text-[#666666]">
              At {formatLogClock(lastStatus.timestamp)}
            </p>
          )}
        </div>

        {report?.checks.map((c) => {
          const badge = levelBadge(c.status);
          return (
            <div
              key={c.key}
              className="rounded-[4px] border border-[#E5DFD3] bg-white p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#121212]">{c.label}</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}
                >
                  <badge.Icon className="h-3 w-3" /> {badge.text}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-[#121212]">{c.message}</p>
              <p className="mt-1 break-all font-mono text-[9.5px] text-[#666666]">
                RAW: {c.raw}
              </p>
            </div>
          );
        })}
      </div>

      {/* Physical BT-802 Hardware Error Guide (No laptop needed) */}
      <div className="rounded-[4px] border border-[#C5A059]/40 bg-[#F4EFE4] p-3.5 text-[11px]">
        <p className="font-bold text-[#121212]">
          Quick Shop-Floor Fix Guide (PeriPeri BT-802)
        </p>
        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#121212]">
          <li>
            <strong>Red flashing light + beeping:</strong> Open cover and pull
            2-3 inches of thermal paper out, then shut cover firmly.
          </li>
          <li>
            <strong>Nothing prints OR prints random symbols:</strong> Press
            printer power button <strong>3 times quickly</strong> to switch from
            Label (CPCL) mode into <strong>Receipt (ESC/POS) mode</strong>.
          </li>
          <li>
            <strong>Bluetooth asks for PIN:</strong> Pair with{" "}
            <code className="rounded bg-white px-1 font-mono">0000</code> in
            Android Settings &rarr; Bluetooth, then open <strong>RawBT</strong>{" "}
            and select <strong>BT-802 (80mm / 48 chars)</strong>.
          </li>
          <li>
            <strong>RawBT not printing from background:</strong> Set RawBT
            Battery Usage to <em>Unrestricted / No Restrictions</em>.
          </li>
        </ul>
      </div>

      {/* Detailed Step-by-Step Logs */}
      <div className="space-y-2 border-t border-[#E5DFD3] pt-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-bold uppercase tracking-wider text-[#666666]">
            Detailed Print &amp; Connection Logs ({logs.length})
          </p>
          {logs.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 rounded-[4px] border border-[#B91C1C]/30 px-2.5 py-1 text-[10.5px] font-bold text-[#B91C1C] hover:bg-[#B91C1C]/10"
            >
              <Trash2 className="h-3 w-3" /> Clear Logs
            </button>
          )}
        </div>

        <div className="max-h-80 space-y-2 overflow-y-auto rounded-[4px] border border-[#E5DFD3] bg-[#F9F6F0] p-2.5">
          {logs.length === 0 ? (
            <p className="py-4 text-center text-[11px] text-[#666666]">
              No print logs yet. Tap Check Status or Test Print BT-802 above.
            </p>
          ) : (
            logs.map((entry) => {
              const badge = levelBadge(entry.level);
              return (
                <div
                  key={entry.id}
                  className="rounded-[4px] border border-[#E5DFD3] bg-white p-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-[4px] border px-1.5 py-0.5 text-[9.5px] font-bold ${badge.cls}`}
                      >
                        <badge.Icon className="h-2.5 w-2.5" /> {badge.text}
                      </span>
                      <span className="rounded-[4px] bg-[#121212] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#D4AF37]">
                        {entry.step}
                      </span>
                    </div>
                    <span className="text-[10px] text-[#666666]">
                      {formatLogClock(entry.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] font-medium text-[#121212]">
                    {entry.summary}
                  </p>
                  {entry.raw && (
                    <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap break-all rounded-[4px] bg-[#F9F6F0] px-2 py-1 font-mono text-[9.5px] text-[#666666]">
                      RAW: {entry.raw}
                    </pre>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}

