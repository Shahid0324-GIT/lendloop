"use client";

import { useQuery } from "convex/react";
import { Calendar, CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import {
  CATEGORY_LABELS,
  TOOL_CATEGORIES,
  type ToolCategory,
} from "@convex/lib/constants";
import AuthGate from "@/components/AuthGate";
import {
  CategoryBadge,
  ConditionBadge,
  TrustedLenderBadge,
} from "@/components/Badges";
import BorrowRequestModal from "@/components/BorrowRequestModal";
import { formatDate } from "@/lib/format";

function CatalogContent() {
  const [selectedCategory, setSelectedCategory] = useState<ToolCategory | "all">(
    "all",
  );
  const [requestTarget, setRequestTarget] = useState<{
    _id: Id<"tools">;
    name: string;
    ownerDisplayName: string;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const tools = useQuery(
    api.tools.listCatalog,
    selectedCategory === "all" ? {} : { category: selectedCategory },
  );

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
            Neighborhood catalog
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Browse tools shared by your neighbors and request a date range.
          </p>
        </div>
      </div>

      {toast && (
        <div className="mt-5 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            {toast}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSelectedCategory("all")}
          className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
            selectedCategory === "all"
              ? "bg-[#1f4d3a] text-white"
              : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
          }`}
        >
          All categories
        </button>
        {TOOL_CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setSelectedCategory(category)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              selectedCategory === category
                ? "bg-[#1f4d3a] text-white"
                : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
            }`}
          >
            {CATEGORY_LABELS[category]}
          </button>
        ))}
      </div>

      {tools === undefined ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-48 animate-pulse rounded-2xl border border-stone-200 bg-white"
            />
          ))}
        </div>
      ) : tools.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
          <p className="text-sm font-medium text-stone-700">
            No tools found in this category.
          </p>
          <p className="mt-1 text-xs text-stone-500">
            Try another filter or list one of your own tools.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map((tool) => (
            <article
              key={tool._id}
              className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 transition-shadow hover:shadow-sm"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-semibold text-stone-900">
                    {tool.name}
                  </h2>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      tool.isAvailableNow
                        ? "bg-emerald-50 text-emerald-800"
                        : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {tool.isAvailableNow ? "Available" : "On loan"}
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <CategoryBadge category={tool.category} />
                  <ConditionBadge condition={tool.condition} />
                </div>

                <p className="mt-3 text-sm leading-relaxed text-stone-600">
                  {tool.description}
                </p>
              </div>

              <div className="mt-5 border-t border-stone-100 pt-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
                  <span className="font-medium text-stone-700">
                    {tool.isMine ? "Your listing" : `Lent by ${tool.ownerDisplayName}`}
                  </span>
                  {tool.ownerIsTrustedLender && <TrustedLenderBadge />}
                </div>

                {!tool.isAvailableNow && tool.currentLoanEnds && (
                  <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-amber-700">
                    <Calendar className="h-3.5 w-3.5" />
                    Current loan ends {formatDate(tool.currentLoanEnds)}
                  </p>
                )}

                <div className="mt-3">
                  {tool.isMine ? (
                    <span className="block rounded-lg bg-stone-50 px-3 py-2 text-center text-xs font-medium text-stone-500">
                      Manage in My listings
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setRequestTarget({
                          _id: tool._id,
                          name: tool.name,
                          ownerDisplayName: tool.ownerDisplayName,
                        })
                      }
                      className="w-full rounded-lg bg-[#1f4d3a] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#173b2c]"
                    >
                      Request to borrow
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {requestTarget && (
        <BorrowRequestModal
          tool={requestTarget}
          onClose={() => setRequestTarget(null)}
          onSuccess={() => {
            const name = requestTarget.name;
            setRequestTarget(null);
            setToast(
              `Request sent for "${name}". Check My requests for status updates.`,
            );
          }}
        />
      )}
    </div>
  );
}

export default function ToolsCatalogPage() {
  return (
    <AuthGate>
      <CatalogContent />
    </AuthGate>
  );
}
