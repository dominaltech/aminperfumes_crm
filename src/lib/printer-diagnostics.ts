import {
  buildRawBtUri,
  buildReceiptEscPosBase64,
  buildTestPrintEscPosBase64,
} from "./escpos";
import { OfflineBillRecord, ShopSettings } from "./types";

const LOG_STORAGE_KEY = "amin_crm_printer_logs_v1";
const LAST_STATUS_KEY = "amin_crm_printer_last_status_v1";
const MAX_LOGS = 80;

export type PrinterCheckLevel = "OK" | "WARN" | "NOT_OK" | "INFO";

export interface PrinterLogEntry {
  id: string;
  timestamp: string;
  level: PrinterCheckLevel;
  step: string;
  summary: string;
  raw?: string;
}

export interface PrinterHealthReport {
  checkedAt: string;
  overallStatus: PrinterCheckLevel;
  platform: {
    os: "Android" | "Windows" | "iOS" | "Other";
    isAndroid: boolean;
    isStandalonePwa: boolean;
    isSecureHttps: boolean;
    userAgent: string;
  };
  capabilities: {
    rawBtIntentSupported: boolean;
    wsBridgeStatus: "CONNECTED" | "NOT_LISTENING" | "BLOCKED_OR_TIMEOUT";
    wsRawDetail: string;
    webBluetoothAvailable: boolean;
    webUsbAvailable: boolean;
    webSerialAvailable: boolean;
  };
  payloadCheck: {
    paperWidth: "58mm" | "80mm";
    columns: number;
    byteSize: number;
    base64UriLength: number;
    hasInitBytes: boolean;
    hasCutBytes: boolean;
    asciiClean: boolean;
  };
  checks: Array<{
    key: string;
    label: string;
    status: PrinterCheckLevel;
    message: string;
    raw: string;
  }>;
}

function nowIso(): string {
  return new Date().toISOString();
}

function formatIstLogTime(iso: string): string {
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

export function readPrinterLogs(): PrinterLogEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PrinterLogEntry[]) : [];
  } catch {
    return [];
  }
}

