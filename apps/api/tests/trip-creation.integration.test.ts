// Run separately: this fixture substitutes database writes, keeping the real controller and service.
import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { Request, Response } from "express";

process.env.JWT_SECRET ||= "trip-creation-test-secret-at-least-32-characters";

const createRoute = mock(
  async ({ data }: { data: Record<string, unknown> }) => ({
    id: "route-1",
    ...data,
  }),
);
const createTrip = mock(
  async ({ data }: { data: Record<string, unknown> }) => ({
    id: "trip-1",
    ...data,
  }),
);
const createStop = mock(async ({ data }: { data: Record<string, unknown> }) => ({ id: "stop-3", ...data }));
const tx = { route: { create: createRoute }, trip: { create: createTrip } };
mock.module("../src/config/prisma.js", () => ({
  prisma: {
    branch: {
      findUnique: async ({ where }: { where: { id: string } }) => ({
        id: where.id,
        agencyId: "agency-1",
        status: "ACTIVE",
      }),
    },
    route: { findUnique: async () => ({ id: "route-1", agencyId: "agency-1", name: "Delhi to Jaipur", stops: [] }), create: createRoute },
    stop: { aggregate: async () => ({ _max: { sequence: 2 } }), create: createStop },
    $transaction: async (work: (client: typeof tx) => Promise<unknown>) =>
      work(tx),
  },
}));
mock.module("../src/services/stage4.service.js", () => ({
  audit: async () => {},
}));
const { createTripController, createStopController, createRouteController } =
  await import("../src/controllers/transport.controller.js");

async function submit(
  type: "TOUR" | "TRANSPORT",
  destination?: string,
  capacity: number | null | undefined = 20,
  stops?: { name: string; city: string; pointType: "BOARDING" | "DROP_OFF" | "BOTH" }[],
  departureTime: string | null = "2099-06-01T04:00:00Z",
  branchIds?: string[],
  tourPrices?: Record<string, unknown>[],
) {
  let status = 200;
  let body: any;
  const response = {
    status(value: number) {
      status = value;
      return this;
    },
    json(value: unknown) {
      body = value;
      return this;
    },
  } as Response;
  await createTripController(
    {
      auth: {
        userId: "owner-1",
        role: "AGENCY_ADMIN",
        agencyId: "agency-1",
        roleScope: "AGENCY",
      },
      body: {
        branchId: "branch-1",
        ...(branchIds ? { branchIds } : {}),
        type,
        capacity,
        newRoute: {
          name: "Rajasthan circuit",
          code: "DEL-TOUR",
          source: "Delhi",
          ...(destination === undefined ? {} : { destination }),
          ...(stops ? { stops } : {}),
        },
        tripCode: "TRP-TEST",
        travelDate: "2099-06-01T00:00:00Z",
        departureTime,
        prices: type === "TOUR" ? tourPrices ?? [{
          kind: "PRICE",
          label: "AC seater",
          amount: 1000,
          amountType: "FIXED",
          basis: "PERSON",
          busType: "AC",
          seatType: "SEATER",
          isDefault: true,
        }] : [],
        itinerary:
          type === "TOUR"
            ? [
                {
                  city: "Jaipur",
                  place: "Jaipur",
                  arrivalTime: "2099-06-01T10:00:00Z",
                  departureTime: "2099-06-02T04:00:00Z",
                },
                {
                  place: "Udaipur",
                  arrivalTime: "2099-06-02T10:00:00Z",
                  departureTime: "2099-06-03T04:00:00Z",
                },
              ]
            : [],
      },
    } as unknown as Request,
    response,
  );
  return { status, body };
}

beforeEach(() => {
  createRoute.mockClear();
  createTrip.mockClear();
  createStop.mockClear();
});

test("a normal route starts with source boarding and destination drop-off stops", async () => {
  let status = 200;
  const response = { status(value: number) { status = value; return this; }, json() { return this; } } as Response;
  await createRouteController({
    auth: { userId: "owner-1", role: "AGENCY_ADMIN", agencyId: "agency-1", roleScope: "AGENCY" },
    body: { type: "TRANSPORT", name: "Delhi to Jaipur", code: "DEL-JAI", source: "Delhi", destination: "Jaipur" },
  } as unknown as Request, response);
  expect(status).toBe(201);
  const endpoints = (createRoute.mock.calls[0][0].data.stops as { create: { name: string; sequence: number; points: { create: { pointType: string }[] } }[] }).create;
  expect(endpoints.map((stop) => [stop.name, stop.sequence, stop.points.create[0].pointType])).toEqual([
    ["Delhi", 1, "BOARDING"], ["Jaipur", 2, "DROP_OFF"],
  ]);
});

