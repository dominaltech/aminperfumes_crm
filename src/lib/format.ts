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

