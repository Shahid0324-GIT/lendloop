"use client";

import { useMutation, useQuery } from "convex/react";
import { ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import AuthGate from "@/components/AuthGate";
import {
  AutomationActivityLine,
  CategoryBadge,
  LoanStatusBadge,
  TrustedLenderBadge,
} from "@/components/Badges";
import { formatDate, formatRelativeTime, getFriendlyError } from "@/lib/format";

type AdminTab = "loans" | "listings" | "users" | "automation";

function AdminContent() {
  const [tab, setTab] = useState<AdminTab>("loans");
  const [error, setError] = useState<string | null>(null);

  const loans = useQuery(api.loans.listAllForAdmin, {});
  const listings = useQuery(api.tools.listAllForAdmin, {});
  const users = useQuery(api.users.listUsersForAdmin, {});
  const events = useQuery(api.automations.listRecentForAdmin, {});

  const removeTool = useMutation(api.tools.remove);
  const setTrusted = useMutation(api.users.setTrustedLender);

  const handleRemoveListing = async (toolId: Id<"tools">, name: string) => {
    setError(null);
    if (!window.confirm(`Remove listing "${name}" as admin?`)) return;
    try {
      await removeTool({ toolId });
    } catch (err) {
      setError(getFriendlyError(err));
    }
  };

  const handleToggleTrusted = async (
    userId: Id<"users">,
    current: boolean,
  ) => {
    setError(null);
    try {
      await setTrusted({ userId, isTrustedLender: !current });
    } catch (err) {
      setError(getFriendlyError(err));
    }
  };

  const failedCount = events?.filter((e) => e.status === "failed").length ?? 0;

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
          Admin console
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Moderate listings, manage Trusted Lenders, review all loans, and monitor n8n runs.
        </p>
      </div>

      {error && (
        <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2 border-b border-stone-200 pb-3">
        {(
          [
            ["loans", `All loans (${loans?.length ?? "—"})`],
            ["listings", `Listings (${listings?.length ?? "—"})`],
            ["users", `Neighbors (${users?.length ?? "—"})`],
            [
              "automation",
              failedCount > 0
                ? `Automation (${failedCount} failed)`
                : "Automation log",
            ],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
              tab === key
                ? "bg-[#1f4d3a] text-white"
                : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "loans" && (
        <div className="mt-6 space-y-3">
          {!loans ? (
            <p className="text-sm text-stone-500">Loading loans…</p>
          ) : loans.length === 0 ? (
            <p className="text-sm text-stone-500">No loans recorded yet.</p>
          ) : (
            loans.map((loan) => (
              <div
                key={loan._id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4"
              >
                <div>
                  <p className="font-medium text-stone-900">{loan.toolName}</p>
                  <p className="mt-1 text-xs text-stone-600">
                    {loan.borrowerDisplayName} borrowing from {loan.ownerDisplayName} ·{" "}
                    {formatDate(loan.startDate)} → {formatDate(loan.endDate)}
                  </p>
                  <AutomationActivityLine
                    activity={loan.recentAutomation}
                    lastReminderAt={loan.lastReminderAt}
                  />
                </div>
                <LoanStatusBadge status={loan.status} isOverdue={loan.isOverdue} />
              </div>
            ))
          )}
        </div>
      )}

      {tab === "listings" && (
        <div className="mt-6 space-y-3">
          {!listings ? (
            <p className="text-sm text-stone-500">Loading listings…</p>
          ) : listings.length === 0 ? (
            <p className="text-sm text-stone-500">No active listings.</p>
          ) : (
            listings.map((tool) => (
              <div
                key={tool._id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-stone-900">{tool.name}</span>
                    <CategoryBadge category={tool.category} />
                  </div>
                  <p className="mt-1 flex items-center gap-2 text-xs text-stone-500">
                    Owner: {tool.ownerDisplayName}
                    {tool.ownerIsTrustedLender && <TrustedLenderBadge />}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveListing(tool._id, tool.name)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "users" && (
        <div className="mt-6 space-y-3">
          {!users ? (
            <p className="text-sm text-stone-500">Loading neighbors…</p>
          ) : (
            users.map((u) => (
              <div
                key={u._id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-stone-900">
                      {u.displayName}
                    </span>
                    <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-600">
                      {u.role}
                    </span>
                    {u.isTrustedLender && <TrustedLenderBadge />}
                  </div>
                  <p className="mt-1 text-xs text-stone-500">{u.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleTrusted(u._id, u.isTrustedLender)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    u.isTrustedLender
                      ? "border border-stone-300 text-stone-700 hover:bg-stone-50"
                      : "bg-[#1f4d3a] text-white hover:bg-[#173b2c]"
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {u.isTrustedLender ? "Revoke Trusted" : "Mark Trusted Lender"}
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "automation" && (
        <div className="mt-6 space-y-3">
          {!events ? (
            <p className="text-sm text-stone-500">Loading automation log…</p>
          ) : events.length === 0 ? (
            <p className="text-sm text-stone-500">
              No automation events recorded yet.
            </p>
          ) : (
            events.map((ev) => (
              <div
                key={ev._id}
                className="rounded-xl border border-stone-200 bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        ev.status === "delivered"
                          ? "bg-emerald-50 text-emerald-800"
                          : ev.status === "failed"
                            ? "bg-rose-50 text-rose-800"
                            : ev.status === "skipped"
                              ? "bg-stone-100 text-stone-700"
                              : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {ev.status}
                    </span>
                    <span className="text-sm font-medium text-stone-900">
                      {ev.summary}
                    </span>
                  </div>
                  <span className="text-xs text-stone-500">
                    {formatRelativeTime(ev.createdAt)} · attempts: {ev.attemptCount}
                  </span>
                </div>
                <p className="mt-1.5 font-mono text-[11px] text-stone-500">
                  key: {ev.idempotencyKey}
                  {ev.channel ? ` · channel: ${ev.channel}` : ""}
                </p>
                {ev.lastError && (
                  <p className="mt-2 rounded-lg border border-rose-100 bg-rose-50 px-3 py-1.5 text-xs text-rose-800">
                    {ev.lastError}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default function AdminPage() {
  return (
    <AuthGate requireAdmin>
      <AdminContent />
    </AuthGate>
  );
}
