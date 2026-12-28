"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { api } from "@convex/_generated/api";
import AuthGate from "@/components/AuthGate";
import {
  AutomationActivityLine,
  CategoryBadge,
  LoanStatusBadge,
  TrustedLenderBadge,
} from "@/components/Badges";
import { formatDate } from "@/lib/format";

function MyRequestsContent() {
  const requests = useQuery(api.loans.listMyRequests, {});

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
        My requests
      </h1>
      <p className="mt-1 text-sm text-stone-600">
        Track your borrow requests, due dates, and recent automation reminders.
      </p>

      {requests === undefined ? (
        <div className="mt-6 space-y-3">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-24 animate-pulse rounded-xl border border-stone-200 bg-white"
            />
          ))}
        </div>
      ) : requests.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
          <p className="text-sm font-medium text-stone-700">
            No borrow requests yet.
          </p>
          <p className="mt-1 text-xs text-stone-500">
            Browse the{" "}
            <Link href="/tools" className="font-medium text-[#1f4d3a] underline">
              catalog
            </Link>{" "}
            to request your first tool.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {requests.map((loan) => (
            <div
              key={loan._id}
              className="rounded-2xl border border-stone-200 bg-white p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-stone-900">
                      {loan.toolName}
                    </h2>
                    <CategoryBadge category={loan.toolCategory} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-stone-600">
                    <span>Lent by {loan.ownerDisplayName}</span>
                    {loan.ownerIsTrustedLender && <TrustedLenderBadge />}
                  </div>
                  <p className="mt-1.5 text-xs text-stone-500">
                    {formatDate(loan.startDate)} → {formatDate(loan.endDate)}
                    {loan.returnedAt && ` · Returned ${new Date(loan.returnedAt).toLocaleDateString()}`}
                  </p>
                  <AutomationActivityLine
                    activity={loan.recentAutomation}
                    lastReminderAt={loan.lastReminderAt}
                  />
                </div>

                <LoanStatusBadge status={loan.status} isOverdue={loan.isOverdue} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function MyRequestsPage() {
  return (
    <AuthGate>
      <MyRequestsContent />
    </AuthGate>
  );
}
