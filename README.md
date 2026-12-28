# LendLoop

> **Borrow what you need. Lend what you don't.**

LendLoop is a neighborhood tool-lending board built with **Next.js (App Router)**, **Clerk**, **Convex**, **TypeScript**, and **n8n**. Neighbors can browse publicly available tool names/categories, sign in to list or borrow tools, manage loan requests, and receive automated, HMAC-signed notifications and daily overdue reminders.

---

## Architecture

```mermaid
flowchart LR
    Browser["Next.js App Router\n(Public + Auth UI)"] --> Clerk["Clerk Auth\n(JWT Session)"]
    Browser --> Convex["Convex Backend\n(Queries, Mutations, RBAC)"]
    Convex -->|"Signed POST (HMAC-SHA256)\n+ retries/backoff"| N8NReq["n8n: Request Notification"]
    N8NDaily["n8n: Overdue Reminders\n(Daily 09:00)"] -->|"Signed GET\n/api/n8n/overdue-loans"| ConvexHTTP["Convex HTTP Router\n(HMAC verified)"]
    N8NDaily -->|"Signed POST (idempotent)\n/api/n8n/reminder-status"| ConvexHTTP
    N8NReq -.->|"On failure"| N8NErr["n8n: Error Handler"]
    N8NDaily -.->|"On failure"| N8NErr
    N8NErr -->|"Signed POST\n/api/n8n/workflow-error"| ConvexHTTP
```

### Quick mental model (if you're coming from Prisma + BetterAuth/NextAuth)
| Familiar stack | LendLoop equivalent |
| --- | --- |
| `schema.prisma` | `convex/schema.ts` |
| Prisma queries + Server Actions | `convex/tools.ts`, `convex/loans.ts`, `convex/users.ts` |
| `auth()` / `getSession()` | `ctx.auth.getUserIdentity()` verified by Clerk JWT (`convex/auth.config.ts`) |
| Express / Next API routes for webhooks | `convex/http.ts` |

---

## Demo & Screenshots

### Happy Paths

#### 1. Public Landing Page (Data Minimization)
![LendLoop public page showing only tool name and category](./docs/screenshots/01-public-landing.png)

*Unauthenticated visitors see **only** tool name and category (`listPublicAvailable` strips owner details, condition, description, and timestamps server-side).*

#### 2. Neighborhood Catalog & Category Filters
![Authenticated catalog with category filter chips and availability badges](./docs/screenshots/02-catalog.png)

*Signed-in neighbors filter tools by category, see real-time availability (`Available` / `On loan`), and can request to borrow tools owned by others.*

#### 3. My Listings (Owner CRUD)
![My listings view with Edit and Delete controls](./docs/screenshots/03-my-listings.png)

*Users create, edit, and delete only their own tool listings (enforced in Convex).*

#### 4. Incoming Requests (Lender View)
![Incoming requests showing Overdue Hammer loan, returned loans, and automation activity](./docs/screenshots/04-incoming-requests.png)

*Lenders approve/decline pending requests, mark approved loans returned, and see inline automation activity.*

#### 5. My Requests (Borrower View + Bonus Overdue Reminder)
![Borrower My requests view showing Overdue badge, Reminder sent, returned notifications, and failed notification](./docs/screenshots/06-my-requests-overdue.png)

*Shows the full lifecycle in one screen: an **`Overdue`** loan with **`Reminder sent 9 minutes ago`**, returned confirmations, and a visible failure state.*

#### 6. Admin Console — All Loans
![Admin console showing all neighborhood loans](./docs/screenshots/07-admin-all-loans.png)

#### 7. Admin Console — Trusted Lender Management
![Admin console Neighbors tab with Trusted Lender badge toggled on Alice Lender](./docs/screenshots/08-admin-neighbors-trusted.png)

#### 8. n8n Automation — All 3 Published Workflows
![All 3 LendLoop n8n workflows published](./docs/screenshots/n8n-published-workflows.png)

*`LendLoop - Request Notification`, `LendLoop - Overdue Reminders`, and `LendLoop - Error Handler` deployed independently in Docker n8n and published for live HMAC-signed automation.*

---

### Failed & Guardrail Paths

#### 1. RBAC Denial — Non-Admin Visiting `/admin`
![Non-admin user blocked from Admin console](./docs/screenshots/05-rbac-admin-denied.png)

