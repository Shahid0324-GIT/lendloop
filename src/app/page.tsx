"use client";

import { Show, SignInButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { ArrowRight, Lock, ShieldCheck, Wrench } from "lucide-react";
import Link from "next/link";
import { api } from "@convex/_generated/api";
import { CategoryBadge } from "@/components/Badges";

/**
 * Public landing page.
 * Data minimization: `api.tools.listPublicAvailable` returns ONLY
 * `{ _id, name, category }` — zero owner details or internal metadata.
 */
export default function PublicHomePage() {
  const availableTools = useQuery(api.tools.listPublicAvailable, {});

  return (
    <div className="mx-auto max-w-5xl px-5 py-14 sm:px-6 sm:py-20">
      <section className="max-w-2xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-900">
          <Wrench className="h-3.5 w-3.5" />
          Neighborhood tool-lending board
        </div>

        <h1 className="mt-5 text-4xl font-semibold tracking-tight text-stone-900 sm:text-5xl">
          LendLoop
        </h1>
        <p className="mt-3 text-xl text-stone-600">
          Borrow what you need. Lend what you don&apos;t.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Show when="signed-out">
            <SignInButton mode="modal" forceRedirectUrl="/tools">
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-xl bg-[#1f4d3a] px-5 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#173b2c]"
              >
                Sign in to lend or borrow
                <ArrowRight className="h-4 w-4" />
              </button>
            </SignInButton>
          </Show>

          <Show when="signed-in">
            <Link
              href="/tools"
              className="inline-flex items-center gap-2 rounded-xl bg-[#1f4d3a] px-5 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#173b2c]"
            >
              Browse neighborhood catalog
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Show>
        </div>

        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-xs text-stone-500">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5" />
            Owner details stay private until signed in
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            Automated, signed return reminders
          </span>
        </div>
      </section>

      <section className="mt-14">
        <div className="flex items-end justify-between border-b border-stone-200 pb-3">
          <div>
            <h2 className="text-lg font-semibold text-stone-900">
              Currently available tools
            </h2>
            <p className="mt-0.5 text-sm text-stone-500">
              Read-only preview showing tool name and category only.
            </p>
          </div>
          {availableTools && (
            <span className="text-xs font-medium text-stone-500">
              {availableTools.length}{" "}
              {availableTools.length === 1 ? "tool" : "tools"}
            </span>
          )}
        </div>

        {availableTools === undefined ? (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-20 animate-pulse rounded-xl border border-stone-200 bg-white"
              />
            ))}
          </div>
        ) : availableTools.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center">
            <p className="text-sm font-medium text-stone-700">
              No tools are listed yet.
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Sign in to list the first tool for your neighbors.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {availableTools.map((tool) => (
              <div
                key={tool._id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4"
              >
                <p className="font-medium text-stone-900">{tool.name}</p>
                <div>
                  <CategoryBadge category={tool.category} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
