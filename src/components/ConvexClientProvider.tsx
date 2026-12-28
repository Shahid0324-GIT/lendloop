"use client";

import { useAuth } from "@clerk/nextjs";
import { ConvexReactClient, useConvexAuth, useMutation } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { type ReactNode, useEffect, useMemo, useRef } from "react";
import { api } from "@convex/_generated/api";
import NotificationToasts from "@/components/NotificationToasts";

function UserSync() {
  const { isAuthenticated } = useConvexAuth();
  const syncUser = useMutation(api.users.syncCurrentUser);
  const syncedRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated) {
      syncedRef.current = false;
      return;
    }
    if (syncedRef.current) {
      return;
    }
    syncedRef.current = true;
    syncUser({}).catch(() => {
      syncedRef.current = false;
    });
  }, [isAuthenticated, syncUser]);

  return null;
}

export default function ConvexClientProvider({
  children,
}: {
  children: ReactNode;
}) {
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

  const client = useMemo(() => {
    if (!convexUrl) return null;
    return new ConvexReactClient(convexUrl);
  }, [convexUrl]);

  if (!client) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-20">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-950">
          <h1 className="text-lg font-semibold">Convex URL not configured</h1>
          <p className="mt-2 text-sm leading-relaxed">
            Set <code className="rounded bg-amber-100 px-1.5 py-0.5">NEXT_PUBLIC_CONVEX_URL</code> in{" "}
            <code className="rounded bg-amber-100 px-1.5 py-0.5">.env.local</code> after running{" "}
            <code className="rounded bg-amber-100 px-1.5 py-0.5">npx convex dev</code>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <ConvexProviderWithClerk client={client} useAuth={useAuth}>
      <UserSync />
      <NotificationToasts />
      {children}
    </ConvexProviderWithClerk>
  );
}