describe("trip creation destination", () => {
  test("allows a whole tour without traveller capacity", async () => {
    const result = await submit("TOUR", "", null);
    expect(result.status).toBe(201);
    expect(createRoute.mock.calls[0][0].data.type).toBe("TOUR");
    expect(createTrip.mock.calls[0][0].data.capacity).toBeNull();
  });
  test("saves separate lower and upper sleeper prices on one tour package", async () => {
    const common = { kind: "PRICE", amountType: "FIXED", basis: "PERSON", busType: "AC", seatType: "SLEEPER" };
    const result = await submit("TOUR", "", 20, undefined, null, undefined, [
      { ...common, label: "AC · Sleeper · Lower berth", berthType: "LOWER", amount: 1200, isDefault: true },
      { ...common, label: "AC · Sleeper · Upper berth", berthType: "UPPER", amount: 1000 },
    ]);
    expect(result.status).toBe(201);
    expect(createTrip).toHaveBeenCalledTimes(1);
    expect(createTrip.mock.calls[0][0].data.prices).toMatchObject({ create: [
      { seatType: "SLEEPER", berthType: "LOWER", amount: 1200 },
      { seatType: "SLEEPER", berthType: "UPPER", amount: 1000 },
    ] });
  });
  test("rejects a berth on a seater category", async () => {
    const result = await submit("TOUR", "", 20, undefined, null, undefined, [
      { kind: "PRICE", label: "Invalid seater berth", amount: 1000, amountType: "FIXED", basis: "PERSON", busType: "AC", seatType: "SEATER", berthType: "UPPER", isDefault: true },
    ]);
    expect(result.status).toBe(400);
    expect(createTrip).not.toHaveBeenCalled();
  });
  test("rejects an explicitly invalid capacity", async () => {
    expect((await submit("TOUR", "", 0)).status).toBe(400);
    expect(createTrip).not.toHaveBeenCalled();
  });
  for (const destination of [undefined, "", "   "]) {
    test(`saves a multi-location whole tour with destination ${JSON.stringify(destination)}`, async () => {
      const result = await submit("TOUR", destination);
      expect(result.status).toBe(201);
      expect(createRoute.mock.calls[0][0].data.destination).toBe("");
      expect(createRoute.mock.calls[0][0].data.stops).toBeUndefined();
      expect(result.body.data.itinerary.create).toHaveLength(2);
      expect(result.body.data.itinerary.create[0].city).toBe("Jaipur");
    });
    test(`rejects a transport trip with destination ${JSON.stringify(destination)}`, async () => {
      expect((await submit("TRANSPORT", destination)).status).toBe(400);
      expect(createRoute).not.toHaveBeenCalled();
    });
  }
  test("retains an explicit tour destination", async () => {
    expect((await submit("TOUR", " Jaipur ")).status).toBe(201);
    expect(createRoute.mock.calls[0][0].data.destination).toBe("Jaipur");
  });
  test("creates boarding and drop-off stops for transport", async () => {
    expect((await submit("TRANSPORT", "Jaipur")).status).toBe(201);
    expect(createRoute.mock.calls[0][0].data.type).toBe("TRANSPORT");
    expect(createRoute.mock.calls[0][0].data.stops).toMatchObject({
      create: [{ name: "Delhi" }, { name: "Jaipur" }],
    });
  });
  test("creates one normal trip shared by selected branches", async () => {
    const result = await submit("TRANSPORT", "Jaipur", 20, undefined, null, ["branch-1", "branch-2"]);
    expect(result.status).toBe(201);
    expect(createTrip).toHaveBeenCalledTimes(1);
    expect(createTrip.mock.calls[0][0].data).toMatchObject({
      branchId: "branch-1",
      branchIds: ["branch-1", "branch-2"],
      tripCode: "TRP-TEST",
    });
  });
  test("creates a transport trip using its travel date without a departure time", async () => {
    expect((await submit("TRANSPORT", "Jaipur", 20, undefined, null)).status).toBe(201);
    expect(createTrip.mock.calls[0][0].data.departureTime).toBeNull();
    expect(createTrip.mock.calls[0][0].data.travelDate).toEqual(new Date("2099-06-01T00:00:00Z"));
  });
  test("saves extra transport stops between the route endpoints", async () => {
    const result = await submit("TRANSPORT", "Jaipur", 20, [
      { name: "Central bus stand", city: "Gurugram", pointType: "BOTH" },
    ]);
    expect(result.status).toBe(201);
    const stops = (createRoute.mock.calls[0][0].data.stops as { create: { name: string; sequence: number; points: { create: { pointType: string }[] } }[] }).create;
    expect(stops.map((stop) => [stop.name, stop.sequence, stop.points.create[0]?.pointType])).toEqual([
      ["Delhi", 1, "BOARDING"],
      ["Central bus stand", 2, "BOTH"],
      ["Jaipur", 3, "DROP_OFF"],
    ]);
  });
  test("creates a boarding and drop-off point with a saved-route stop", async () => {
    let status = 200;
    const response = { status(value: number) { status = value; return this; }, json() { return this; } } as Response;
    await createStopController({
      auth: { userId: "owner-1", role: "AGENCY_ADMIN", agencyId: "agency-1", roleScope: "AGENCY" },
      params: { routeId: "route-1" },
      body: { name: "Central bus stand", city: "Gurugram", pointType: "BOTH" },
    } as unknown as Request, response);
    expect(status).toBe(201);
    expect(createStop.mock.calls[0][0].data).toMatchObject({
      name: "Central bus stand", city: "Gurugram", sequence: 3,
      points: { create: [{ pointType: "BOTH" }] },
    });
  });
  test("requires both city and stop name", async () => {
    for (const body of [{ name: "Central bus stand", city: "  " }, { name: "  ", city: "Gurugram" }]) {
      let status = 200;
      const response = { status(value: number) { status = value; return this; }, json() { return this; } } as Response;
      await createStopController({
        auth: { userId: "owner-1", role: "AGENCY_ADMIN", agencyId: "agency-1", roleScope: "AGENCY" },
        params: { routeId: "route-1" },
        body,
      } as unknown as Request, response);
      expect(status).toBe(400);
    }
    expect(createStop).not.toHaveBeenCalled();
  });
});
