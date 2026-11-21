import { describe, expect, test } from "bun:test";
import {
  getTripClimates,
  getTripDateParts,
} from "../src/features/booking/TransportTripsTable";
import type { BookingTrip } from "../src/features/auth/services/api-client";

const mockTrip = (overrides: Record<string, unknown> = {}): BookingTrip => ({
  id: "trip-101",
  type: "TRANSPORT",
  tripCode: "TRP-81336798-20261124",
  travelDate: "2026-11-24T00:00:00.000Z",
  departureTime: "2026-11-24T08:00:00.000Z",
  arrivalTime: "2026-11-24T14:30:00.000Z",
  status: "SCHEDULED",
  fare: 750,
  availableSeats: 28,
  route: {
    id: "route-101",
    name: "Ahmedabad - Mumbai Express",
    code: "RT-101",
    source: "Ahmedabad",
    destination: "Mumbai",
    distanceKm: 530,
    status: "ACTIVE",
    type: "TRANSPORT",
  },
  bus: {
    id: "bus-101",
    busNumber: "GJ-01-XX-5555",
    busType: "SLEEPER_2X1",
    climate: "AC",
    status: "ACTIVE",
    totalSeats: 36,
    operatorName: "Patel Tours & Travels",
    branch: { id: "branch-1", name: "Ahmedabad Branch", code: "AB", agencyId: "agency-1", status: "ACTIVE" },
  },
  driver: null,
  branch: {
    id: "branch-1",
    name: "Ahmedabad Branch",
    code: "AB",
    agencyId: "agency-1",
    status: "ACTIVE",
  },
  ...overrides,
}) as BookingTrip;

describe("TransportTripsTable helpers and filters", () => {
  test("identifies AC and Non-AC climate for transport buses", () => {
    const acTrip = mockTrip({
      bus: {
        id: "bus-1",
        busNumber: "GJ-01-AA-1111",
        busType: "AC Seater",
        climate: "AC",
      },
    });
    expect(getTripClimates(acTrip).has("AC")).toBe(true);
    expect(getTripClimates(acTrip).has("NON_AC")).toBe(false);

    const nonAcTrip = mockTrip({
      bus: {
        id: "bus-2",
        busNumber: "GJ-01-BB-2222",
        busType: "Non-AC Sleeper",
        climate: "NON_AC",
      },
    });
    expect(getTripClimates(nonAcTrip).has("NON_AC")).toBe(true);
    expect(getTripClimates(nonAcTrip).has("AC")).toBe(false);
  });

  test("extracts consistent departure month and date parts", () => {
    const trip = mockTrip({
      travelDate: "2026-11-24T00:00:00.000Z",
      departureTime: "2026-11-24T08:00:00.000Z",
    });
    const { yyyyMm, yyyyMmDd } = getTripDateParts(trip);
    expect(yyyyMm).toBe("2026-11");
    expect(yyyyMmDd).toBe("2026-11-24");
  });

  test("search matching works across bus number, operator, route, and fare", () => {
    const trip = mockTrip();
    const queryMatches = (q: string) => {
      const busText = `${trip.bus?.busNumber ?? ""} ${trip.bus?.operatorName ?? ""} ${trip.bus?.busType ?? ""}`;
      const searchable = [
        trip.tripCode,
        trip.route.source,
        trip.route.destination,
        trip.route.name,
        busText,
        String(trip.fare),
      ]
        .join(" ")
        .toLowerCase();
      return searchable.includes(q.trim().toLowerCase());
    };

    expect(queryMatches("Patel")).toBe(true);
    expect(queryMatches("GJ-01-XX-5555")).toBe(true);
    expect(queryMatches("Mumbai")).toBe(true);
    expect(queryMatches("Ahmedabad")).toBe(true);
    expect(queryMatches("750")).toBe(true);
    expect(queryMatches("NonexistentBus")).toBe(false);
  });
});