*Regular users cannot access the Admin console; Convex also enforces `requireAdmin(ctx)` on every admin query and mutation.*

#### 2. Admin Automation Log — Errors, Retries & Idempotent Deliveries
![Admin automation log showing failed workflow error, delivered reminder, and webhook logs](./docs/screenshots/09-admin-automation-log.png)

*Failed n8n workflow runs reported by `LendLoop - Error Handler` appear prominently alongside delivered overdue reminders and webhook notifications with exact idempotency keys and attempt counts — nothing fails silently.*

#### 3. Clerk Sign-In Guardrail (Unknown Account)
![Clerk sign-in modal rejecting unknown account](./docs/screenshots/auth-error-unknown-account.png)

*Authentication fails clearly when signing in with an unregistered account instead of creating unauthorized access.*

#### 4. Graceful Automation Fallback (n8n Env Unconfigured)
![Borrow request showing skipped notification when n8n env vars are unset](./docs/screenshots/requests-skipped-fallback.png)

*When n8n webhook env vars are not yet configured, the loan request still succeeds safely and surfaces **`Notification skipped (n8n env vars not configured)`** directly on the loan card.*

---

### 60–90 Second Demo Video Script
Use **NVIDIA Overlay (`Alt + F9`)** or **Windows Game Bar (`Win + Alt + R`)** to record:
1. **0:00–0:15 — Public page (signed out):** Show `/` displaying **only** tool name and category (zero owner details).
2. **0:15–0:30 — Lender (`alice+clerk_test@example.com`, OTP `424242`):** Open **My listings** → list a tool → open **Catalog**.
3. **0:30–0:45 — Borrower (`bob+clerk_test@example.com`, Incognito, OTP `424242`):** Request the tool → show live **toast notification** popping in Alice's tab!
4. **0:45–1:00 — Approve + Overdue:** Approve in Alice's **Incoming** tab → show Bob's live toast + the **Overdue** Hammer loan with **Reminder sent** status.
5. **1:00–1:15 — RBAC & Admin (`admin+clerk_test@example.com`, OTP `424242`):** Show Alice blocked on `/admin` (*"Admin access required"*), then open `/admin` as Admin → toggle **Trusted Lender** → open **Automation log** showing `delivered`, `failed` (3 retries), `skipped`, and `workflow_error`.
6. **1:15–1:30 — n8n:** Show the 3 **Published** workflows and an **Executions** entry with the verified HMAC run.

---

## Features

- **Public page (`/`)**: Brand name, tagline, Clerk *"Sign in to lend or borrow"* CTA, and a strictly minimal read-only list of available tools (**name and category only**, zero owner details).
- **Authenticated experience**:
  - **Catalog (`/tools`)**: All active tools with server-derived availability status (`Available` / `On loan`), category filter chips, condition, description, *Trusted Lender* badge, and date-range borrow requests.
  - **My listings (`/listings`)**: Create, edit, and delete only your own listings.
  - **My requests (`/requests`)**: Track borrow requests, overdue status, and **inline automation activity** (bonus — e.g. *"Reminder sent 2 days ago"*).
  - **Incoming requests (`/incoming`)**: Approve or decline pending requests, confirm physical returns, and view inline automation activity.
  - **Real-time in-app toasts**: Lightweight Convex-subscribed toast notifications (`NotificationToasts.tsx`) alert lenders on new borrow requests and borrowers on status changes or overdue reminders.
- **Admin console (`/admin`)**: View all loans, remove any listing, toggle **Trusted Lender** on neighbors, and inspect automation delivery status & failed n8n workflow runs.

---

## Roles & Access Control (Enforced in Convex)

All authorization lives inside Convex functions (`convex/lib/auth.ts`), never only in React or middleware.

| Action | Public | `user` | `admin` |
| --- | :---: | :---: | :---: |
| View available tools (`name` + `category` only) | Yes | Yes | Yes |
| Browse full catalog & request to borrow | No | Yes | Yes |
| Create / edit own listing | No | Yes | Yes (own) |
| Delete own listing | No | Yes | Yes |
| Delete another user's listing | No | No | Yes |
| Approve / decline / mark returned | No | Tool owner only | Tool owner only |
| View all loans & automation logs | No | No | Yes |
| Mark a neighbor as **Trusted Lender** | No | No | Yes |

