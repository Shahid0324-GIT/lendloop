import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  internalAction,
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server";
import { requireAdmin, requireUser } from "./lib/auth";
import { LIMITS } from "./lib/constants";
import { buildSignedHeaders } from "./lib/hmac";
import { getTodayIsoDate } from "./lib/stateMachine";

const RETRY_DELAYS_MS = [5_000, 30_000, 120_000] as const;

const webhookPayloadValidator = v.object({
  eventType: v.union(v.literal("request_created"), v.literal("status_changed")),
  idempotencyKey: v.string(),
  loanId: v.string(),
  toolName: v.string(),
  status: v.string(),
  startDate: v.string(),
  endDate: v.string(),
  recipientName: v.string(),
  recipientEmail: v.string(),
  actorName: v.string(),
});

/**
 * Outbound HMAC-signed webhook dispatcher (Convex -> n8n).
 * Retries transient errors with bounded exponential backoff and always persists
 * final failure state so nothing fails silently.
 */
export const dispatchWebhook = internalAction({
  args: {
    idempotencyKey: v.string(),
    attempt: v.number(),
    payload: webhookPayloadValidator,
  },
  handler: async (ctx, args) => {
    const webhookUrl = process.env.N8N_REQUEST_WEBHOOK_URL;
    const secret = process.env.N8N_OUTBOUND_SECRET;

    if (!webhookUrl || !secret) {
      await ctx.runMutation(internal.automations.recordDispatchResult, {
        idempotencyKey: args.idempotencyKey,
        status: "skipped",
        attemptCount: args.attempt,
        summary: "Notification skipped (n8n env vars not configured)",
        lastError:
          "Set N8N_REQUEST_WEBHOOK_URL and N8N_OUTBOUND_SECRET in Convex env.",
      });
      return;
    }

    const rawBody = JSON.stringify(args.payload);
    let errorMessage: string | null = null;

    try {
      const headers = await buildSignedHeaders(secret, rawBody);
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers,
        body: rawBody,
      });

      if (response.ok) {
        const label =
          args.payload.eventType === "request_created"
            ? "Request notification sent"
            : `Status notification sent (${args.payload.status})`;
        await ctx.runMutation(internal.automations.recordDispatchResult, {
          idempotencyKey: args.idempotencyKey,
          status: "delivered",
          attemptCount: args.attempt,
          channel: "n8n-webhook",
          summary: label,
        });
        return;
      }

      errorMessage = `n8n returned HTTP ${response.status}`;
    } catch (err) {
      errorMessage =
        err instanceof Error ? err.message : "Network error calling n8n.";
    }

    // Retry with backoff if attempts remain
    if (args.attempt < LIMITS.maxWebhookAttempts) {
      const delayMs =
        RETRY_DELAYS_MS[Math.min(args.attempt - 1, RETRY_DELAYS_MS.length - 1)];
      await ctx.runMutation(internal.automations.recordDispatchResult, {
        idempotencyKey: args.idempotencyKey,
        status: "pending",
        attemptCount: args.attempt,
        summary: `Retrying notification (attempt ${args.attempt + 1}/${LIMITS.maxWebhookAttempts})`,
        lastError: errorMessage,
      });
      await ctx.scheduler.runAfter(delayMs, internal.automations.dispatchWebhook, {
        idempotencyKey: args.idempotencyKey,
        attempt: args.attempt + 1,
        payload: args.payload,
      });
      return;
    }

    await ctx.runMutation(internal.automations.recordDispatchResult, {
      idempotencyKey: args.idempotencyKey,
      status: "failed",
      attemptCount: args.attempt,
      summary: "Notification delivery failed",
      lastError: errorMessage,
    });
  },
});

export const recordDispatchResult = internalMutation({
  args: {
    idempotencyKey: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("delivered"),
      v.literal("failed"),
      v.literal("skipped"),
    ),
    attemptCount: v.number(),
    summary: v.string(),
    channel: v.optional(v.string()),
    lastError: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey),
      )
      .unique();
    if (!existing) {
      return;
    }
    await ctx.db.patch(existing._id, {
      status: args.status,
      attemptCount: args.attemptCount,
      summary: args.summary,
      channel: args.channel,
      lastError: args.lastError,
      updatedAt: Date.now(),
    });
  },
});

/**
 * Returns minimal overdue loan payloads for the daily n8n reminder workflow.
 * Skips loans that already have a delivered reminder recorded for today.
 */
export const getOverdueLoansForN8n = internalQuery({
  args: {
    todayIso: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const today = args.todayIso ?? getTodayIsoDate();
    const overdueLoans = await ctx.db
      .query("loans")
      .withIndex("by_status_end_date", (q) =>
        q.eq("status", "approved").lt("endDate", today),
      )
      .collect();

    const results = [];
    for (const loan of overdueLoans) {
      const idempotencyKey = `overdue_reminder:${loan._id}:${today}`;
      const existing = await ctx.db
        .query("automationEvents")
        .withIndex("by_idempotency_key", (q) =>
          q.eq("idempotencyKey", idempotencyKey),
        )
        .unique();

      if (existing && existing.status === "delivered") {
        continue;
      }

      const [tool, borrower] = await Promise.all([
        ctx.db.get(loan.toolId),
        ctx.db.get(loan.borrowerId),
      ]);
      if (!tool || !borrower) {
        continue;
      }

      // Data minimization: ONLY fields needed to compose and track the reminder.
      results.push({
        loanId: loan._id,
        toolName: tool.name,
        dueDate: loan.endDate,
        borrowerName: borrower.displayName,
        borrowerEmail: borrower.email,
        idempotencyKey,
      });
    }

    return { date: today, count: results.length, loans: results };
  },
});

