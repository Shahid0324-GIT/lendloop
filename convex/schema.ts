import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const toolCategoryValidator = v.union(
  v.literal("power-tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("hand-tools"),
  v.literal("cleaning"),
  v.literal("other"),
);

export const toolConditionValidator = v.union(
  v.literal("new"),
  v.literal("like-new"),
  v.literal("good"),
  v.literal("fair"),
);

export const loanStatusValidator = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned"),
);

export const userRoleValidator = v.union(v.literal("user"), v.literal("admin"));

export const automationEventTypeValidator = v.union(
  v.literal("request_created"),
  v.literal("status_changed"),
  v.literal("overdue_reminder"),
  v.literal("workflow_error"),
);

export const automationStatusValidator = v.union(
  v.literal("pending"),
  v.literal("delivered"),
  v.literal("failed"),
  v.literal("skipped"),
);

/**
 * LendLoop Convex Schema (roughly analogous to schema.prisma).
 *
 * Data-minimization notes:
 * - Public queries project ONLY `{ _id, name, category }` from `tools`.
 * - `users.email` is only read server-side for owner/borrower notification payloads
 *   sent to n8n — never returned to unrelated users or public views.
 * - `automationEvents` tracks idempotency keys and delivery health so retries
 *   never duplicate reminders and failed runs are never silent.
 */
export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    displayName: v.string(),
    email: v.string(),
    role: userRoleValidator,
    isTrustedLender: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_clerk_id", ["clerkId"])
    .index("by_role", ["role"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: toolCategoryValidator,
    condition: toolConditionValidator,
    description: v.string(),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_active", ["isActive"])
    .index("by_active_category", ["isActive", "category"]),

  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.string(), // YYYY-MM-DD
    endDate: v.string(), // YYYY-MM-DD
    status: loanStatusValidator,
    statusUpdatedAt: v.number(),
    returnedAt: v.optional(v.number()),
    lastReminderAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_tool", ["toolId"])
    .index("by_tool_status", ["toolId", "status"])
    .index("by_owner", ["ownerId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_status_end_date", ["status", "endDate"]),

  automationEvents: defineTable({
    loanId: v.optional(v.id("loans")),
    eventType: automationEventTypeValidator,
    idempotencyKey: v.string(),
    status: automationStatusValidator,
    channel: v.optional(v.string()),
    summary: v.string(),
    attemptCount: v.number(),
    lastError: v.optional(v.string()),
    workflowName: v.optional(v.string()),
    executionId: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_idempotency_key", ["idempotencyKey"])
    .index("by_loan", ["loanId"])
    .index("by_status", ["status"])
    .index("by_created_at", ["createdAt"]),
});