export function appendPrinterLog(
  entry: Omit<PrinterLogEntry, "id" | "timestamp">
): PrinterLogEntry[] {
  if (typeof window === "undefined") return [];
  const nextItem: PrinterLogEntry = {
    ...entry,
    id: `plog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowIso(),
  };
  const existing = readPrinterLogs();
  const updated = [nextItem, ...existing].slice(0, MAX_LOGS);
  try {
    localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event("amin-printer-logs-updated"));
  } catch {
    // ignore quota errors
  }
  return updated;
}

export function clearPrinterLogs(): PrinterLogEntry[] {
  if (typeof window === "undefined") return [];
  try {
    localStorage.removeItem(LOG_STORAGE_KEY);
    localStorage.removeItem(LAST_STATUS_KEY);
    window.dispatchEvent(new Event("amin-printer-logs-updated"));
  } catch {
    // ignore
  }
  return [];
}

export function saveLastDispatchStatus(status: {
  level: PrinterCheckLevel;
  summary: string;
  timestamp: string;
}) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LAST_STATUS_KEY, JSON.stringify(status));
    window.dispatchEvent(new Event("amin-printer-logs-updated"));
  } catch {
    // ignore
  }
}

export function readLastDispatchStatus(): {
  level: PrinterCheckLevel;
  summary: string;
  timestamp: string;
} | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(LAST_STATUS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function base64ToUint8Array(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function detectOs(ua: string): "Android" | "Windows" | "iOS" | "Other" {
  if (/android/i.test(ua)) return "Android";
  if (/iphone|ipad|ipod/i.test(ua)) return "iOS";
  if (/windows/i.test(ua)) return "Windows";
  return "Other";
}

export async function probeRawBtWebSocket(
  payloadBytes?: Uint8Array
): Promise<{
  status: "CONNECTED" | "NOT_LISTENING" | "BLOCKED_OR_TIMEOUT";
  sent: boolean;
  rawDetail: string;
}> {
  if (typeof window === "undefined" || typeof WebSocket === "undefined") {
    return {
      status: "BLOCKED_OR_TIMEOUT",
      sent: false,
      rawDetail: "WebSocket API unavailable in current runtime",
    };
  }

  return await new Promise((resolve) => {
    let settled = false;
    const finish = (res: {
      status: "CONNECTED" | "NOT_LISTENING" | "BLOCKED_OR_TIMEOUT";
      sent: boolean;
      rawDetail: string;
    }) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };

    try {
      const ws = new WebSocket("ws://127.0.0.1:40213/");
      ws.binaryType = "arraybuffer";

      const timer = window.setTimeout(() => {
        try {
          ws.close();
        } catch {
          // ignore
        }
        finish({
          status: "NOT_LISTENING",
          sent: false,
          rawDetail: "Timeout (1200ms) connecting to ws://127.0.0.1:40213/",
        });
      }, 1200);

      ws.onopen = () => {
        window.clearTimeout(timer);
        if (payloadBytes && payloadBytes.length > 0) {
          try {
            ws.send(payloadBytes.buffer);
            ws.close(1000, "Print sent");
            finish({
              status: "CONNECTED",
              sent: true,
              rawDetail: `Connected to ws://127.0.0.1:40213/ and transmitted ${payloadBytes.length} ESC/POS bytes`,
            });
            return;
          } catch (err) {
            ws.close();
            finish({
              status: "CONNECTED",
              sent: false,
              rawDetail: `Connected to ws://127.0.0.1:40213/ but send failed: ${
                err instanceof Error ? err.message : String(err)
              }`,
            });
            return;
          }
        }
        ws.close(1000, "Diagnostic probe OK");
        finish({
          status: "CONNECTED",
          sent: false,
          rawDetail: "Connected to ws://127.0.0.1:40213/ (local RawBT socket open)",
        });
      };

      ws.onerror = () => {
        window.clearTimeout(timer);
        finish({
          status: "NOT_LISTENING",
          sent: false,
          rawDetail:
            "ws://127.0.0.1:40213/ connection refused (normal on Android when RawBT uses rawbt: intent mode instead of background server)",
        });
      };
    } catch (err) {
      finish({
        status: "BLOCKED_OR_TIMEOUT",
        sent: false,
        rawDetail: `WebSocket exception (HTTPS mixed-content block or closed): ${
          err instanceof Error ? err.message : String(err)
        }`,
      });
    }
  });
}