/**
 * Idempotent write-back from n8n after sending (or failing to send) a reminder.
 * Retrying the same `idempotencyKey` never creates duplicate records.
 */
export const recordReminderStatus = internalMutation({
  args: {
    loanId: v.id("loans"),
    idempotencyKey: v.string(),
    status: v.union(v.literal("delivered"), v.literal("failed")),
    channel: v.string(),
    error: v.optional(v.string()),
    sentAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey),
      )
      .unique();

    if (existing && existing.status === "delivered") {
      return { ok: true, deduplicated: true, eventId: existing._id };
    }

    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      return { ok: false, deduplicated: false, reason: "LOAN_NOT_FOUND" };
    }

    const now = args.sentAt ?? Date.now();
    const summary =
      args.status === "delivered"
        ? `Reminder sent via ${args.channel}`
        : `Reminder failed via ${args.channel}`;

    if (existing) {
      await ctx.db.patch(existing._id, {
        status: args.status,
        channel: args.channel,
        summary,
        attemptCount: existing.attemptCount + 1,
        lastError: args.error,
        updatedAt: now,
      });
      if (args.status === "delivered") {
        await ctx.db.patch(loan._id, { lastReminderAt: now });
      }
      return { ok: true, deduplicated: false, eventId: existing._id };
    }

    const eventId = await ctx.db.insert("automationEvents", {
      loanId: args.loanId,
      eventType: "overdue_reminder",
      idempotencyKey: args.idempotencyKey,
      status: args.status,
      channel: args.channel,
      summary,
      attemptCount: 1,
      lastError: args.error,
      createdAt: now,
      updatedAt: now,
    });

    if (args.status === "delivered") {
      await ctx.db.patch(loan._id, { lastReminderAt: now });
    }

    return { ok: true, deduplicated: false, eventId };
  },
});

/** Records workflow execution failures reported by n8n's Error Workflow. */
export const recordWorkflowError = internalMutation({
  args: {
    workflowName: v.string(),
    executionId: v.string(),
    errorMessage: v.string(),
    nodeName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const idempotencyKey = `workflow_error:${args.workflowName}:${args.executionId}`;
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", idempotencyKey),
      )
      .unique();
    if (existing) {
      return { ok: true, deduplicated: true, eventId: existing._id };
    }

    const now = Date.now();
    const safeError = args.errorMessage.slice(0, 400);
    const summary = args.nodeName
      ? `Workflow "${args.workflowName}" failed at "${args.nodeName}"`
      : `Workflow "${args.workflowName}" failed`;

    const eventId = await ctx.db.insert("automationEvents", {
      eventType: "workflow_error",
      idempotencyKey,
      status: "failed",
      workflowName: args.workflowName,
      executionId: args.executionId,
      summary,
      attemptCount: 1,
      lastError: safeError,
      createdAt: now,
      updatedAt: now,
    });

    return { ok: true, deduplicated: false, eventId };
  },
});

/** Admin-only feed of recent automation activity and failures. */
export const listRecentForAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const events = await ctx.db
      .query("automationEvents")
      .withIndex("by_created_at")
      .order("desc")
      .take(40);
    return events;
  },
});

/**
 * User-scoped realtime notification feed for in-app toast alerts.
 * Strictly filters to events involving the signed-in user's own loans:
 * - Lenders receive `request_created` events on their tools.
 * - Borrowers receive `status_changed` and `overdue_reminder` events.
 */
export const listMyRecentNotifications = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const [ownedLoans, borrowedLoans] = await Promise.all([
      ctx.db
        .query("loans")
        .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
        .collect(),
      ctx.db
        .query("loans")
        .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
        .collect(),
    ]);

    const roleByLoan = new Map<string, { role: "lender" | "borrower"; toolId: string }>();
    for (const loan of ownedLoans) {
      roleByLoan.set(loan._id, { role: "lender", toolId: loan.toolId });
    }
    for (const loan of borrowedLoans) {
      roleByLoan.set(loan._id, { role: "borrower", toolId: loan.toolId });
    }

    const recent: Array<{
      _id: string;
      loanId: string;
      eventType: "request_created" | "status_changed" | "overdue_reminder";
      summary: string;
      toolName: string;
      createdAt: number;
      recipientRole: "lender" | "borrower";
    }> = [];

    const allLoans = [...ownedLoans, ...borrowedLoans]
      .sort((a, b) => b.statusUpdatedAt - a.statusUpdatedAt)
      .slice(0, 20);

    await Promise.all(
      allLoans.map(async (loan) => {
        const meta = roleByLoan.get(loan._id);
        if (!meta) return;
        const tool = await ctx.db.get(loan.toolId);
        const toolName = tool?.name ?? "Tool";
        const events = await ctx.db
          .query("automationEvents")
          .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
          .order("desc")
          .take(5);

        for (const ev of events) {
          if (ev.status !== "delivered" && ev.status !== "skipped") continue;
          if (ev.eventType === "workflow_error") continue;
          const isForLender =
            meta.role === "lender" && ev.eventType === "request_created";
          const isForBorrower =
            meta.role === "borrower" &&
            (ev.eventType === "status_changed" ||
              ev.eventType === "overdue_reminder");
          if (!isForLender && !isForBorrower) continue;

          recent.push({
            _id: ev._id,
            loanId: loan._id,
            eventType: ev.eventType,
            summary: ev.summary,
            toolName,
            createdAt: ev.updatedAt,
            recipientRole: meta.role,
          });
        }
      }),
    );

    return recent
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 10);
  },
});
