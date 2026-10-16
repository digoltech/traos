import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import {
  addCalendarMonth,
  billingAccess,
  billingAllowsOperations,
  validSignature,
} from "./billing-policy.js";

describe("subscription calendar and access policy", () => {
  test("one month clamps month-end and preserves UTC time across leap years", () => {
    expect(
      addCalendarMonth(new Date("2027-01-31T12:34:56.000Z")).toISOString(),
    ).toBe("2027-02-28T12:34:56.000Z");
    expect(
      addCalendarMonth(new Date("2028-01-31T12:34:56.000Z")).toISOString(),
    ).toBe("2028-02-29T12:34:56.000Z");
    expect(
      addCalendarMonth(new Date("2026-12-16T05:30:00.000Z")).toISOString(),
    ).toBe("2027-01-16T05:30:00.000Z");
  });
  const now = new Date("2026-10-16T10:00:00Z");
  const sub = {
    billingProvider: "RAZORPAY",
    currentAttemptId: "attempt",
    trialEndsAt: null,
    periodEndsAt: null,
    cancelAt: null,
    graceEndsAt: null,
  };
  test("legacy access is preserved and a new account needs mandate authorization", () => {
    expect(billingAccess(null, now)).toBe("LEGACY");
    expect(billingAccess({ ...sub, billingProvider: "LEGACY" }, now)).toBe(
      "LEGACY",
    );
    expect(
      billingAccess(
        {
          ...sub,
          currentAttemptId: null,
          trialEndsAt: new Date("2026-11-16Z"),
        },
        now,
      ),
    ).toBe("SETUP_REQUIRED");
  });
  test("cancellation retains the remaining trial and paid period, then restricts access", () => {
    const future = new Date("2026-11-16T10:00:00Z");
    expect(
      billingAccess({ ...sub, trialEndsAt: future, cancelAt: future }, now),
    ).toBe("TRIAL");
    expect(
      billingAccess({ ...sub, periodEndsAt: future, cancelAt: future }, now),
    ).toBe("ACTIVE");
    expect(
      billingAccess({ ...sub, periodEndsAt: future, cancelAt: future }, future),
    ).toBe("RESTRICTED");
  });
  test("a failed renewal has exactly the stored grace window, not a sliding extension", () => {
    const graceEndsAt = new Date("2026-10-19T10:00:00Z");
    expect(billingAccess({ ...sub, periodEndsAt: now, graceEndsAt }, now)).toBe(
      "GRACE",
    );
    expect(
      billingAccess({ ...sub, periodEndsAt: now, graceEndsAt }, graceEndsAt),
    ).toBe("RESTRICTED");
    expect(billingAllowsOperations("GRACE")).toBe(true);
    expect(billingAllowsOperations("SETUP_REQUIRED")).toBe(false);
    expect(billingAllowsOperations("RESTRICTED")).toBe(false);
  });
  test("checkout signatures use the payment and server-owned subscription ID", () => {
    const value = "pay_test|sub_owned";
    const signature = createHmac("sha256", "secret")
      .update(value)
      .digest("hex");
    expect(validSignature(value, signature, "secret")).toBe(true);
    expect(validSignature("pay_test|sub_other", signature, "secret")).toBe(
      false,
    );
    expect(validSignature(value, "invalid", "secret")).toBe(false);
    expect(validSignature(value, signature, "wrong-secret")).toBe(false);
  });
  test("webhook verification covers the exact raw bytes", () => {
    const bytes = Buffer.from('{"event":"subscription.authenticated"}');
    const signature = createHmac("sha256", "webhook-secret")
      .update(bytes)
      .digest("hex");
    expect(validSignature(bytes, signature, "webhook-secret")).toBe(true);
    expect(
      validSignature(
        Buffer.from('{ "event":"subscription.authenticated"}'),
        signature,
        "webhook-secret",
      ),
    ).toBe(false);
  });
});