export async function runPrinterDiagnostics(
  settings: ShopSettings,
  paperWidth: "58mm" | "80mm"
): Promise<PrinterHealthReport> {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const os = detectOs(ua);
  const isAndroid = os === "Android";
  const isStandalonePwa =
    typeof window !== "undefined" &&
    (window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as { standalone?: boolean }).standalone === true);
  const isSecureHttps =
    typeof window !== "undefined" ? Boolean(window.isSecureContext) : false;

  const navAny = (typeof navigator !== "undefined" ? navigator : {}) as {
    bluetooth?: unknown;
    usb?: unknown;
    serial?: unknown;
  };
  const webBluetoothAvailable = Boolean(navAny.bluetooth);
  const webUsbAvailable = Boolean(navAny.usb);
  const webSerialAvailable = Boolean(navAny.serial);

  const sampleB64 = buildTestPrintEscPosBase64(settings, paperWidth);
  const sampleBytes = base64ToUint8Array(sampleB64);
  const sampleUri = buildRawBtUri(sampleB64);
  const hasInitBytes =
    sampleBytes.length >= 2 &&
    sampleBytes[0] === 0x1b &&
    sampleBytes[1] === 0x40;
  const hasCutBytes =
    sampleBytes.length >= 4 &&
    sampleBytes[sampleBytes.length - 4] === 0x1d &&
    sampleBytes[sampleBytes.length - 3] === 0x56;

  // Verify no extended mojibake bytes appear in ESC/POS body (only known ESC/GS cmds + printable ASCII/LF)
  let asciiClean = true;
  for (let i = 0; i < sampleBytes.length; i++) {
    const byte = sampleBytes[i];
    if (byte > 0x7e && byte !== 0xfa) {
      asciiClean = false;
      break;
    }
  }

  const wsProbe = await probeRawBtWebSocket();
  const cols = paperWidth === "58mm" ? 32 : 48;

  const checks: PrinterHealthReport["checks"] = [
    {
      key: "device_os",
      label: "Mobile Device / OS",
      status: isAndroid ? "OK" : os === "iOS" ? "NOT_OK" : "WARN",
      message: isAndroid
        ? "Android detected — supports RawBT + PeriPeri BT-802 direct Bluetooth print"
        : os === "iOS"
        ? "iPhone / iPad detected — iOS blocks RawBT intents & Classic Bluetooth SPP. Use Android or System Print."
        : `${os} detected — use System Print / PDF (Windows POS-80 driver) instead of Android RawBT intent`,
      raw: `os=${os}; standalone=${isStandalonePwa}; ua=${ua}`,
    },
    {
      key: "pwa_context",
      label: "Secure App Context",
      status: isSecureHttps ? "OK" : "NOT_OK",
      message: isSecureHttps
        ? isStandalonePwa
          ? "HTTPS active & running inside installed PWA app"
          : "HTTPS active (running in mobile browser tab — install PWA or use Chrome for RawBT)"
        : "Not a secure HTTPS context — browser print & hardware APIs may be blocked",
      raw: `isSecureContext=${isSecureHttps}; displayMode=${
        isStandalonePwa ? "standalone" : "browser-tab"
      }; online=${typeof navigator !== "undefined" ? navigator.onLine : "unknown"}`,
    },
    {
      key: "escpos_payload",
      label: "ESC/POS Receipt Builder",
      status: hasInitBytes && hasCutBytes && asciiClean ? "OK" : "NOT_OK",
      message: `Formatted cleanly for ${paperWidth} (${cols} chars/line, ${sampleBytes.length} bytes, ASCII-safe)`,
      raw: `initESC@=${hasInitBytes}; cutGSV=${hasCutBytes}; asciiClean=${asciiClean}; uriLen=${sampleUri.length}`,
    },
    {
      key: "bt802_bluetooth_profile",
      label: "Bluetooth Pairing Check (BT-802)",
      status: isAndroid ? "WARN" : "INFO",
      message: isAndroid
        ? "Web browsers cannot read OS Bluetooth pairing state directly — verify BT-802 is paired in Android Bluetooth (PIN 0000) & selected in RawBT"
        : "BT-802 uses Classic Bluetooth SPP (PIN 0000); browser Web Bluetooth only scans BLE devices",
      raw: `navigator.bluetooth=${webBluetoothAvailable}; navigator.usb=${webUsbAvailable}; navigator.serial=${webSerialAvailable}; note=BT-802 uses Classic SPP 00001101`,
    },
    {
      key: "rawbt_bridge",
      label: "RawBT Print Bridge",
      status:
        wsProbe.status === "CONNECTED"
          ? "OK"
          : isAndroid
          ? "WARN"
          : "INFO",
      message:
        wsProbe.status === "CONNECTED"
          ? "Local RawBT socket CONNECTED on port 40213 — silent direct print ready"
          : isAndroid
          ? "RawBT socket 40213 not open — will send via Android rawbt: intent when you tap Print (install RawBT app if not installed)"
          : "RawBT socket 40213 not listening on this desktop/device (use System Print)",
      raw: `ws=${wsProbe.status}; detail=${wsProbe.rawDetail}`,
    },
  ];

  const hasError = checks.some((c) => c.status === "NOT_OK");
  const hasWarn = checks.some((c) => c.status === "WARN");
  const overallStatus: PrinterCheckLevel = hasError
    ? "NOT_OK"
    : hasWarn
    ? "WARN"
    : "OK";

  appendPrinterLog({
    level: overallStatus,
    step: "HEALTH CHECK",
    summary: `Diagnostics completed (${checks
      .map((c) => `${c.label}: ${c.status}`)
      .join(" | ")})`,
    raw: checks.map((c) => `[${c.key}=${c.status}] ${c.raw}`).join("\n"),
  });

  return {
    checkedAt: nowIso(),
    overallStatus,
    platform: {
      os,
      isAndroid,
      isStandalonePwa,
      isSecureHttps,
      userAgent: ua,
    },
    capabilities: {
      rawBtIntentSupported: isAndroid,
      wsBridgeStatus: wsProbe.status,
      wsRawDetail: wsProbe.rawDetail,
      webBluetoothAvailable,
      webUsbAvailable,
      webSerialAvailable,
    },
    payloadCheck: {
      paperWidth,
      columns: cols,
      byteSize: sampleBytes.length,
      base64UriLength: sampleUri.length,
      hasInitBytes,
      hasCutBytes,
      asciiClean,
    },
    checks,
  };
}

