"use client";

import { useMutation } from "convex/react";
import { X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { getFriendlyError, getTodayIsoLocal } from "@/lib/format";

interface BorrowRequestModalProps {
  tool: {
    _id: Id<"tools">;
    name: string;
    ownerDisplayName: string;
  };
  onClose: () => void;
  onSuccess: () => void;
}

export default function BorrowRequestModal({
  tool,
  onClose,
  onSuccess,
}: BorrowRequestModalProps) {
  const requestBorrow = useMutation(api.loans.requestBorrow);
  const today = getTodayIsoLocal();

  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await requestBorrow({
        toolId: tool._id,
        startDate,
        endDate,
      });
      onSuccess();
    } catch (err) {
      setError(getFriendlyError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Request to borrow ${tool.name}`}
    >
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-stone-900">
              Request to borrow
            </h2>
            <p className="mt-0.5 text-sm text-stone-600">
              {tool.name} · lent by {tool.ownerDisplayName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 hover:text-stone-900"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="start-date"
                className="block text-sm font-medium text-stone-700"
              >
                Start date
              </label>
              <input
                id="start-date"
                type="date"
                required
                min={today}
                value={startDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setStartDate(next);
                  if (endDate < next) setEndDate(next);
                }}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 outline-none focus:border-[#1f4d3a] focus:ring-2 focus:ring-[#1f4d3a]/20"
              />
            </div>

            <div>
              <label
                htmlFor="end-date"
                className="block text-sm font-medium text-stone-700"
              >
                Return by
              </label>
              <input
                id="end-date"
                type="date"
                required
                min={startDate || today}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 outline-none focus:border-[#1f4d3a] focus:ring-2 focus:ring-[#1f4d3a]/20"
              />
            </div>
          </div>

          <p className="text-xs leading-relaxed text-stone-500">
            The tool owner will be notified automatically via LendLoop’s signed
            n8n workflow. Pickup details are shared once approved.
          </p>

          {error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#1f4d3a] px-4 py-2 text-sm font-medium text-white hover:bg-[#173b2c] disabled:opacity-60"
            >
              {submitting ? "Sending request…" : "Send request"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
