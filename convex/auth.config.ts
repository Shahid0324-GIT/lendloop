import type { AuthConfig } from "convex/server";

/**
 * Clerk JWT verification config for Convex.
 * Set CLERK_JWT_ISSUER_DOMAIN in your Convex deployment env:
 *   npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-instance>.clerk.accounts.dev
 *
 * (Equivalent to wiring BetterAuth/NextAuth's session provider into your backend,
 * except Convex validates the signed Clerk JWT on every query/mutation.)
 */
export default {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN!,
      applicationID: "convex",
    },
  ],
} satisfies AuthConfig;
