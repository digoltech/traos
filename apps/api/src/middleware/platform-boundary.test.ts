import { describe, expect, test } from "bun:test";
import { isPlatformMutationAllowed } from "./auth.js";

describe("platform administrator mutation boundary", () => {
  test("allows reads across agency operations", () => {
    expect(isPlatformMutationAllowed("GET", "/api/bookings?page=1")).toBe(true);
    expect(isPlatformMutationAllowed("GET", "/api/trips/trip-1")).toBe(true);
  });

  test("allows platform lifecycle, billing, and privacy actions", () => {
    expect(isPlatformMutationAllowed("POST", "/api/agencies")).toBe(true);
    expect(isPlatformMutationAllowed("PATCH", "/api/agencies/agency-a")).toBe(
      true,
    );
    expect(
      isPlatformMutationAllowed(
        "PUT",
        "/api/admin/agencies/agency-a/subscription",
      ),
    ).toBe(true);
    expect(
      isPlatformMutationAllowed("POST", "/api/subscription/invoices"),
    ).toBe(true);
    expect(
      isPlatformMutationAllowed(
        "POST",
        "/api/privacy/requests/request-1/review",
      ),
    ).toBe(true);
  });

  test("rejects day-to-day agency mutations", () => {
    expect(isPlatformMutationAllowed("POST", "/api/bookings")).toBe(false);
    expect(isPlatformMutationAllowed("PATCH", "/api/trips/trip-1")).toBe(false);
    expect(
      isPlatformMutationAllowed("POST", "/api/bookings/booking-1/payments"),
    ).toBe(false);
    expect(isPlatformMutationAllowed("PATCH", "/api/agents/user-1")).toBe(
      false,
    );
  });
});
