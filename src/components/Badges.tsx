import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  CATEGORY_LABELS,
  CONDITION_LABELS,
  LOAN_STATUS_LABELS,
  type LoanStatus,
  type ToolCategory,
  type ToolCondition,
} from "@convex/lib/constants";
import { formatRelativeTime } from "@/lib/format";

export function CategoryBadge({ category }: { category: ToolCategory }) {
  return (
    <span className="inline-flex items-center rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-xs font-medium text-stone-700">
      {CATEGORY_LABELS[category] ?? category}
    </span>
  );
}

export function ConditionBadge({ condition }: { condition: ToolCondition }) {
  return (
    <span className="inline-flex items-center rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600">
      {CONDITION_LABELS[condition] ?? condition}
    </span>
  );
}

export function TrustedLenderBadge() {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800"
      title="Verified by a LendLoop admin"
    >
      <ShieldCheck className="h-3.5 w-3.5" />
      Trusted Lender
    </span>
  );
}

export function LoanStatusBadge({
  status,
  isOverdue = false,
}: {
  status: LoanStatus;
  isOverdue?: boolean;
}) {
  if (isOverdue && status === "approved") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-800">
        <AlertTriangle className="h-3.5 w-3.5" />
        Overdue
      </span>
    );
  }

  const styles: Record<LoanStatus, string> = {
    pending: "border-amber-200 bg-amber-50 text-amber-800",
    approved: "border-emerald-200 bg-emerald-50 text-emerald-800",
    declined: "border-rose-200 bg-rose-50 text-rose-800",
    returned: "border-stone-200 bg-stone-100 text-stone-700",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      {LOAN_STATUS_LABELS[status]}
    </span>
  );
}

export function AutomationActivityLine({
  activity,
  lastReminderAt,
}: {
  activity: {
    summary: string;
    status: string;
    createdAt: number;
    eventType: string;
  } | null;
  lastReminderAt: number | null;
}) {
  if (lastReminderAt) {
    return (
      <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-stone-500">
        <Bell className="h-3.5 w-3.5 text-emerald-700" />
        Reminder sent {formatRelativeTime(lastReminderAt)}
      </p>
    );
  }
  if (!activity) {
    return null;
  }

  const Icon =
    activity.status === "delivered"
      ? CheckCircle2
      : activity.status === "failed"
        ? XCircle
        : Clock;
  const color =
    activity.status === "delivered"
      ? "text-emerald-700"
      : activity.status === "failed"
        ? "text-rose-700"
        : "text-amber-700";

  return (
    <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-stone-500">
      <Icon className={`h-3.5 w-3.5 ${color}`} />
      <span>
        {activity.summary} · {formatRelativeTime(activity.createdAt)}
      </span>
    </p>
  );
}
