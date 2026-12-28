import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import {
  getCurrentUserOrNull,
  requireAdmin,
  requireIdentity,
} from "./lib/auth";

/**
 * Safely upserts the signed-in Clerk user into the `users` table.
 * Security invariant: role always starts as "user" and isTrustedLender starts false;
 * subsequent calls can never escalate privileges from the client.
 */
export const syncCurrentUser = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await requireIdentity(ctx);
    const now = Date.now();

    const displayName =
      (identity.name && identity.name.trim()) ||
      (identity.givenName && identity.givenName.trim()) ||
      (identity.nickname && identity.nickname.trim()) ||
      (identity.email ? identity.email.split("@")[0] : "Neighbor");

    const email = identity.email?.trim() ?? "";

    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique();

    if (existing) {
      if (existing.displayName !== displayName || existing.email !== email) {
        await ctx.db.patch(existing._id, {
          displayName,
          email,
          updatedAt: now,
        });
      }
      return {
        _id: existing._id,
        displayName,
        role: existing.role,
        isTrustedLender: existing.isTrustedLender,
      };
    }

    const userId = await ctx.db.insert("users", {
      clerkId: identity.subject,
      displayName,
      email,
      role: "user",
      isTrustedLender: false,
      createdAt: now,
      updatedAt: now,
    });

    return {
      _id: userId,
      displayName,
      role: "user" as const,
      isTrustedLender: false,
    };
  },
});

/** Returns the current user's profile (no other users' private data). */
export const getMe = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUserOrNull(ctx);
    if (!user) {
      return null;
    }
    return {
      _id: user._id,
      displayName: user.displayName,
      role: user.role,
      isTrustedLender: user.isTrustedLender,
    };
  },
});

/** Admin-only directory of users to manage the "Trusted Lender" badge. */
export const listUsersForAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").collect();
    return users
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
      .map((u) => ({
        _id: u._id,
        displayName: u.displayName,
        email: u.email,
        role: u.role,
        isTrustedLender: u.isTrustedLender,
        createdAt: u.createdAt,
      }));
  },
});

/** Admin-only mutation to grant or revoke the "Trusted Lender" badge. */
export const setTrustedLender = mutation({
  args: {
    userId: v.id("users"),
    isTrustedLender: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const target = await ctx.db.get(args.userId);
    if (!target) {
      throw new ConvexError("NOT_FOUND: User not found.");
    }
    await ctx.db.patch(args.userId, {
      isTrustedLender: args.isTrustedLender,
      updatedAt: Date.now(),
    });
    return { _id: args.userId, isTrustedLender: args.isTrustedLender };
  },
});

/**
 * Internal-only helper to promote a user to admin from the Convex CLI/dashboard:
 *   npx convex run users:promoteToAdminByEmail '{"email":"you@example.com"}'
 * Intentionally NOT exposed as a public mutation so no client can call it.
 */
export const promoteToAdminByEmail = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const normalized = args.email.trim().toLowerCase();
    const users = await ctx.db.query("users").collect();
    const target = users.find((u) => u.email.toLowerCase() === normalized);
    if (!target) {
      throw new Error(`No synced user found with email: ${args.email}`);
    }
    await ctx.db.patch(target._id, {
      role: "admin",
      updatedAt: Date.now(),
    });
    return { userId: target._id, email: target.email, role: "admin" };
  },
});
