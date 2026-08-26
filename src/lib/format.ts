export function naira(kobo: number | null | undefined): string {
  const value = (kobo ?? 0) / 100;
  return `₦${value.toLocaleString("en-NG", {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function toKobo(input: string | number): number {
  const n = typeof input === "number" ? input : Number(String(input).replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function compact(n: number | null | undefined): string {
  return new Intl.NumberFormat("en", { notation: "compact" }).format(n ?? 0);
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

export function rating(sum: number | null | undefined, count: number | null | undefined): string {
  if (!count) return "New";
  return ((sum ?? 0) / count).toFixed(1);
}

export function readingTime(words: number): string {
  const mins = Math.max(1, Math.round(words / 220));
  return `${mins} min read`;
}
