import { describe, expect, test } from "bun:test";
import {
  itineraryDays,
  moveStopToDay,
} from "../src/features/transport/itinerary-preview";
const stop = (place: string, arrivalTime: string, departureTime: string) => ({
  place,
  arrivalTime,
  departureTime,
  notes: "Visit and stay",
});
describe("day-by-day itinerary preview", () => {
  test("moves a visit to a chosen trip day while preserving its overnight stay", () => {
    const moved = moveStopToDay(
      stop("Jaipur", "2026-10-26T12:00", "2026-10-27T09:00"),
      "2026-10-26T08:00",
      3,
    );
    expect(moved.arrivalTime).toBe("2026-10-28T12:00");
    expect(moved.departureTime).toBe("2026-10-29T09:00");
    expect(
      moveStopToDay(stop("Delhi", "", ""), "2026-10-26T20:00", 1).arrivalTime,
    ).toBe("2026-10-26T20:00");
  });
  test("groups multiple visits and carries overnight stays onto the next day", () => {
    const days = itineraryDays("2026-10-26T08:00", "2026-10-28T20:00", [
      stop("Jaipur", "2026-10-26T12:00", "2026-10-27T09:00"),
      stop("Udaipur", "2026-10-27T15:00", "2026-10-28T09:00"),
    ]);
    expect(days.map((day) => day.stops.map((visit) => visit.place))).toEqual([
      ["Jaipur"],
      ["Jaipur", "Udaipur"],
      ["Udaipur"],
    ]);
    expect(days[2].day).toBe(3);
  });
  test("shows days in transit and sorts visits within a day", () => {
    const days = itineraryDays("2026-10-26T08:00", "", [
      stop("Evening", "2026-10-28T15:00", "2026-10-28T18:00"),
      stop("Morning", "2026-10-28T09:00", "2026-10-28T12:00"),
    ]);
    expect(days[1].stops).toEqual([]);
    expect(days[2].stops.map((visit) => visit.place)).toEqual([
      "Morning",
      "Evening",
    ]);
  });
  test("handles incomplete drafts and month boundaries", () => {
    expect(itineraryDays("", "", [stop("Delhi", "", "")])).toEqual([]);
    expect(
      itineraryDays("2026-10-31T23:00", "2026-11-01T08:00", []).map(
        (day) => day.date,
      ),
    ).toEqual(["2026-10-31", "2026-11-01"]);
  });
});
