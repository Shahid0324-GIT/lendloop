import { ConvexError } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type AnyCtx = QueryCtx | MutationCtx;

/**
 * Resolves the authenticated Clerk identity from Convex's verified JWT context.
 * Never trust a client-supplied userId or role.
 */
export async function requireIdentity(ctx: AnyCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new ConvexError("UNAUTHENTICATED: Please sign in to continue.");
  }
  return identity;
}

/** Looks up the app user matching the caller's verified Clerk token, or null. */
export async function getCurrentUserOrNull(
  ctx: AnyCtx,
): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    return null;
  }
  return await ctx.db
    .query("users")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
    .unique();
}

/** Requires an authenticated, synced user record in Convex. */
export async function requireUser(ctx: AnyCtx): Promise<Doc<"users">> {
  const identity = await requireIdentity(ctx);
  const user = await ctx.db
    .query("users")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
    .unique();

  if (!user) {
    throw new ConvexError(
      "USER_NOT_SYNCED: Your profile is initializing. Please refresh and try again.",
    );
  }
  return user;
}

/** Requires an authenticated user whose server-stored role is `admin`. */
export async function requireAdmin(ctx: AnyCtx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") {
    throw new ConvexError("FORBIDDEN: Admin access is required.");
  }
  return user;
}

export function assertToolOwner(user: Doc<"users">, tool: Doc<"tools">): void {
  if (tool.ownerId !== user._id) {
    throw new ConvexError("FORBIDDEN: You can only edit your own listings.");
  }
}

export function assertToolOwnerOrAdmin(
  user: Doc<"users">,
  tool: Doc<"tools">,
): void {
  if (tool.ownerId !== user._id && user.role !== "admin") {
    throw new ConvexError(
      "FORBIDDEN: You can only delete your own listings.",
    );
  }
}

export function assertLoanOwner(user: Doc<"users">, loan: Doc<"loans">): void {
  if (loan.ownerId !== user._id) {
    throw new ConvexError(
      "FORBIDDEN: Only the tool owner can perform this action.",
    );
  }
}
