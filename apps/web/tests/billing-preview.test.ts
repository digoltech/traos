import { describe, expect, test } from "bun:test";
import {
  isBillingRecoveryPage,
  isImportantWorkspaceAction,
  previewDaysLeft,
} from "../src/features/billing/preview-policy";

describe("subscription exploration reminders", () => {
  test("countdown rounds up remaining days and reaches zero at the exact deadline", () => {
    const deadline = "2026-11-04T12:00:00Z";
    expect(previewDaysLeft(deadline, Date.parse("2026-10-28T12:00:00Z"))).toBe(
      7,
    );
    expect(previewDaysLeft(deadline, Date.parse(deadline) - 1)).toBe(1);
    expect(previewDaysLeft(deadline, Date.parse(deadline))).toBe(0);
    expect(previewDaysLeft(deadline, Date.parse(deadline) + 1000)).toBe(0);
    expect(previewDaysLeft(deadline, Date.parse("2026-10-28T11:59:59Z"))).toBe(
      7,
    );
    expect(previewDaysLeft("invalid", 0)).toBe(0);
    expect(previewDaysLeft(null, 0)).toBe(0);
  });
  test("reminders follow important writes, not browsing, login, or payment actions", () => {
    expect(isImportantWorkspaceAction("/api/bookings", "POST")).toBe(true);
    expect(isImportantWorkspaceAction("/api/trips/trip-1", "PATCH")).toBe(true);
    expect(isImportantWorkspaceAction("/api/finance/payments", "POST")).toBe(
      true,
    );
    for (const path of [
      "/api/bookings",
      "/api/auth/login",
      "/api/billing/verify",
      "/api/notifications/read",
    ])
      expect(
        isImportantWorkspaceAction(
          path,
          path === "/api/bookings" ? "GET" : "POST",
        ),
      ).toBe(false);
  });
  test("billing and initial onboarding remain accessible when the week ends", () => {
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
