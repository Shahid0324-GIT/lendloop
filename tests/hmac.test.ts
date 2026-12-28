import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_SIGNATURE_AGE_MS,
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  buildSignedHeaders,
  computeHmacSignature,
  timingSafeEqual,
  verifyHmacSignature,
} from "../convex/lib/hmac.ts";

const TEST_SECRET = "a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6";
const OTHER_SECRET = "z9y8x7w6v5u4t3s2r1q0p9o8n7m6l5k4";

describe("HMAC webhook signing & verification", () => {
  it("accepts a valid freshly signed POST payload", async () => {
    const now = 1_750_000_000_000;
    const rawBody = JSON.stringify({ loanId: "loan_123", status: "approved" });
    const headers = await buildSignedHeaders(TEST_SECRET, rawBody, now);

    const result = await verifyHmacSignature({
      secret: TEST_SECRET,
      timestampHeader: headers[TIMESTAMP_HEADER],
      signatureHeader: headers[SIGNATURE_HEADER],
      message: rawBody,
      nowMs: now + 10_000,
    });
    assert.deepEqual(result, { ok: true });
  });

  it("rejects a tampered body", async () => {
    const now = 1_750_000_000_000;
    const rawBody = JSON.stringify({ loanId: "loan_123", status: "approved" });
    const headers = await buildSignedHeaders(TEST_SECRET, rawBody, now);

    const tampered = JSON.stringify({ loanId: "loan_123", status: "declined" });
    const result = await verifyHmacSignature({
      secret: TEST_SECRET,
      timestampHeader: headers[TIMESTAMP_HEADER],
      signatureHeader: headers[SIGNATURE_HEADER],
      message: tampered,
      nowMs: now + 1_000,
    });
    assert.equal(result.ok, false);
  });

  it("rejects a signature created with the wrong secret", async () => {
    const now = 1_750_000_000_000;
    const message = "GET:/api/n8n/overdue-loans";
    const headers = await buildSignedHeaders(OTHER_SECRET, message, now);

    const result = await verifyHmacSignature({
      secret: TEST_SECRET,
      timestampHeader: headers[TIMESTAMP_HEADER],
      signatureHeader: headers[SIGNATURE_HEADER],
      message,
      nowMs: now,
    });
    assert.equal(result.ok, false);
  });

  it("prevents replaying a signature across different endpoints", async () => {
    const now = 1_750_000_000_000;
    const sig = await computeHmacSignature(
      TEST_SECRET,
      String(now),
      "GET:/api/n8n/overdue-loans",
    );

    const result = await verifyHmacSignature({
      secret: TEST_SECRET,
      timestampHeader: String(now),
      signatureHeader: sig,
      message: "POST:/api/n8n/reminder-status",
      nowMs: now,
    });
    assert.equal(result.ok, false);
  });

  it("rejects stale timestamps outside the 5-minute replay window", async () => {
    const now = 1_750_000_000_000;
    const oldTs = now - MAX_SIGNATURE_AGE_MS - 1_000;
    const rawBody = "{}";
    const sig = await computeHmacSignature(TEST_SECRET, String(oldTs), rawBody);

    const result = await verifyHmacSignature({
      secret: TEST_SECRET,
      timestampHeader: String(oldTs),
      signatureHeader: sig,
      message: rawBody,
      nowMs: now,
    });
    assert.equal(result.ok, false);
  });

  it("rejects missing or malformed headers", async () => {
    const missing = await verifyHmacSignature({
      secret: TEST_SECRET,
      timestampHeader: null,
      signatureHeader: null,
      message: "{}",
    });
    assert.equal(missing.ok, false);

    const badTs = await verifyHmacSignature({
      secret: TEST_SECRET,
      timestampHeader: "not-a-number",
      signatureHeader: "sha256=deadbeef",
      message: "{}",
    });
    assert.equal(badTs.ok, false);
  });

  it("timingSafeEqual handles equal, differing, and mismatched lengths", () => {
    assert.equal(timingSafeEqual("abc", "abc"), true);
    assert.equal(timingSafeEqual("abc", "abd"), false);
    assert.equal(timingSafeEqual("abc", "abcd"), false);
  });
});
