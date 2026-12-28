import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { httpAction } from "./_generated/server";
import {
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  verifyHmacSignature,
} from "./lib/hmac";

const http = httpRouter();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

async function authorizeInboundRequest(
  request: Request,
  message: string,
): Promise<{ ok: true } | { ok: false; response: Response }> {
  const secret = process.env.N8N_INBOUND_SECRET ?? "";
  const result = await verifyHmacSignature({
    secret,
    timestampHeader: request.headers.get(TIMESTAMP_HEADER),
    signatureHeader: request.headers.get(SIGNATURE_HEADER),
    message,
  });

  if (!result.ok) {
    return {
      ok: false,
      response: jsonResponse({ error: result.reason }, 401),
    };
  }
  return { ok: true };
}

/**
 * GET /api/n8n/overdue-loans
 * Called daily by the n8n Overdue Reminders workflow.
 * Signed canonical message: `${timestamp}.GET:/api/n8n/overdue-loans`
 */
http.route({
  path: "/api/n8n/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const auth = await authorizeInboundRequest(
      request,
      "GET:/api/n8n/overdue-loans",
    );
    if (!auth.ok) {
      return auth.response;
    }

    const data = await ctx.runQuery(internal.automations.getOverdueLoansForN8n, {});
    return jsonResponse(data, 200);
  }),
});

/**
 * POST /api/n8n/reminder-status
 * Idempotent write-back from n8n after attempting to send an overdue reminder.
 * Signed canonical message: `${timestamp}.${rawBody}`
 */
http.route({
  path: "/api/n8n/reminder-status",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    const auth = await authorizeInboundRequest(request, rawBody);
    if (!auth.ok) {
      return auth.response;
    }

    let body: {
      loanId?: unknown;
      idempotencyKey?: unknown;
      status?: unknown;
      channel?: unknown;
      error?: unknown;
      sentAt?: unknown;
    };
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "Invalid JSON payload." }, 400);
    }

    if (
      typeof body.loanId !== "string" ||
      typeof body.idempotencyKey !== "string" ||
      (body.status !== "delivered" && body.status !== "failed")
    ) {
      return jsonResponse(
        { error: "Missing or invalid loanId, idempotencyKey, or status." },
        400,
      );
    }

    const channel =
      typeof body.channel === "string" && body.channel.trim()
        ? body.channel.trim().slice(0, 64)
        : "n8n-mock-log";

    const result = await ctx.runMutation(
      internal.automations.recordReminderStatus,
      {
        loanId: body.loanId as Id<"loans">,
        idempotencyKey: body.idempotencyKey.slice(0, 200),
        status: body.status,
        channel,
        error: typeof body.error === "string" ? body.error.slice(0, 400) : undefined,
        sentAt: typeof body.sentAt === "number" ? body.sentAt : undefined,
      },
    );

    if (!result.ok) {
      return jsonResponse({ error: result.reason ?? "Write-back rejected." }, 404);
    }
    return jsonResponse(result, 200);
  }),
});

/**
 * POST /api/n8n/workflow-error
 * Called by the n8n Error Workflow whenever any LendLoop workflow fails.
 * Signed canonical message: `${timestamp}.${rawBody}`
 */
http.route({
  path: "/api/n8n/workflow-error",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    const auth = await authorizeInboundRequest(request, rawBody);
    if (!auth.ok) {
      return auth.response;
    }

    let body: {
      workflowName?: unknown;
      executionId?: unknown;
      errorMessage?: unknown;
      nodeName?: unknown;
    };
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "Invalid JSON payload." }, 400);
    }

    if (
      typeof body.workflowName !== "string" ||
      typeof body.executionId !== "string" ||
      typeof body.errorMessage !== "string"
    ) {
      return jsonResponse(
        { error: "Missing workflowName, executionId, or errorMessage." },
        400,
      );
    }

    const result = await ctx.runMutation(
      internal.automations.recordWorkflowError,
      {
        workflowName: body.workflowName.slice(0, 120),
        executionId: body.executionId.slice(0, 120),
        errorMessage: body.errorMessage.slice(0, 400),
        nodeName:
          typeof body.nodeName === "string" ? body.nodeName.slice(0, 120) : undefined,
      },
    );

    return jsonResponse(result, 200);
  }),
});

export default http;