**Design choices:**
- New users are always created with `role: "user"` and `isTrustedLender: false`; the client cannot pass or mutate its own role.
- Admin promotion is intentionally an **internal-only** Convex mutation (callable only via CLI/dashboard, never from the browser):
  ```bash
  npx convex run users:promoteToAdminByEmail '{"email":"you@example.com"}'
  ```
- Only the tool owner can mark a loan as `returned` so a borrower cannot prematurely silence overdue reminders.
- Approval re-checks date-range overlaps atomically inside the Convex mutation to prevent double-booking.

---

## Security & Data Minimization Decisions

1. **Public projection**: `tools.listPublicAvailable` explicitly returns `{ _id, name, category }` — `ownerId`, description, condition, and loan metadata never leave the server.
2. **Bidirectional HMAC-SHA256 authentication**:
   - Every webhook between Convex and n8n carries:
     - `X-LendLoop-Timestamp`: Unix epoch ms
     - `X-LendLoop-Signature`: `sha256=<hex>`
   - **Replay protection**: Requests older/newer than **5 minutes** are rejected (`401`).
   - **Constant-time comparison**: Uses XOR byte loop (`convex/lib/hmac.ts`) / `crypto.timingSafeEqual` (n8n Code nodes).
   - **Canonical message**:
     - `POST` webhooks sign `${timestamp}.${rawBody}` (exact raw bytes — prevents JSON key-reordering mismatch).
     - `GET /api/n8n/overdue-loans` signs `${timestamp}.GET:/api/n8n/overdue-loans` so a signature for one endpoint cannot be replayed against another.
   - **Key separation**: Outbound (`N8N_OUTBOUND_SECRET`) and inbound (`N8N_INBOUND_SECRET`) use **distinct** shared secrets.
3. **Zero hardcoded secrets**: Secrets live only in `.env.local` (gitignored), Convex environment variables, and `n8n/.env` (gitignored). Exported n8n workflow JSONs contain zero credentials, keys, or tokens.
4. **Minimal webhook payloads**:
   - Outbound request/status events send only `{ eventType, idempotencyKey, loanId, toolName, status, startDate, endDate, recipientName, recipientEmail, actorName }`.
   - Overdue query returns only `{ loanId, toolName, dueDate, borrowerName, borrowerEmail, idempotencyKey }`.
   - Error workflow sends only `{ workflowName, executionId, nodeName, errorMessage }` — never user payloads or emails.
5. **Idempotent write-backs**: Every reminder uses `idempotencyKey = overdue_reminder:${loanId}:${YYYY-MM-DD}`. Replaying `POST /api/n8n/reminder-status` returns `200 { ok: true, deduplicated: true }` without creating duplicate rows or overwriting state.
6. **No silent failures**:
   - Convex's outbound dispatcher retries transient failures up to **3 times** with exponential backoff (`5s`, `30s`, `120s`) and records final `failed` status + error in `automationEvents`.
   - Both n8n workflows configure **3 retries** on HTTP nodes and connect to `LendLoop - Error Handler`, which writes failures back to Convex so they show up immediately under `/admin → Automation`.
7. **Security headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy` configured in `next.config.ts`.

---

## Local Setup (Step by Step)

### Prerequisites
- Node.js 20+ (tested on Node 24)
- Docker Desktop (for local n8n)
- Free [Clerk](https://clerk.com) account (~2 min)
- Free [Convex](https://convex.dev) account (~2 min)

### 1. Install dependencies
```bash
npm install
# Note on Windows PowerShell if npm.ps1 is blocked by execution policy:
npm.cmd install
```

### 2. Configure Clerk
1. Create a new application in the Clerk Dashboard.
2. Copy **Publishable key** and **Secret key** into `.env.local` (starting from `.env.example`):
   ```bash
   cp .env.example .env.local
   ```
3. In Clerk Dashboard → **JWT Templates** → **New template** → choose **Convex** (keep default name `convex`).
4. Copy the **Issuer** URL (e.g. `https://your-instance.clerk.accounts.dev`).

### 3. Configure Convex
```bash
npx convex dev
```
This creates your dev deployment, generates `convex/_generated/`, and writes `NEXT_PUBLIC_CONVEX_URL` to `.env.local`.

