export function formatINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "Hidden";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateIST(isoOrLabel: string): string {
  const date = new Date(isoOrLabel);
  if (Number.isNaN(date.getTime())) return isoOrLabel;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function parseMlAmount(mlSize: string | undefined | null): number {
  const match = String(mlSize ?? "").match(/(\d+)/);
  if (!match) return 1;
  return Math.max(1, parseInt(match[1], 10));
}

export function toTitleCaseName(input: string): string {
  return input.replace(/(^|\s)([a-z])/g, (_, space: string, ch: string) => {
    return `${space}${ch.toUpperCase()}`;
  });
}

export function formatVolumeMl(ml: number | undefined | null): string {
  const val = Math.max(0, Math.round(ml ?? 0));
  if (val >= 1000) {
    const liters = (val / 1000).toFixed(2).replace(/\.?0+$/, "");
    return `${val} ml (${liters} L)`;
  }
  return `${val} ml`;
}
