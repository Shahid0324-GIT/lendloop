import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import AppHeader from "@/components/AppHeader";
import ConvexClientProvider from "@/components/ConvexClientProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "LendLoop — Neighborhood Tool Lending",
  description: "Borrow what you need. Lend what you don't.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

  return (
    <html lang="en">
      <body className="min-h-screen bg-[#fafaf8] text-[#1b2420]">
        {publishableKey ? (
          <ClerkProvider publishableKey={publishableKey} afterSignOutUrl="/">
            <ConvexClientProvider>
              <AppHeader />
              <main>{children}</main>
            </ConvexClientProvider>
          </ClerkProvider>
        ) : (
          <div className="mx-auto max-w-2xl px-6 py-20">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-950">
              <h1 className="text-lg font-semibold">Clerk keys not configured</h1>
              <p className="mt-2 text-sm leading-relaxed">
                Copy <code className="rounded bg-amber-100 px-1.5 py-0.5">.env.example</code> to{" "}
                <code className="rounded bg-amber-100 px-1.5 py-0.5">.env.local</code> and add your{" "}
                <code className="rounded bg-amber-100 px-1.5 py-0.5">NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code>{" "}
                and <code className="rounded bg-amber-100 px-1.5 py-0.5">CLERK_SECRET_KEY</code>.
              </p>
            </div>
          </div>
        )}
      </body>
    </html>
  );
}
