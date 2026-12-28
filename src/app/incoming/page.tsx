"use client";

import { useMutation, useQuery } from "convex/react";
import { Check, RotateCcw, X } from "lucide-react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import AuthGate from "@/components/AuthGate";
import {
  AutomationActivityLine,
  CategoryBadge,
  LoanStatusBadge,
} from "@/components/Badges";
import { formatDate, getFriendlyError } from "@/lib/format";

function IncomingContent() {
  const incoming = useQuery(api.loans.listIncomingRequests, {});
  const approve = useMutation(api.loans.approve);
  const decline = useMutation(api.loans.decline);
  const markReturned = useMutation(api.loans.markReturned);

  const [busyId, setBusyId] = useState<Id<"loans"> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runAction = async (
    loanId: Id<"loans">,
    action: "approve" | "decline" | "return",
  ) => {
    setError(null);
    setBusyId(loanId);
    try {
      if (action === "approve") await approve({ loanId });
      else if (action === "decline") await decline({ loanId });
      else await markReturned({ loanId });
    } catch (err) {
      setError(getFriendlyError(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
        Incoming requests
      </h1>
      <p className="mt-1 text-sm text-stone-600">
        Approve or decline requests for your tools, and confirm returns when tools come back.
      </p>

      {error && (
        <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {incoming === undefined ? (
        <div className="mt-6 space-y-3">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-24 animate-pulse rounded-xl border border-stone-200 bg-white"
            />
          ))}
        </div>
      ) : incoming.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
          <p className="text-sm font-medium text-stone-700">
            No incoming borrow requests yet.
          </p>
          <p className="mt-1 text-xs text-stone-500">
            When a neighbor requests one of your tools, it will appear here.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {incoming.map((loan) => {
            const isBusy = busyId === loan._id;
            return (
              <div
                key={loan._id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5 sm:flex-row sm:items-start"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-stone-900">
                      {loan.toolName}
                    </h2>
                    <CategoryBadge category={loan.toolCategory} />
                    <LoanStatusBadge
                      status={loan.status}
                      isOverdue={loan.isOverdue}
                    />
                  </div>
                  <p className="mt-2 text-sm text-stone-600">
                    Requested by{" "}
                    <span className="font-medium text-stone-900">
                      {loan.borrowerDisplayName}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    {formatDate(loan.startDate)} → {formatDate(loan.endDate)}
                  </p>
                  <AutomationActivityLine
                    activity={loan.recentAutomation}
                    lastReminderAt={loan.lastReminderAt}
                  />
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {loan.status === "pending" && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => runAction(loan._id, "approve")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#1f4d3a] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#173b2c] disabled:opacity-60"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => runAction(loan._id, "decline")}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                      >
                        <X className="h-3.5 w-3.5" />
                        Decline
                      </button>
                    </>
                  )}
                  {loan.status === "approved" && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => runAction(loan._id, "return")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-60"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Mark returned
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function IncomingRequestsPage() {
  return (
    <AuthGate>
      <IncomingContent />
    </AuthGate>
  );
}
