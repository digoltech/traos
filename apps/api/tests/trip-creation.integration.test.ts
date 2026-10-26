// Run separately: this fixture substitutes database writes, keeping the real controller and service.
import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { Request, Response } from "express";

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
const tx = { route: { create: createRoute }, trip: { create: createTrip } };
mock.module("../src/config/prisma.js", () => ({
  prisma: {
    branch: {
      findUnique: async () => ({
        id: "branch-1",
        agencyId: "agency-1",
        status: "ACTIVE",
      }),
    },
    $transaction: async (work: (client: typeof tx) => Promise<unknown>) =>
      work(tx),
  },
}));
mock.module("../src/services/stage4.service.js", () => ({
  audit: async () => {},
}));
const { createTripController } =
  await import("../src/controllers/transport.controller.js");

async function submit(
  type: "TOUR" | "TRANSPORT",
  destination?: string,
  capacity: number | null | undefined = 20,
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
        type,
        capacity,
        newRoute: {
          name: "Rajasthan circuit",
          code: "DEL-TOUR",
          source: "Delhi",
          ...(destination === undefined ? {} : { destination }),
        },
        tripCode: "TRP-TEST",
        travelDate: "2099-06-01T00:00:00Z",
        departureTime: "2099-06-01T04:00:00Z",
        itinerary:
          type === "TOUR"
            ? [
                {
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
});

describe("trip creation destination", () => {
  test("allows a whole tour without traveller capacity", async () => {
    const result = await submit("TOUR", "", null);
    expect(result.status).toBe(201);
    expect(createTrip.mock.calls[0][0].data.capacity).toBeNull();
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
    expect(createRoute.mock.calls[0][0].data.stops).toMatchObject({
      create: [{ name: "Delhi" }, { name: "Jaipur" }],
    });
  });
});
