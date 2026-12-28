import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { assertLoanOwner, requireAdmin, requireUser } from "./lib/auth";
import {
  canTransitionLoan,
  datesOverlap,
  getTodayIsoDate,
  isLoanOverdue,
  validateDateRange,
} from "./lib/stateMachine";

async function getLatestAutomationByLoan(
  ctx: QueryCtx,
  loanIds: readonly Doc<"loans">["_id"][],
) {
  const map = new Map<
    string,
    { summary: string; status: string; createdAt: number; eventType: string }
  >();
  await Promise.all(
    loanIds.map(async (loanId) => {
      const events = await ctx.db
        .query("automationEvents")
        .withIndex("by_loan", (q) => q.eq("loanId", loanId))
        .order("desc")
        .take(5);
      // Prefer the most recent delivered reminder/notification, else latest event
      const best =
        events.find((e) => e.status === "delivered") ?? events[0] ?? null;
      if (best) {
        map.set(loanId, {
          summary: best.summary,
          status: best.status,
          createdAt: best.createdAt,
          eventType: best.eventType,
        });
      }
    }),
  );
  return map;
}

export const requestBorrow = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
  },
  handler: async (ctx, args) => {
    const borrower = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || !tool.isActive) {
      throw new ConvexError("NOT_FOUND: This tool is no longer available.");
    }
    if (tool.ownerId === borrower._id) {
      throw new ConvexError(
        "INVALID_ACTION: You cannot request to borrow your own tool.",
      );
    }

    const rangeCheck = validateDateRange(args.startDate, args.endDate);
    if (!rangeCheck.ok) {
      throw new ConvexError(`INVALID_DATE_RANGE: ${rangeCheck.error}`);
    }

    // Check against already-approved overlapping loans
    const approvedLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) =>
        q.eq("toolId", args.toolId).eq("status", "approved"),
      )
      .collect();
    const conflict = approvedLoans.find((l) =>
      datesOverlap(args.startDate, args.endDate, l.startDate, l.endDate),
    );
    if (conflict) {
      throw new ConvexError(
        `CONFLICT: Tool is already booked from ${conflict.startDate} to ${conflict.endDate}.`,
      );
    }

    const owner = await ctx.db.get(tool.ownerId);
    if (!owner) {
      throw new ConvexError("NOT_FOUND: Tool owner could not be found.");
    }

    const now = Date.now();
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      ownerId: owner._id,
      borrowerId: borrower._id,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
      statusUpdatedAt: now,
      createdAt: now,
    });

    // Data minimization: send n8n ONLY the fields needed to notify the lender.
    const idempotencyKey = `request_created:${loanId}`;
    await ctx.db.insert("automationEvents", {
      loanId,
      eventType: "request_created",
      idempotencyKey,
      status: "pending",
      summary: "New borrow request notification queued",
      attemptCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.scheduler.runAfter(0, internal.automations.dispatchWebhook, {
      idempotencyKey,
      attempt: 1,
      payload: {
        eventType: "request_created",
        idempotencyKey,
        loanId,
        toolName: tool.name,
        status: "pending",
        startDate: args.startDate,
        endDate: args.endDate,
        recipientName: owner.displayName,
        recipientEmail: owner.email,
        actorName: borrower.displayName,
      },
    });

    return { _id: loanId };
  },
});

async function transitionLoanStatus(
  ctx: MutationCtx,
  loanId: Doc<"loans">["_id"],
  nextStatus: "approved" | "declined" | "returned",
) {
  const actor = await requireUser(ctx);
  const loan = await ctx.db.get(loanId);
  if (!loan) {
    throw new ConvexError("NOT_FOUND: Loan request not found.");
  }

  assertLoanOwner(actor, loan);

  if (!canTransitionLoan(loan.status, nextStatus)) {
    throw new ConvexError(
      `INVALID_TRANSITION: Cannot move loan from '${loan.status}' to '${nextStatus}'.`,
    );
  }

  // Re-check date overlaps atomically on approval to prevent double-booking races
  if (nextStatus === "approved") {
    const existingApproved = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) =>
        q.eq("toolId", loan.toolId).eq("status", "approved"),
      )
      .collect();
    const conflict = existingApproved.find(
      (other) =>
        other._id !== loan._id &&
        datesOverlap(loan.startDate, loan.endDate, other.startDate, other.endDate),
    );
    if (conflict) {
      throw new ConvexError(
        `CONFLICT: Overlaps an approved loan (${conflict.startDate} to ${conflict.endDate}).`,
      );
    }
  }

  const now = Date.now();
  await ctx.db.patch(loan._id, {
    status: nextStatus,
    statusUpdatedAt: now,
    ...(nextStatus === "returned" ? { returnedAt: now } : {}),
  });

  const [tool, borrower] = await Promise.all([
    ctx.db.get(loan.toolId),
    ctx.db.get(loan.borrowerId),
  ]);

  if (tool && borrower) {
    const idempotencyKey = `status_changed:${loan._id}:${nextStatus}:${now}`;
    const summaryLabel =
      nextStatus === "approved"
        ? "Approval notification queued"
        : nextStatus === "declined"
          ? "Decline notification queued"
          : "Return confirmation queued";

    await ctx.db.insert("automationEvents", {
      loanId: loan._id,
      eventType: "status_changed",
      idempotencyKey,
      status: "pending",
      summary: summaryLabel,
      attemptCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.scheduler.runAfter(0, internal.automations.dispatchWebhook, {
      idempotencyKey,
      attempt: 1,
      payload: {
        eventType: "status_changed",
        idempotencyKey,
        loanId: loan._id,
        toolName: tool.name,
        status: nextStatus,
        startDate: loan.startDate,
        endDate: loan.endDate,
        recipientName: borrower.displayName,
        recipientEmail: borrower.email,
        actorName: actor.displayName,
      },
    });
  }

  return { _id: loan._id, status: nextStatus };
}

export const approve = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => transitionLoanStatus(ctx, args.loanId, "approved"),
});

