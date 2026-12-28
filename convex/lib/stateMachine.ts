import { LIMITS, type LoanStatus } from "./constants.ts";

/**
 * Explicit loan state machine.
 * Enforces valid transitions inside Convex mutations so clients cannot
 * jump directly from `pending` to `returned` or revive a `declined` loan.
 */
export const ALLOWED_LOAN_TRANSITIONS: Record<LoanStatus, readonly LoanStatus[]> =
  {
    pending: ["approved", "declined"],
    approved: ["returned"],
    declined: [],
    returned: [],
  };

export function canTransitionLoan(from: LoanStatus, to: LoanStatus): boolean {
  return ALLOWED_LOAN_TRANSITIONS[from].includes(to);
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseIsoDateToUtcMs(dateStr: string): number | null {
  if (!ISO_DATE_RE.test(dateStr)) {
    return null;
  }
  const [y, m, d] = dateStr.split("-").map(Number);
  const ms = Date.UTC(y, m - 1, d);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return ms;
}

export function getTodayIsoDate(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function validateDateRange(
  startDate: string,
  endDate: string,
  todayIso: string = getTodayIsoDate(),
): { ok: true } | { ok: false; error: string } {
  const startMs = parseIsoDateToUtcMs(startDate);
  const endMs = parseIsoDateToUtcMs(endDate);
  const todayMs = parseIsoDateToUtcMs(todayIso);

  if (startMs === null || endMs === null || todayMs === null) {
    return { ok: false, error: "Dates must use valid YYYY-MM-DD format." };
  }
  if (startMs < todayMs) {
    return { ok: false, error: "Start date cannot be in the past." };
  }
  if (endMs < startMs) {
    return { ok: false, error: "End date must be on or after the start date." };
  }
  const durationDays = Math.floor((endMs - startMs) / 86_400_000) + 1;
  if (durationDays > LIMITS.maxLoanDays) {
    return {
      ok: false,
      error: `Loans cannot exceed ${LIMITS.maxLoanDays} days.`,
    };
  }
  return { ok: true };
}

/** Inclusive date-range overlap check for YYYY-MM-DD strings. */
export function datesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function isLoanOverdue(
  loan: { status: LoanStatus; endDate: string },
  todayIso: string = getTodayIsoDate(),
): boolean {
  return loan.status === "approved" && loan.endDate < todayIso;
}