export async function dispatchDirectPrintWithLogs(params: {
  kind: "TEST" | "BILL";
  bill?: OfflineBillRecord;
  settings: ShopSettings;
  paperWidth: "58mm" | "80mm";
  showPrices: boolean;
  onFallbackSystemPrint?: () => void;
}): Promise<{ ok: boolean; status: PrinterCheckLevel; message: string }> {
  const { kind, bill, settings, paperWidth, showPrices, onFallbackSystemPrint } =
    params;
  const label = kind === "TEST" ? "BT-802 Test Print" : `Bill ${bill?.billNo ?? ""}`;
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const os = detectOs(ua);
  const cols = paperWidth === "58mm" ? 32 : 48;

  // Step 1: Build ESC/POS Payload
  let b64 = "";
  let bytes: Uint8Array;
  try {
    b64 =
      kind === "TEST" || !bill
        ? buildTestPrintEscPosBase64(settings, paperWidth)
        : buildReceiptEscPosBase64(bill, settings, {
            paperWidth,
            showPrices,
          });
    bytes = base64ToUint8Array(b64);
    const uri = buildRawBtUri(b64);

    appendPrinterLog({
      level: "OK",
      step: "STEP 1 · ESC/POS BUILD",
      summary: `${label}: Built ${bytes.length} ESC/POS bytes for ${paperWidth} (${cols} cols)`,
      raw: `type=${kind}; paper=${paperWidth}; cols=${cols}; bytes=${bytes.length}; uriLen=${uri.length}; init=${bytes[0] === 0x1b && bytes[1] === 0x40}`,
    });

    if (uri.length > 32000) {
      appendPrinterLog({
        level: "WARN",
        step: "STEP 1 · SIZE CHECK",
        summary: `Payload URI is large (${uri.length} chars) — very long bills may exceed some Android intent limits`,
        raw: `uriLen=${uri.length}`,
      });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    appendPrinterLog({
      level: "NOT_OK",
      step: "STEP 1 · ESC/POS BUILD",
      summary: `Failed to generate thermal receipt bytes: ${msg}`,
      raw: `error=${msg}`,
    });
    saveLastDispatchStatus({
      level: "NOT_OK",
      summary: `Build Error: ${msg}`,
      timestamp: nowIso(),
    });
    return { ok: false, status: "NOT_OK", message: msg };
  }

  // Step 2: Check Device & OS
  if (os !== "Android") {
    appendPrinterLog({
      level: os === "iOS" ? "NOT_OK" : "WARN",
      step: "STEP 2 · DEVICE CHECK",
      summary:
        os === "iOS"
          ? "Device is iPhone/iPad — RawBT Bluetooth intent cannot run on iOS. Opening System Print instead."
          : `Device is ${os} (not Android) — RawBT Android intent skipped. Opening System Print (${paperWidth}).`,
      raw: `os=${os}; ua=${ua}`,
    });
    if (onFallbackSystemPrint) {
      onFallbackSystemPrint();
    }
    saveLastDispatchStatus({
      level: "WARN",
      summary: `Triggered System Print on ${os} (RawBT is Android-only)`,
      timestamp: nowIso(),
    });
    return {
      ok: true,
      status: "WARN",
      message: `Opened System Print (${os}). Use Android phone for direct RawBT Bluetooth printing.`,
    };
  }

  appendPrinterLog({
    level: "OK",
    step: "STEP 2 · DEVICE CHECK",
    summary: `Android mobile verified (${
      window.matchMedia("(display-mode: standalone)").matches
        ? "Installed PWA"
        : "Browser Tab"
    })`,
    raw: `os=Android; online=${navigator.onLine}; secure=${window.isSecureContext}; ua=${ua}`,
  });

  // Step 3: Try silent WebSocket bridge (ws://127.0.0.1:40213) first if RawBT service is listening
  const wsRes = await probeRawBtWebSocket(bytes);
  if (wsRes.sent) {
    appendPrinterLog({
      level: "OK",
      step: "STEP 3 · RAWBT SOCKET",
      summary: `${label}: Sent directly to RawBT socket (127.0.0.1:40213). Check if paper printed from BT-802.`,
      raw: wsRes.rawDetail,
    });
    saveLastDispatchStatus({
      level: "OK",
      summary: `${label}: Sent via RawBT Socket (${bytes.length} bytes)`,
      timestamp: nowIso(),
    });
    return {
      ok: true,
      status: "OK",
      message: "Sent receipt directly to RawBT printer service.",
    };
  }

  appendPrinterLog({
    level: "INFO",
    step: "STEP 3 · RAWBT SOCKET",
    summary:
      "Local socket 40213 not listening -> Switching to Android RawBT App Intent",
    raw: wsRes.rawDetail,
  });

  // Step 4: Fire rawbt:base64,... Intent and monitor if Android switches focus to RawBT
  const rawBtUrl = buildRawBtUri(b64);
  const intentOutcome = await new Promise<"HANDED_OFF" | "STAYED_IN_APP">(
    (resolve) => {
      let leftApp = false;
      const markLeft = () => {
        if (document.visibilityState === "hidden" || !document.hasFocus()) {
          leftApp = true;
        }
      };
      const onVis = () => markLeft();
      const onBlur = () => {
        leftApp = true;
      };
      document.addEventListener("visibilitychange", onVis);
      window.addEventListener("blur", onBlur);

      try {
        const a = document.createElement("a");
        a.href = rawBtUrl;
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        window.setTimeout(() => a.remove(), 200);
      } catch {
        window.location.href = rawBtUrl;
      }

      window.setTimeout(() => {
        document.removeEventListener("visibilitychange", onVis);
        window.removeEventListener("blur", onBlur);
        resolve(leftApp ? "HANDED_OFF" : "STAYED_IN_APP");
      }, 1400);
    }
  );

  if (intentOutcome === "HANDED_OFF") {
    appendPrinterLog({
      level: "OK",
      step: "STEP 4 · RAWBT INTENT",
      summary: `${label}: Android handed print job to RawBT app! If paper still did not print, check BT-802 power, Bluetooth pairing (PIN 0000), paper roll cover, or press BT-802 power 3x for ESC/POS Receipt mode.`,
      raw: `intent=rawbt:base64; focusTransferred=true; bytes=${bytes.length}`,
    });
    saveLastDispatchStatus({
      level: "OK",
      summary: `${label}: Handed to RawBT on Android (${bytes.length} bytes)`,
      timestamp: nowIso(),
    });
    return {
      ok: true,
      status: "OK",
      message: "Sent ESC/POS receipt to RawBT on Android.",
    };
  }

  appendPrinterLog({
    level: "NOT_OK",
    step: "STEP 4 · RAWBT INTENT",
    summary:
      "Browser stayed in focus — RawBT did NOT respond to rawbt: intent. Possible causes: (1) RawBT app is not installed from Play Store, (2) Mobile browser/PWA blocked custom scheme intent, or (3) Use 'System Print / PDF' and pick RawBT Print Service instead.",
    raw: `intent=rawbt:base64; focusTransferred=false; visibilityState=${document.visibilityState}; hasFocus=${document.hasFocus()}`,
  });
  saveLastDispatchStatus({
    level: "NOT_OK",
    summary:
      "RawBT did not open — install RawBT app or tap System Print / PDF",
    timestamp: nowIso(),
  });
  return {
    ok: false,
    status: "NOT_OK",
    message:
      "RawBT did not open. Check logs at bottom of Settings or try System Print / PDF.",
  };
}

export function buildCopyableDiagnosticBundle(
  report: PrinterHealthReport | null,
  logs: PrinterLogEntry[],
  settings: ShopSettings,
  paperWidth: "58mm" | "80mm"
): string {
  const last = readLastDispatchStatus();
  const lines: string[] = [
    "=== AMIN PERFUMES CRM - PRINTER DIAGNOSTIC REPORT ===",
    `Generated (IST): ${formatIstLogTime(nowIso())}`,
    `Shop: ${settings.shopName} | Paper Setting: ${paperWidth} (${
      paperWidth === "80mm" ? "48 cols / 72mm" : "32 cols"
    })`,
    `Last Print Result: ${
      last ? `[${last.level}] ${last.summary} (${formatIstLogTime(last.timestamp)})` : "Not tested yet"
    }`,
    "",
  ];

  if (report) {
    lines.push(`--- HEALTH CHECKS (Overall: ${report.overallStatus}) ---`);
    lines.push(
      `OS: ${report.platform.os} | PWA Standalone: ${report.platform.isStandalonePwa} | HTTPS: ${report.platform.isSecureHttps}`
    );
    lines.push(
      `WS Bridge (127.0.0.1:40213): ${report.capabilities.wsBridgeStatus}`
    );
    lines.push(
      `APIs -> WebBluetooth: ${report.capabilities.webBluetoothAvailable} | WebUSB: ${report.capabilities.webUsbAvailable} | WebSerial: ${report.capabilities.webSerialAvailable}`
    );
    lines.push(
      `Test Payload -> ${report.payloadCheck.byteSize} bytes | ${report.payloadCheck.columns} cols | ESC@=${report.payloadCheck.hasInitBytes} | Cut=${report.payloadCheck.hasCutBytes} | CleanASCII=${report.payloadCheck.asciiClean}`
    );
    for (const c of report.checks) {
      lines.push(`  [${c.status}] ${c.label}: ${c.message}`);
      lines.push(`     RAW: ${c.raw}`);
    }
    lines.push("");
  }

  lines.push(`--- FIELD EVENT LOGS (${logs.length} entries, newest first) ---`);
  if (logs.length === 0) {
    lines.push("  No print events recorded yet.");
  } else {
    for (const entry of logs) {
      lines.push(
        `[${formatIstLogTime(entry.timestamp)}] [${entry.level}] [${entry.step}] ${entry.summary}`
      );
      if (entry.raw) {
        lines.push(`    RAW: ${entry.raw}`);
      }
    }
  }
  lines.push("");
  lines.push("--- USER AGENT ---");
  lines.push(typeof navigator !== "undefined" ? navigator.userAgent : "unknown");
  return lines.join("\n");
}