Set Convex backend secrets (generate random 32-byte hex strings with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`):
```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://your-instance.clerk.accounts.dev
npx convex env set N8N_OUTBOUND_SECRET <outbound-secret>
npx convex env set N8N_INBOUND_SECRET <different-inbound-secret>
# Set after starting n8n + tunnel (step 4):
npx convex env set N8N_REQUEST_WEBHOOK_URL https://<your-tunnel-url>/webhook/lendloop-request-event
```

### 4. Start n8n with Docker & import workflows
1. Copy `n8n/.env.example` to `n8n/.env` and fill in:
   - `N8N_ENCRYPTION_KEY` (any random 32-byte hex string)
   - `N8N_CONVEX_SITE_URL` — your Convex **HTTP Actions** URL (ends in `.convex.site`, visible in Convex Dashboard → Settings → URL & Deploy Key)
   - `LENDLOOP_OUTBOUND_SECRET` (must match Convex `N8N_OUTBOUND_SECRET`)
   - `LENDLOOP_INBOUND_SECRET` (must match Convex `N8N_INBOUND_SECRET`)
2. Start n8n:
   ```bash
   docker compose up -d
   ```
3. Open [http://localhost:5678](http://localhost:5678) and create your local n8n owner account.
4. Import all 3 workflows from `n8n/workflows/` as **3 separate workflows** (**Personal → Create workflow → `···` → Import from File** — do not import all 3 onto the same canvas):
   - `error-handler.json`
   - `request-notification.json`
   - `overdue-reminders.json`
5. In **both** `LendLoop - Request Notification` and `LendLoop - Overdue Reminders`, open **Settings** (`···` → Settings) and set **Error Workflow** → `LendLoop - Error Handler`, then click **Publish** (top-right) on all 3 workflows.
6. **Expose local n8n to Convex Cloud**: Because Convex runs in the cloud, it cannot call `http://localhost:5678` directly. Run a quick zero-install tunnel via Docker (or `cloudflared` / `ngrok` locally):
   ```bash
   docker run --rm --name lendloop-tunnel cloudflare/cloudflared:latest tunnel --no-autoupdate --url http://host.docker.internal:5678
   ```
   > **n8n 3.7+ import tip:** When importing a JSON file, n8n may regenerate the Webhook node's path to a random UUID instead of keeping `lendloop-request-event`. Copy the **Production URL** shown in the Webhook node (or reset the path to `lendloop-request-event`) and set it on Convex:
   > ```bash
   > npx convex env set N8N_REQUEST_WEBHOOK_URL https://<your-tunnel-url>/webhook/<webhook-path>
   > ```
   Also put `https://<your-tunnel-url>/` into `N8N_WEBHOOK_URL` in `n8n/.env` and run `docker compose up -d`.

> **Mock notifications by default:** Both notification workflows log structured JSON messages (visible in **n8n → Executions → node output**) so you can test everything with zero external email/Slack accounts. Live in-app toast notifications also appear automatically in LendLoop via Convex subscriptions. To send real external notifications, swap the **Send Mock Notification** / **Send Mock Reminder** node for Email (SMTP), Slack, or Discord using n8n Credentials.

### 5. Run the Next.js app
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000). Sign in to automatically sync your profile into Convex *(on Clerk Development instances, test addresses like `alice+clerk_test@example.com`, `bob+clerk_test@example.com`, and `admin+clerk_test@example.com` accept the fixed OTP code **`424242`** without sending real emails)*. To test admin features, promote your email via:
```bash
npx convex run users:promoteToAdminByEmail '{"email":"admin+clerk_test@example.com"}'
```

---

## Verification & Tests

```bash
npm test         # Unit tests: HMAC sign/verify/replay protection + loan state machine & overlaps
npm run typecheck
npm run build
```

---

## Environment Variable Reference

