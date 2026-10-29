import { afterEach, describe, expect, test } from "bun:test";
import {
  BILLING_LOGIN_KEY,
  REMINDER_DURATION_MS,
  consumeBillingLogin,
  isBillingRecoveryPage,
  markBillingLogin,
  previewDaysLeft,
  readBillingLogin,
  startBillingReminder,
} from "../src/features/billing/preview-policy";

const originalStorage = Object.getOwnPropertyDescriptor(
  globalThis,
  "sessionStorage",
);
afterEach(() => {
  if (originalStorage)
    Object.defineProperty(globalThis, "sessionStorage", originalStorage);
  else Reflect.deleteProperty(globalThis, "sessionStorage");
});
function storage() {
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
  return values;
}

describe("subscription welcome and trial reminders", () => {
  test("countdown supports a full calendar month and expires at the exact deadline", () => {
    const deadline = "2026-11-29T12:00:00Z";
    expect(previewDaysLeft(deadline, Date.parse("2026-10-29T12:00:00Z"))).toBe(
      31,
    );
    expect(previewDaysLeft(deadline, Date.parse(deadline) - 1)).toBe(1);
    expect(previewDaysLeft(deadline, Date.parse(deadline))).toBe(0);
    expect(previewDaysLeft(deadline, Date.parse(deadline) + 1000)).toBe(0);
    expect(previewDaysLeft("invalid", 0)).toBe(0);
    expect(previewDaysLeft(null, 0)).toBe(0);
  });
  test("only a fresh login opens the modal; remounts and browsing do not reopen it", () => {
    storage();
    expect(consumeBillingLogin("owner")).toBe(false);
    markBillingLogin("owner");
    expect(consumeBillingLogin("other-user")).toBe(false);
    expect(consumeBillingLogin("owner")).toBe(true);
    expect(consumeBillingLogin("owner")).toBe(false);
    expect(consumeBillingLogin("owner")).toBe(false);
    markBillingLogin("owner");
    expect(consumeBillingLogin("owner")).toBe(true);
  });
  test("reminder lasts one minute and navigation or repeated dismissals cannot restart it", () => {
    storage();
    markBillingLogin("owner");
    consumeBillingLogin("owner");
    const start = 1_000_000;
    const until = startBillingReminder("owner", start);
    expect(until).toBe(start + REMINDER_DURATION_MS);
    expect(startBillingReminder("owner", start + 30_000)).toBe(until);
    expect(startBillingReminder("owner", start + 90_000)).toBe(until);
    expect(readBillingLogin("owner")?.reminderUntil).toBe(until);
    markBillingLogin("owner");
    expect(readBillingLogin("owner")?.reminderUntil).toBe(0);
  });
  test("missing, corrupt or disabled storage never interrupts login", () => {
    const values = storage();
    values.set(BILLING_LOGIN_KEY, "invalid json");
    expect(readBillingLogin("owner")).toBeNull();
    values.set(
      BILLING_LOGIN_KEY,
      JSON.stringify({ userId: "owner", pending: true }),
    );
    expect(readBillingLogin("owner")).toBeNull();
    Object.defineProperty(globalThis, "sessionStorage", {
      configurable: true,
      get: () => {
        throw new Error("disabled");
      },
    });
    expect(() => markBillingLogin("owner")).not.toThrow();
    expect(consumeBillingLogin("owner")).toBe(false);
  });
  test("billing and onboarding remain accessible when the month ends", () => {
    for (const path of [
      "/billing",
      "/dashboard/billing",
      "/dashboard/billing/setup",
      "/onboaridng/",
    ])
      expect(isBillingRecoveryPage(path)).toBe(true);
    for (const path of [
      "/dashboard/home",
      "/dashboard/bookings",
      "/dashboard/trips/new",
    ])
      expect(isBillingRecoveryPage(path)).toBe(false);
  });
});
