"use client";

import { useConvexAuth, useQuery } from "convex/react";
import type { ReactNode } from "react";
import { api } from "@convex/_generated/api";

/**
 * Waits for Clerk JWT exchange + initial user sync in Convex before mounting
 * authenticated views, avoiding spurious "USER_NOT_SYNCED" flashes.
 */
export default function AuthGate({
  children,
  requireAdmin = false,
}: {
  children: ReactNode;
  requireAdmin?: boolean;
}) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.getMe, isAuthenticated ? {} : "skip");

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-16 text-sm text-stone-500">
        Loading your LendLoop workspace…
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-lg px-6 py-20 text-center">
        <h2 className="text-xl font-semibold text-stone-900">Sign in required</h2>
        <p className="mt-2 text-sm text-stone-600">
          Please sign in to access neighborhood listings and borrow requests.
        </p>
      </div>
    );
  }

  if (me === undefined) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-16 text-sm text-stone-500">
        Loading your LendLoop workspace…
      </div>
    );
  }

  if (me === null) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-16 text-sm text-stone-500">
        Setting up your neighbor profile…
      </div>
    );
  }

  if (requireAdmin && me.role !== "admin") {
    return (
      <div className="mx-auto max-w-lg px-6 py-20 text-center">
        <h2 className="text-xl font-semibold text-stone-900">Admin access required</h2>
        <p className="mt-2 text-sm text-stone-600">
          This area is restricted to LendLoop administrators. Permissions are
          enforced on the server.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