| Variable | Where set | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CONVEX_URL` | `.env.local` | Convex deployment URL for client |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local` | Clerk public key |
| `CLERK_SECRET_KEY` | `.env.local` | Clerk server secret |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex env | Clerk JWT issuer for token verification |
| `N8N_REQUEST_WEBHOOK_URL` | Convex env | Target n8n webhook URL for request/status events |
| `N8N_OUTBOUND_SECRET` | Convex env | HMAC secret signing Convex → n8n |
| `N8N_INBOUND_SECRET` | Convex env | HMAC secret verifying n8n → Convex |
| `N8N_ENCRYPTION_KEY` | `n8n/.env` | Encrypts n8n stored credentials |
| `N8N_WEBHOOK_URL` | `n8n/.env` | Public base URL for n8n webhooks |
| `N8N_CONVEX_SITE_URL` | `n8n/.env` | Convex `.convex.site` base URL |
| `LENDLOOP_OUTBOUND_SECRET` | `n8n/.env` | Matches Convex `N8N_OUTBOUND_SECRET` |
| `LENDLOOP_INBOUND_SECRET` | `n8n/.env` | Matches Convex `N8N_INBOUND_SECRET` |

---

## Project Structure

```text
convex/
  auth.config.ts          # Clerk JWT verification config
  schema.ts               # Convex tables & indexes
  users.ts                # Safe profile sync + admin Trusted Lender management
  tools.ts                # Public minimal preview + catalog + CRUD with RBAC
  loans.ts                # Borrow/approve/decline/return + overlap checks
  automations.ts          # Signed webhook dispatcher, retries, idempotency, error logs
  http.ts                 # HMAC-verified HTTP endpoints for n8n
  lib/
    auth.ts               # requireUser / requireAdmin / ownership assertions
    constants.ts          # Shared categories, conditions, limits
    hmac.ts               # Web Crypto HMAC-SHA256 sign/verify + timingSafeEqual
    stateMachine.ts       # Loan lifecycle transitions + date validation/overlaps
n8n/
  .env.example            # Template for n8n container environment variables
  workflows/
    request-notification.json
    overdue-reminders.json
    error-handler.json
src/
  middleware.ts           # Clerk edge route protection
  app/                    # Next.js App Router pages (/, /tools, /listings, /requests, /incoming, /admin)
  components/             # Minimal reusable UI components & modals
  lib/format.ts           # Date, relative time, and friendly error helpers
tests/
  hmac.test.ts            # Security tests for HMAC signing & replay protection
  stateMachine.test.ts    # Loan transition, overlap, and overdue logic tests
docker-compose.yml        # Local self-hosted n8n container
```

---

## Notes on Tech Versions
- Uses **Clerk Core 3** (`@clerk/nextjs` v7+, `<Show when="signed-in" | "signed-out">`, `afterSignOutUrl` on `<ClerkProvider>`).
- Uses **Convex** with committed bootstrap types in `convex/_generated/` (regenerated automatically by `npx convex dev`).

---

## What I Would Change for Production

1. **Managed hosting & TLS**: Pin the n8n Docker image version (never `:latest`), run n8n in queue mode (Postgres + Redis) behind HTTPS with a dedicated domain, and separate staging vs. production Clerk/Convex/n8n environments.
2. **Real notification delivery & consent**: Replace logged mock nodes with a transactional email provider (Resend / Postmark / SES) configured with SPF, DKIM, and DMARC, plus user notification preferences and unsubscribe links.
3. **Clerk webhook sync (Svix)**: Sync user profile updates and deletions server-side via verified Clerk webhooks instead of relying solely on client-triggered `syncCurrentUser`, and handle account deletion / data export requests.
4. **Hardened secrets & rotation**: Store secrets in a secret manager (AWS Secrets Manager / Doppler / Infisical), support dual-secret HMAC verification windows for zero-downtime key rotation, and enable n8n SSO/RBAC.
5. **Observability & dead-letter handling**: Forward `workflow_error` events to Sentry/PagerDuty/Slack immediately, add a manual "Retry failed notification" action in `/admin`, and set retention policies on `automationEvents`.
6. **Abuse prevention & rate limiting**: Add per-user rate limits on `requestBorrow` and tool creation, plus IP/body-size limits in front of Convex HTTP endpoints.
7. **Automated testing in CI**: Add Playwright E2E tests covering public data minimization, RBAC denial paths (e.g., user attempting to delete another user's tool or call admin mutations), and contract tests against live n8n workflows on every PR.
8. **Strict Content Security Policy**: Add a nonce-based CSP header compatible with Clerk and Convex alongside existing security headers.
