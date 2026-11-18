import { describe, expect, test } from "bun:test";
import {
  itineraryDays,
  moveStopToDay,
  validateTourStops,
} from "../src/features/transport/itinerary-preview";

describe("ordered tour schedule preview", () => {
  test("preserves sequence when entries have no day or date", () => {
    const entries = [
      { kind: "STOP", place: "Jaipur" },
      { kind: "HOTEL", title: "Lake hotel" },
    ];
    expect(
      itineraryDays("", "", entries).map(
        (row) => row.stops[0].place || row.stops[0].title,
      ),
    ).toEqual(["Jaipur", "Lake hotel"]);
  });

  test("keeps optional day and date metadata for multiple entries on a day", () => {
    const entries = [
      { kind: "ACTIVITY", dayNumber: 2, visitDate: "2026-10-27", title: "Fort" },
      { kind: "MEAL", dayNumber: 2, visitDate: "2026-10-27", title: "Lunch" },
    ];
    expect(
      itineraryDays("", "", entries).map((row) => [row.day, row.date]),
    ).toEqual([
      [2, "2026-10-27"],
      [2, "2026-10-27"],
    ]);
  });

  test("moves an entry to a selected day without losing its time or details", () => {
    const moved = moveStopToDay(
      {
        kind: "HOTEL",
        arrivalTime: "2026-10-26T12:00",
        departureTime: "2026-10-27T09:00",
        notes: "Overnight",
      },
      "2026-10-26T08:00",
      3,
    );
    expect(moved).toMatchObject({
      dayNumber: 3,
      visitDate: "2026-10-28",
      arrivalTime: "2026-10-28T12:00",
      departureTime: "2026-10-28T09:00",
      notes: "Overnight",
    });
  });
});

describe("tour schedule stop date validation", () => {
  const draft = {
    travelDate: "2026-11-18",
    returnDate: "2026-11-22",
    durationDays: "5",
  };

  test("accepts valid stops within tour dates", () => {
    const stops = [
      {
        kind: "STOP",
        dayNumber: 1,
        visitDate: "2026-11-18",
        arrivalTime: "2026-11-18T09:00",
        departureTime: "2026-11-18T12:00",
      },
      {
        kind: "HOTEL",
        dayNumber: 2,
        visitDate: "2026-11-19",
        arrivalTime: "2026-11-19T14:00",
        departureTime: "2026-11-20T10:00",
      },
    ];
    const errors = validateTourStops(stops, draft);
    expect(Object.keys(errors)).toHaveLength(0);
  });

  test("rejects visit date before travel date", () => {
    const stops = [{ kind: "STOP", visitDate: "2026-11-17" }];
    const errors = validateTourStops(stops, draft);
    expect(errors["stop-0-visitDate"]).toContain("cannot be earlier than tour travel date");
  });

  test("rejects visit date after return date", () => {
    const stops = [{ kind: "STOP", visitDate: "2026-11-23" }];
    const errors = validateTourStops(stops, draft);
    expect(errors["stop-0-visitDate"]).toContain("cannot be later than tour return date");
  });

  test("rejects arrival time outside tour dates", () => {
    const stops = [{ kind: "STOP", arrivalTime: "2026-11-17T10:00" }];
    const errors = validateTourStops(stops, draft);
    expect(errors["stop-0-arrivalTime"]).toContain("cannot be before tour start date");

    const stopsAfter = [{ kind: "STOP", arrivalTime: "2026-11-24T10:00" }];
    const errorsAfter = validateTourStops(stopsAfter, draft);
    expect(errorsAfter["stop-0-arrivalTime"]).toContain("cannot be after tour return date");
  });

  test("rejects departure time earlier than arrival time on same stop", () => {
    const stops = [
      {
        kind: "STOP",
        visitDate: "2026-11-19",
        arrivalTime: "2026-11-19T15:00",
        departureTime: "2026-11-19T11:00",
      },
    ];
    const errors = validateTourStops(stops, draft);
    expect(errors["stop-0-departureTime"]).toContain("Departure time cannot be earlier than arrival time");
  });

  test("rejects day number outside tour duration", () => {
    const stops = [{ kind: "STOP", dayNumber: 6 }];
    const errors = validateTourStops(stops, draft);
    expect(errors["stop-0-dayNumber"]).toContain("cannot exceed tour duration");

    const stopsZero = [{ kind: "STOP", dayNumber: 0 }];
    const errorsZero = validateTourStops(stopsZero, draft);
    expect(errorsZero["stop-0-dayNumber"]).toContain("must be at least 1");
  });

  test("flags out-of-order stops in schedule sequence", () => {
    const stops = [
      { kind: "STOP", visitDate: "2026-11-20" },
      { kind: "STOP", visitDate: "2026-11-19" },
    ];
    const errors = validateTourStops(stops, draft);
    expect(errors["stop-1"]).toContain("Keep stops in travel sequence");
  });
});
