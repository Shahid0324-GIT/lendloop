"use client";

import { useConvexAuth, useQuery } from "convex/react";
import { Bell, CheckCircle2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@convex/_generated/api";

interface ToastItem {
  id: string;
  title: string;
  description: string;
  href: string;
  kind: "request" | "status" | "reminder";
}

const TOAST_LIFETIME_MS = 6500;

/**
 * Lightweight realtime toast notifications backed by Convex subscriptions.
 * Seeds already-existing events on initial load so page refreshes never spam.
 */
export default function NotificationToasts() {
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.getMe, isAuthenticated ? {} : "skip");
  const notifications = useQuery(
    api.automations.listMyRecentNotifications,
    isAuthenticated && me ? {} : "skip",
  );

  const seenRef = useRef<Set<string> | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    if (!isAuthenticated || !me) {
      seenRef.current = null;
      setToasts([]);
    }
  }, [isAuthenticated, me]);

  useEffect(() => {
    if (!notifications) return;

    // First snapshot: record existing IDs without showing historical toasts
    if (seenRef.current === null) {
      seenRef.current = new Set(notifications.map((n) => n._id));
      return;
    }

    const fresh: ToastItem[] = [];
    for (const n of notifications) {
      if (seenRef.current.has(n._id)) continue;
      seenRef.current.add(n._id);

      const kind =
        n.eventType === "request_created"
          ? "request"
          : n.eventType === "overdue_reminder"
            ? "reminder"
            : "status";

      fresh.push({
        id: n._id,
        title:
          kind === "request"
            ? `New borrow request · ${n.toolName}`
            : kind === "reminder"
              ? `Return reminder · ${n.toolName}`
              : `Request update · ${n.toolName}`,
        description: n.summary,
        href: n.recipientRole === "lender" ? "/incoming" : "/requests",
        kind,
      });
    }

    if (fresh.length === 0) return;

    setToasts((prev) => [...fresh, ...prev].slice(0, 4));
    for (const item of fresh) {
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, TOAST_LIFETIME_MS);
    }
  }, [notifications]);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2.5 px-2 sm:px-0"
      aria-live="polite"
      aria-label="Notifications"
    >
      {toasts.map((toast) => {
        const Icon = toast.kind === "status" ? CheckCircle2 : Bell;
        return (
          <div
            key={toast.id}
            className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-white p-3.5 shadow-lg transition-all"
          >
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <Icon className="h-4 w-4" />
            </span>

            <Link
              href={toast.href}
              onClick={() =>
                setToasts((prev) => prev.filter((t) => t.id !== toast.id))
              }
              className="min-w-0 flex-1"
            >
              <p className="text-sm font-medium text-stone-900">
                {toast.title}
              </p>
              <p className="mt-0.5 text-xs text-stone-600">
                {toast.description}
              </p>
            </Link>

            <button
              type="button"
              onClick={() =>
                setToasts((prev) => prev.filter((t) => t.id !== toast.id))
              }
              className="rounded-md p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
