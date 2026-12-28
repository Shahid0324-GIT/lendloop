"use client";

import { useMutation, useQuery } from "convex/react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import type { ToolCategory, ToolCondition } from "@convex/lib/constants";
import AuthGate from "@/components/AuthGate";
import { CategoryBadge, ConditionBadge } from "@/components/Badges";
import ToolFormModal from "@/components/ToolFormModal";
import { getFriendlyError } from "@/lib/format";

interface EditingTool {
  _id: Id<"tools">;
  name: string;
  category: ToolCategory;
  condition: ToolCondition;
  description: string;
}

function MyListingsContent() {
  const listings = useQuery(api.tools.listMine, {});
  const removeTool = useMutation(api.tools.remove);

  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<EditingTool | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<Id<"tools"> | null>(null);

  const handleDelete = async (toolId: Id<"tools">, name: string) => {
    setError(null);
    if (!window.confirm(`Remove "${name}" from LendLoop?`)) {
      return;
    }
    setRemovingId(toolId);
    try {
      await removeTool({ toolId });
    } catch (err) {
      setError(getFriendlyError(err));
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
            My listings
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Only you can edit or delete your listings (admins may also remove listings).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1f4d3a] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#173b2c]"
        >
          <Plus className="h-4 w-4" />
          List a tool
        </button>
      </div>

      {error && (
        <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {listings === undefined ? (
        <div className="mt-6 space-y-3">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-24 animate-pulse rounded-xl border border-stone-200 bg-white"
            />
          ))}
        </div>
      ) : listings.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
          <p className="text-sm font-medium text-stone-700">
            You haven&apos;t listed any tools yet.
          </p>
          <p className="mt-1 text-xs text-stone-500">
            Share something gathering dust in your garage or kitchen.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {listings.map((tool) => (
            <div
              key={tool._id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5 sm:flex-row sm:items-start"
            >
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-stone-900">
                  {tool.name}
                </h2>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <CategoryBadge category={tool.category} />
                  <ConditionBadge condition={tool.condition} />
                </div>
                <p className="mt-2.5 text-sm text-stone-600">
                  {tool.description}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(tool)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  disabled={removingId === tool._id}
                  onClick={() => handleDelete(tool._id, tool.name)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && <ToolFormModal onClose={() => setShowCreate(false)} />}
      {editing && (
        <ToolFormModal initial={editing} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

export default function MyListingsPage() {
  return (
    <AuthGate>
      <MyListingsContent />
    </AuthGate>
  );
}
