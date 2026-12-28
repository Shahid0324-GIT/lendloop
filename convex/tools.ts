import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  toolCategoryValidator,
  toolConditionValidator,
} from "./schema";
import {
  assertToolOwner,
  assertToolOwnerOrAdmin,
  requireAdmin,
  requireUser,
} from "./lib/auth";
import { LIMITS } from "./lib/constants";
import { getTodayIsoDate } from "./lib/stateMachine";

function sanitizeToolInput(name: string, description: string) {
  const cleanName = name.trim();
  const cleanDescription = description.trim();

  if (
    cleanName.length < LIMITS.toolNameMin ||
    cleanName.length > LIMITS.toolNameMax
  ) {
    throw new ConvexError(
      `INVALID_INPUT: Tool name must be ${LIMITS.toolNameMin}-${LIMITS.toolNameMax} characters.`,
    );
  }
  if (
    cleanDescription.length < LIMITS.toolDescriptionMin ||
    cleanDescription.length > LIMITS.toolDescriptionMax
  ) {
    throw new ConvexError(
      `INVALID_INPUT: Description must be ${LIMITS.toolDescriptionMin}-${LIMITS.toolDescriptionMax} characters.`,
    );
  }
  return { cleanName, cleanDescription };
}

/**
 * PUBLIC (unauthenticated) read-only listing of available tools.
 * Data minimization: strictly projects ONLY `{ _id, name, category }`.
 * No owner details, descriptions, conditions, or loan metadata leave the server.
 */
export const listPublicAvailable = query({
  args: {},
  handler: async (ctx) => {
    const today = getTodayIsoDate();
    const activeTools = await ctx.db
      .query("tools")
      .withIndex("by_active", (q) => q.eq("isActive", true))
      .collect();

    const approvedLoans = await ctx.db
      .query("loans")
      .withIndex("by_status_end_date", (q) =>
        q.eq("status", "approved").gte("endDate", today),
      )
      .collect();

    const loanedTodayToolIds = new Set(
      approvedLoans
        .filter((l) => l.startDate <= today && today <= l.endDate)
        .map((l) => l.toolId),
    );

    return activeTools
      .filter((t) => !loanedTodayToolIds.has(t._id))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((t) => ({
        _id: t._id,
        name: t.name,
        category: t.category,
      }));
  },
});

/**
 * Authenticated catalog of active tools, filterable by category.
 * Includes server-derived availability status and lender's Trusted Lender badge.
 */
export const listCatalog = query({
  args: {
    category: v.optional(toolCategoryValidator),
  },
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx);
    const today = getTodayIsoDate();

    const tools = args.category
      ? await ctx.db
          .query("tools")
          .withIndex("by_active_category", (q) =>
            q.eq("isActive", true).eq("category", args.category!),
          )
          .collect()
      : await ctx.db
          .query("tools")
          .withIndex("by_active", (q) => q.eq("isActive", true))
          .collect();

    const approvedLoans = await ctx.db
      .query("loans")
      .withIndex("by_status_end_date", (q) =>
        q.eq("status", "approved").gte("endDate", today),
      )
      .collect();

    const activeLoanByTool = new Map<string, { startDate: string; endDate: string }>();
    for (const loan of approvedLoans) {
      if (loan.startDate <= today && today <= loan.endDate) {
        activeLoanByTool.set(loan.toolId, {
          startDate: loan.startDate,
          endDate: loan.endDate,
        });
      }
    }

    const ownerIds = [...new Set(tools.map((t) => t.ownerId))];
    const owners = await Promise.all(ownerIds.map((id) => ctx.db.get(id)));
    const ownerMap = new Map(
      owners
        .filter((o): o is NonNullable<typeof o> => o !== null)
        .map((o) => [o._id, o]),
    );

    return tools
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((tool) => {
        const owner = ownerMap.get(tool.ownerId);
        const currentLoan = activeLoanByTool.get(tool._id);
        return {
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          isAvailableNow: !currentLoan,
          currentLoanEnds: currentLoan?.endDate ?? null,
          isMine: tool.ownerId === viewer._id,
          ownerDisplayName: owner?.displayName ?? "Neighbor",
          ownerIsTrustedLender: owner?.isTrustedLender ?? false,
          createdAt: tool.createdAt,
        };
      });
  },
});

/** Current user's own tool listings. */
export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .collect();

    return tools
      .filter((t) => t.isActive)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((t) => ({
        _id: t._id,
        name: t.name,
        category: t.category,
        condition: t.condition,
        description: t.description,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
      }));
  },
});

/** Admin-only view of all active listings (for moderation/removal). */
export const listAllForAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_active", (q) => q.eq("isActive", true))
      .collect();

    const ownerIds = [...new Set(tools.map((t) => t.ownerId))];
    const owners = await Promise.all(ownerIds.map((id) => ctx.db.get(id)));
    const ownerMap = new Map(
      owners
        .filter((o): o is NonNullable<typeof o> => o !== null)
        .map((o) => [o._id, o]),
    );

    return tools
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((t) => {
        const owner = ownerMap.get(t.ownerId);
        return {
          _id: t._id,
          name: t.name,
          category: t.category,
          condition: t.condition,
          ownerDisplayName: owner?.displayName ?? "Neighbor",
          ownerIsTrustedLender: owner?.isTrustedLender ?? false,
          createdAt: t.createdAt,
        };
      });
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    category: toolCategoryValidator,
    condition: toolConditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const { cleanName, cleanDescription } = sanitizeToolInput(
      args.name,
      args.description,
    );
    const now = Date.now();
    const toolId = await ctx.db.insert("tools", {
      ownerId: user._id,
      name: cleanName,
      category: args.category,
      condition: args.condition,
      description: cleanDescription,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    return { _id: toolId };
  },
});

/** Only the tool's owner may edit a listing (matches RBAC spec). */
export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: toolCategoryValidator,
    condition: toolConditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || !tool.isActive) {
      throw new ConvexError("NOT_FOUND: Tool listing not found.");
    }
    assertToolOwner(user, tool);

    const { cleanName, cleanDescription } = sanitizeToolInput(
      args.name,
      args.description,
    );

    await ctx.db.patch(args.toolId, {
      name: cleanName,
      category: args.category,
      condition: args.condition,
      description: cleanDescription,
      updatedAt: Date.now(),
    });
    return { _id: args.toolId };
  },
});

/**
 * Soft-deletes a listing so existing loan history stays intact.
 * Allowed for the listing owner OR an admin.
 */
export const remove = mutation({
  args: {
    toolId: v.id("tools"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || !tool.isActive) {
      throw new ConvexError("NOT_FOUND: Tool listing not found.");
    }
    assertToolOwnerOrAdmin(user, tool);

    // Prevent removing a tool while an approved loan is still out
    const activeLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) =>
        q.eq("toolId", args.toolId).eq("status", "approved"),
      )
      .collect();
    if (activeLoans.length > 0 && user.role !== "admin") {
      throw new ConvexError(
        "CONFLICT: Mark active approved loans as returned before deleting this tool.",
      );
    }

    await ctx.db.patch(args.toolId, {
      isActive: false,
      updatedAt: Date.now(),
    });
    return { _id: args.toolId, removed: true };
  },
});
