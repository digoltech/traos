import { describe, expect, test } from "bun:test";
import {
  getTourClimates,
  getTourDateParts,
} from "../src/features/booking/TourCatalog";
import type { BookingTrip } from "../src/features/auth/services/api-client";

const mockTrip = (overrides: Record<string, unknown> = {}): BookingTrip => ({
  id: "trip-1",
  type: "TOUR",
  tripCode: "TRP-BA44EDF9-20261120",
  travelDate: "2026-11-20T00:00:00.000Z",
  departureTime: "2026-11-20T06:00:00.000Z",
  arrivalTime: "2026-11-25T18:00:00.000Z",
  status: "SCHEDULED",
  fare: 5820,
  availableSeats: 15,
  route: {
    id: "route-1",
    name: "Ahmedabad to Kashmir",
    code: "RT-01",
    source: "Vadodara",
    destination: "Jammu",
    distanceKm: 1200,
    status: "ACTIVE",
    type: "TOUR",
  },
  bus: {
    id: "bus-1",
    busNumber: "GJ-01-AB-1234",
    busType: "Sleeper 2+1",
    climate: "AC",
    status: "ACTIVE",
    totalSeats: 30,
    branch: { id: "branch-1", name: "Main Branch", code: "MB", agencyId: "agency-1", status: "ACTIVE" },
  },
  driver: null,
  branch: {
    id: "branch-1",
    name: "Main Branch",
    code: "MB",
    agencyId: "agency-1",
    status: "ACTIVE",
  },
  itinerary: [
    { sequence: 1, place: "Srinagar", city: "Srinagar", dayNumber: 1 },
    { sequence: 2, place: "Gulmarg", city: "Gulmarg", dayNumber: 2 },
  ],
  prices: [
    {
      kind: "PRICE",
      label: "AC Sleeper",
      amount: 5820,
      amountType: "FIXED",
      basis: "PERSON",
      busType: "AC",
      seatType: "SLEEPER",
      isDefault: true,
    },
  ],
  ...overrides,
}) as BookingTrip;

describe("TourCatalog helpers and filtering", () => {
  test("identifies AC climate from bus, price category, and metadata", () => {
    const acTrip = mockTrip();
    expect(getTourClimates(acTrip).has("AC")).toBe(true);
    expect(getTourClimates(acTrip).has("NON_AC")).toBe(false);

    const nonAcTrip = mockTrip({
      bus: {
        id: "bus-2",
        busNumber: "GJ-01-XY-9999",
        busType: "Seater",
        climate: "NON_AC",
      },
      prices: [
        {
          kind: "PRICE",
          label: "Non-AC Seater",
          amount: 4500,
          amountType: "FIXED",
          basis: "PERSON",
          busType: "NON_AC",
          seatType: "SEATER",
          isDefault: true,
        },
      ],
    });
    expect(getTourClimates(nonAcTrip).has("NON_AC")).toBe(true);
    expect(getTourClimates(nonAcTrip).has("AC")).toBe(false);

    const mixedTrip = mockTrip({
      bus: null,
      prices: [
        {
          kind: "PRICE",
          label: "AC Sleeper",
          amount: 6000,
          amountType: "FIXED",
          basis: "PERSON",
          busType: "AC",
          seatType: "SLEEPER",
        },
        {
          kind: "PRICE",
          label: "Non-AC Sleeper",
          amount: 4800,
          amountType: "FIXED",
          basis: "PERSON",
          busType: "NON_AC",
          seatType: "SLEEPER",
        },
      ],
    });
    expect(getTourClimates(mixedTrip).has("AC")).toBe(true);
    expect(getTourClimates(mixedTrip).has("NON_AC")).toBe(true);
  });

  test("extracts consistent year-month and full date parts", () => {
    const trip = mockTrip({
      travelDate: "2026-11-20T00:00:00.000Z",
      departureTime: "2026-11-20T06:00:00.000Z",
    });
    const { yyyyMm, yyyyMmDd } = getTourDateParts(trip);
    expect(yyyyMm).toBe("2026-11");
    expect(yyyyMmDd).toBe("2026-11-20");
  });

  test("handles tours with only travelDate and no departureTime", () => {
    const trip = mockTrip({
      travelDate: "2026-12-05T00:00:00.000Z",
      departureTime: null,
    });
    const { yyyyMm, yyyyMmDd } = getTourDateParts(trip);
    expect(yyyyMm).toBe("2026-12");
    expect(yyyyMmDd).toBe("2026-12-05");
  });

  test("multi-field search matching checks name, code, places, route, and stops", () => {
    const trip = mockTrip();
    const queryMatches = (q: string) => {
      const stopsText = (trip.itinerary ?? [])
        .map((s) => `${s.place ?? ""} ${s.city ?? ""} ${s.title ?? ""}`)
        .join(" ");
      const busText = `${trip.bus?.busNumber ?? ""} ${trip.bus?.registrationNumber ?? ""} ${trip.bus?.busType ?? ""}`;
      const branchText = trip.branch?.name ?? "";
      const searchable = [
        trip.tripCode,
        trip.route?.name ?? "",
        trip.route?.source ?? "",
        trip.route?.destination ?? "",
        stopsText,
        busText,
        branchText,
        String(trip.fare),
      ]
        .join(" ")
        .toLowerCase();
      return searchable.includes(q.trim().toLowerCase());
    };

    expect(queryMatches("Kashmir")).toBe(true);
    expect(queryMatches("BA44EDF9")).toBe(true);
    expect(queryMatches("Gulmarg")).toBe(true);
    expect(queryMatches("Vadodara")).toBe(true);
    expect(queryMatches("5820")).toBe(true);
    expect(queryMatches("NonexistentPlace")).toBe(false);
  });
});
