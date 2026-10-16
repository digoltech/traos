import { describe, expect, test } from "bun:test";
import {
  allowedCategories,
  channelEnabled,
  normalizePreferences,
  safeNotificationPath,
  validPushEndpoint,
} from "./notification-policy.js";

describe("notification preference and browser policy", () => {
  test("existing email/in-app choices survive migration; browser requires opt-in", () => {
    const value = normalizePreferences({ inApp: false, email: false });
    expect(value.inApp).toBe(false);
    expect(value.email).toBe(false);
    expect(value.browser).toBe(false);
    expect(value.categories.bookings).toEqual({ email: true, browser: true });
  });
  test("masters and categories combine without losing individual choices", () => {
    const value = normalizePreferences({
      email: false,
      browser: true,
      categories: { bookings: { email: true, browser: false } },
    });
    expect(channelEnabled(value, "bookings", "EMAIL")).toBe(false);
    expect(channelEnabled({ ...value, email: true }, "bookings", "EMAIL")).toBe(
      true,
    );
    expect(channelEnabled(value, "bookings", "PUSH")).toBe(false);
    expect(channelEnabled(value, "trial", "PUSH")).toBe(true);
  });
  test("essential emails bypass optional settings; push still requires consent", () => {
    const value = normalizePreferences({ email: false, browser: false });
    expect(channelEnabled(value, "payments", "EMAIL", true)).toBe(true);
    expect(channelEnabled(value, "payments", "PUSH", true)).toBe(false);
  });
  test("billing categories are owner-only and review preferences follow permission", () => {
    expect(
      allowedCategories({ role: "AGENT", permissions: ["booking:read"] }),
    ).toEqual(["bookings", "cancellationResults"]);
    expect(
      allowedCategories({
        role: "BRANCH_ADMIN",
        permissions: ["finance:cancel"],
      }),
    ).toContain("cancellationRequests");
    expect(
      allowedCategories({ role: "AGENCY_ADMIN", permissions: [] }),
    ).toContain("payments");
  });
  test("only trusted HTTPS push services can be contacted", () => {
    expect(validPushEndpoint("https://fcm.googleapis.com/fcm/send/token")).toBe(
      true,
    );
    expect(
      validPushEndpoint(
        "https://updates.push.services.mozilla.com/wpush/v2/token",
      ),
    ).toBe(true);
    for (const endpoint of [
      "http://fcm.googleapis.com/x",
      "https://127.0.0.1/x",
      "https://fcm.googleapis.com.evil.test/x",
      "https://user:pass@fcm.googleapis.com/x",
      "https://fcm.googleapis.com:8443/x",
    ])
      expect(validPushEndpoint(endpoint)).toBe(false);
  });
  test("notification links cannot escape the authenticated application", () => {
    expect(safeNotificationPath("/settings?tab=notifications")).toBe(
      "/settings?tab=notifications",
    );
    expect(safeNotificationPath("/dashboard/bookings/PNR123")).toBe(
      "/dashboard/bookings/PNR123",
    );
    for (const path of [
      "https://evil.test",
      "//evil.test",
      "/dashboard\\evil",
      "/dashboard?next=https://evil.test",
    ])
      expect(safeNotificationPath(path)).toBe("/dashboard/notifications");
  });
});
