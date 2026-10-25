import { describe, expect, test } from "bun:test";
import {
  tripPageSlices,
  weeklyOccurrences,
  type RecurringTripInput,
} from "./transport.service.js";

const base: RecurringTripInput = {
  branchId: "branch",
  routeId: "route",
  tripCode: "TRP-TEST",
  startDate: "2026-10-26",
  weekdays: [1],
  departureTime: "2026-10-26T03:30:00.000Z",
};
describe("weekly trip scheduling", () => {
  test("defaults to exactly four weeks without assignments or arrival", () => {
    const trips = weeklyOccurrences(base);
    expect(trips.map((trip) => trip.date)).toEqual([
      "2026-10-26",
      "2026-11-02",
      "2026-11-09",
      "2026-11-16",
    ]);
    expect(trips.every((trip) => trip.arrivalTime === null)).toBe(true);
    expect(new Set(trips.map((trip) => trip.tripCode)).size).toBe(4);
  });
  test("select all generates 28 occurrences including the start date", () => {
    expect(
      weeklyOccurrences({ ...base, weekdays: [0, 1, 2, 3, 4, 5, 6] }),
    ).toHaveLength(28);
  });
  test("uses day-specific IST times and rolls an overnight arrival to the next day", () => {
    const [trip] = weeklyOccurrences({
      ...base,
      endDate: base.startDate,
      dayTimings: [
        { weekday: 1, departureTime: "23:00", arrivalTime: "05:00" },
      ],
    });
    expect(trip.departureTime.toISOString()).toBe("2026-10-26T17:30:00.000Z");
    expect(trip.arrivalTime?.toISOString()).toBe("2026-10-26T23:30:00.000Z");
  });
  test("inherits default times on days without overrides", () => {
    const trips = weeklyOccurrences({
      ...base,
      endDate: "2026-10-27",
      weekdays: [1, 2],
      arrivalTime: "2026-10-26T09:30:00.000Z",
      dayTimings: [{ weekday: 1, departureTime: "10:00" }],
    });
    expect(trips[0]!.departureTime.toISOString()).toBe(
      "2026-10-26T04:30:00.000Z",
    );
    expect(trips[1]!.departureTime.toISOString()).toBe(
      "2026-10-27T03:30:00.000Z",
    );
    expect(trips[1]!.arrivalTime?.toISOString()).toBe(
      "2026-10-27T09:30:00.000Z",
    );
  });
  test("rejects invalid ranges and invalid default timing", () => {
    expect(() => weeklyOccurrences({ ...base, endDate: "2026-10-01" })).toThrow(
      "date range",
    );
    expect(() =>
      weeklyOccurrences({ ...base, arrivalTime: "2026-10-26T02:00:00Z" }),
    ).toThrow("times are invalid");
  });
});
describe("upcoming trips before past trips across pages", () => {
  test("fills an upcoming-only page", () => {
    expect(tripPageSlices(0, 20, 25)).toEqual({
      upcomingTake: 20,
      pastTake: 0,
      pastSkip: 0,
    });
  });
  test("fills the page that crosses the upcoming/past boundary", () => {
    expect(tripPageSlices(20, 20, 25)).toEqual({
      upcomingTake: 5,
      pastTake: 15,
      pastSkip: 0,
    });
  });
  test("continues past records without duplicates on later pages", () => {
    expect(tripPageSlices(40, 20, 25)).toEqual({
      upcomingTake: 0,
      pastTake: 20,
      pastSkip: 15,
    });
    expect(tripPageSlices(0, 20, 0)).toEqual({
      upcomingTake: 0,
      pastTake: 20,
      pastSkip: 0,
    });
  });
});
