import { describe, expect, test } from "bun:test";
import { isPastTrip } from "../src/features/transport/trip-timing";

describe("past trip highlighting", () => {
  const now = Date.parse("2026-10-24T19:00:00Z"); // 25 October, 00:30 IST
  const trip = {
    status: "SCHEDULED",
    arrivalTime: null,
    travelDate: "2026-10-25T00:00:00Z",
  };
  test("keeps today's trips without an arrival active and marks yesterday past in IST", () => {
    expect(isPastTrip(trip, now)).toBe(false);
    expect(
      isPastTrip({ ...trip, travelDate: "2026-10-24T00:00:00Z" }, now),
    ).toBe(true);
  });
  test("uses arrival for overnight journeys", () => {
    expect(
      isPastTrip(
        {
          ...trip,
          travelDate: "2026-10-24",
          arrivalTime: "2026-10-24T20:00:00Z",
        },
        now,
      ),
    ).toBe(false);
    expect(
      isPastTrip({ ...trip, arrivalTime: "2026-10-24T18:00:00Z" }, now),
    ).toBe(true);
  });
  test("marks completed and cancelled trips regardless of date", () => {
    expect(isPastTrip({ ...trip, status: "COMPLETED" }, now)).toBe(true);
    expect(isPastTrip({ ...trip, status: "CANCELLED" }, now)).toBe(true);
  });
});