export const decline = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => transitionLoanStatus(ctx, args.loanId, "declined"),
});

export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, args) => transitionLoanStatus(ctx, args.loanId, "returned"),
});

/** Borrower's own requests ("My requests" view). */
export const listMyRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const today = getTodayIsoDate();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .collect();

    const sorted = loans.sort((a, b) => b.createdAt - a.createdAt);
    const automationMap = await getLatestAutomationByLoan(
      ctx,
      sorted.map((l) => l._id),
    );

    return await Promise.all(
      sorted.map(async (loan) => {
        const [tool, owner] = await Promise.all([
          ctx.db.get(loan.toolId),
          ctx.db.get(loan.ownerId),
        ]);
        return {
          _id: loan._id,
          toolName: tool?.name ?? "Removed tool",
          toolCategory: tool?.category ?? "other",
          ownerDisplayName: owner?.displayName ?? "Neighbor",
          ownerIsTrustedLender: owner?.isTrustedLender ?? false,
          startDate: loan.startDate,
          endDate: loan.endDate,
          status: loan.status,
          isOverdue: isLoanOverdue(loan, today),
          lastReminderAt: loan.lastReminderAt ?? null,
          returnedAt: loan.returnedAt ?? null,
          createdAt: loan.createdAt,
          recentAutomation: automationMap.get(loan._id) ?? null,
        };
      }),
    );
  },
});

/** Lender's incoming requests ("Incoming requests" view). */
export const listIncomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const today = getTodayIsoDate();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .collect();

    const sorted = loans.sort((a, b) => b.createdAt - a.createdAt);
    const automationMap = await getLatestAutomationByLoan(
      ctx,
      sorted.map((l) => l._id),
    );

    return await Promise.all(
      sorted.map(async (loan) => {
        const [tool, borrower] = await Promise.all([
          ctx.db.get(loan.toolId),
          ctx.db.get(loan.borrowerId),
        ]);
        return {
          _id: loan._id,
          toolName: tool?.name ?? "Removed tool",
          toolCategory: tool?.category ?? "other",
          borrowerDisplayName: borrower?.displayName ?? "Neighbor",
          startDate: loan.startDate,
          endDate: loan.endDate,
          status: loan.status,
          isOverdue: isLoanOverdue(loan, today),
          lastReminderAt: loan.lastReminderAt ?? null,
          returnedAt: loan.returnedAt ?? null,
          createdAt: loan.createdAt,
          recentAutomation: automationMap.get(loan._id) ?? null,
        };
      }),
    );
  },
});

/** Admin-only view of all loans across the neighborhood. */
export const listAllForAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const today = getTodayIsoDate();
    const loans = await ctx.db.query("loans").collect();
    const sorted = loans.sort((a, b) => b.createdAt - a.createdAt);
    const automationMap = await getLatestAutomationByLoan(
      ctx,
      sorted.map((l) => l._id),
    );

    return await Promise.all(
      sorted.map(async (loan) => {
        const [tool, owner, borrower] = await Promise.all([
          ctx.db.get(loan.toolId),
          ctx.db.get(loan.ownerId),
          ctx.db.get(loan.borrowerId),
        ]);
        return {
          _id: loan._id,
          toolName: tool?.name ?? "Removed tool",
          ownerDisplayName: owner?.displayName ?? "Neighbor",
          borrowerDisplayName: borrower?.displayName ?? "Neighbor",
          startDate: loan.startDate,
          endDate: loan.endDate,
          status: loan.status,
          isOverdue: isLoanOverdue(loan, today),
          lastReminderAt: loan.lastReminderAt ?? null,
          createdAt: loan.createdAt,
          recentAutomation: automationMap.get(loan._id) ?? null,
        };
      }),
    );
  },
});
