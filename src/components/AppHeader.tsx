"use client";

import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import { Wrench } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "@convex/_generated/api";

const NAV_LINKS = [
  { href: "/tools", label: "Catalog" },
  { href: "/listings", label: "My listings" },
  { href: "/requests", label: "My requests" },
  { href: "/incoming", label: "Incoming" },
];

export default function AppHeader() {
  const pathname = usePathname();
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.getMe, isAuthenticated ? {} : "skip");

  const links =
    me?.role === "admin"
      ? [...NAV_LINKS, { href: "/admin", label: "Admin" }]
      : NAV_LINKS;

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-6">
        <Link
          href={isAuthenticated ? "/tools" : "/"}
          className="flex items-center gap-2 text-stone-900"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1f4d3a] text-white">
            <Wrench className="h-4 w-4" />
          </span>
          <span className="text-lg font-semibold tracking-tight">LendLoop</span>
        </Link>

        <Show when="signed-in">
          <nav className="hidden items-center gap-1 md:flex">
            {links.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[#1f4d3a]/10 text-[#1f4d3a]"
                      : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-3">
            {me?.isTrustedLender && (
              <span className="hidden rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 sm:inline-flex">
                Trusted Lender
              </span>
            )}
            <UserButton />
          </div>
        </Show>

        <Show when="signed-out">
          <SignInButton mode="modal" forceRedirectUrl="/tools">
            <button
              type="button"
              className="rounded-lg bg-[#1f4d3a] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#173b2c]"
            >
              Sign in to lend or borrow
            </button>
          </SignInButton>
        </Show>
      </div>

      <Show when="signed-in">
        <nav className="flex items-center gap-1 overflow-x-auto border-t border-stone-100 px-4 py-2 md:hidden">
          {links.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium ${
                  active
                    ? "bg-[#1f4d3a]/10 text-[#1f4d3a]"
                    : "text-stone-600 hover:bg-stone-100"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </Show>
    </header>
  );
}
