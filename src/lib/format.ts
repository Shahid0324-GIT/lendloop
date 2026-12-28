import { ConvexError } from "convex/values";

export function formatRelativeTime(timestampMs: number, nowMs: number = Date.now()): string {
  const diffSec = Math.round((nowMs - timestampMs) / 1000);
  if (diffSec < 60) {
    return "just now";
  }
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) {
    return diffMin === 1 ? "1 minute ago" : `${diffMin} minutes ago`;
  }
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) {
    return diffHours === 1 ? "1 hour ago" : `${diffHours} hours ago`;
  }
  const diffDays = Math.round(diffHours / 24);
  if (diffDays < 30) {
    return diffDays === 1 ? "1 day ago" : `${diffDays} days ago`;
  }
  const diffMonths = Math.round(diffDays / 30);
  return diffMonths === 1 ? "1 month ago" : `${diffMonths} months ago`;
}

export function formatDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function getTodayIsoLocal(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getFriendlyError(err: unknown): string {
  const raw =
    err instanceof ConvexError
      ? typeof err.data === "string"
        ? err.data
        : "Request could not be completed."
      : err instanceof Error
        ? err.message
        : "Something went wrong. Please try again.";

  // Strip machine prefixes like "FORBIDDEN: " or "CONFLICT: " for clean UI messages
  return raw.replace(/^[A-Z_]+:\s*/, "");
}
