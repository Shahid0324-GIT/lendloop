import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canTransitionLoan,
  datesOverlap,
  isLoanOverdue,
  parseIsoDateToUtcMs,
  validateDateRange,
} from "../convex/lib/stateMachine.ts";

describe("Loan state machine", () => {
  it("allows only valid lifecycle transitions", () => {
    assert.equal(canTransitionLoan("pending", "approved"), true);
    assert.equal(canTransitionLoan("pending", "declined"), true);
    assert.equal(canTransitionLoan("approved", "returned"), true);

    assert.equal(canTransitionLoan("pending", "returned"), false);
    assert.equal(canTransitionLoan("declined", "approved"), false);
    assert.equal(canTransitionLoan("returned", "approved"), false);
    assert.equal(canTransitionLoan("approved", "declined"), false);
  });

  it("validates ISO date format and real calendar dates", () => {
    assert.notEqual(parseIsoDateToUtcMs("2026-12-27"), null);
    assert.equal(parseIsoDateToUtcMs("2026-02-30"), null);
    assert.equal(parseIsoDateToUtcMs("27-12-2026"), null);
  });

  it("enforces date range constraints", () => {
    const today = "2026-12-27";
    assert.deepEqual(validateDateRange("2026-12-27", "2026-12-29", today), {
      ok: true,
    });
    assert.equal(validateDateRange("2026-12-26", "2026-12-29", today).ok, false);
    assert.equal(validateDateRange("2026-12-30", "2026-12-28", today).ok, false);
    assert.equal(validateDateRange("2026-12-27", "2027-06-01", today).ok, false);
  });

  it("detects inclusive date overlaps accurately", () => {
    assert.equal(datesOverlap("2026-12-10", "2026-12-12", "2026-12-12", "2026-12-15"), true);
    assert.equal(datesOverlap("2026-12-10", "2026-12-15", "2026-12-11", "2026-12-12"), true);
    assert.equal(datesOverlap("2026-12-10", "2026-12-12", "2026-12-13", "2026-12-15"), false);
  });

  it("marks only past-due approved loans as overdue", () => {
    assert.equal(isLoanOverdue({ status: "approved", endDate: "2026-12-26" }, "2026-12-27"), true);
    assert.equal(isLoanOverdue({ status: "approved", endDate: "2026-12-27" }, "2026-12-27"), false);
    assert.equal(isLoanOverdue({ status: "returned", endDate: "2026-12-20" }, "2026-12-27"), false);
    assert.equal(isLoanOverdue({ status: "pending", endDate: "2026-12-20" }, "2026-12-27"), false);
  });
});
