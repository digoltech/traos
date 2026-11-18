import { beforeEach, expect, mock, test } from "bun:test";

process.env.JWT_SECRET ||= "route-endpoint-test-secret-at-least-32-characters";

type Row = {
  id: string;
  routeId: string;
  name: string;
  city: string | null;
  category: string;
  sequence: number;
  status: string;
  deletedAt: null;
  points: { pointType: string; status: string }[];
};
const rows: Row[] = [];
const route = { id: "route-1", agencyId: "agency-1", type: "TRANSPORT", source: "Delhi", destination: "Jaipur", deletedAt: null };
const sorted = () => [...rows].sort((left, right) => left.sequence - right.sequence);
const tx = {
  $queryRaw: async () => [],
  route: { findUniqueOrThrow: async () => route },
  stop: {
    findMany: async () => sorted(),
    create: async ({ data }: { data: { routeId: string; name: string; city: string; category: string; sequence: number; points: { create: { pointType: string }[] } } }) => {
      const row: Row = { id: `stop-${rows.length + 1}`, routeId: data.routeId, name: data.name, city: data.city, category: data.category, sequence: data.sequence, status: "ACTIVE", deletedAt: null, points: data.points.create.map((point) => ({ ...point, status: "ACTIVE" })) };
      rows.push(row);
      return row;
    },
    update: async ({ where, data }: { where: { id: string }; data: { sequence: number } }) => {
      const row = rows.find((item) => item.id === where.id)!;
      row.sequence = data.sequence;
      return row;
    },
  },
  boardingPoint: { upsert: async ({ where, create }: { where: { stopId_pointType: { stopId: string; pointType: string } }; create: { pointType: string } }) => {
    const row = rows.find((item) => item.id === where.stopId_pointType.stopId)!;
    const point = row.points.find((item) => item.pointType === create.pointType);
    if (point) point.status = "ACTIVE";
    else row.points.push({ pointType: create.pointType, status: "ACTIVE" });
    return {};
  } },
};
mock.module("../src/config/prisma.js", () => ({
  prisma: {
    route: { findUnique: async () => ({ ...route, stops: sorted() }) },
    $transaction: async (work: (client: typeof tx) => Promise<unknown>) => work(tx),
  },
}));
mock.module("../src/services/stage4.service.js", () => ({ audit: async () => {} }));
const { ensureRouteEndpointStops } = await import("../src/services/transport.service.js");

beforeEach(() => { rows.length = 0; });

test("initializes selected route endpoints once in travel order", async () => {
  const context = { userId: "agent-1", role: "AGENCY_ADMIN", agencyId: "agency-1", roleScope: "AGENCY", permissions: ["trip:create"] } as Parameters<typeof ensureRouteEndpointStops>[0];
  await ensureRouteEndpointStops(context, route.id);
  await ensureRouteEndpointStops(context, route.id);
  expect(sorted().map((stop) => [stop.name, stop.sequence, stop.points[0].pointType])).toEqual([
    ["Delhi", 1, "BOARDING"],
    ["Jaipur", 2, "DROP_OFF"],
  ]);
  expect(rows).toHaveLength(2);
});

test("reuses a matching source stop and keeps intermediate stops between endpoints", async () => {
  rows.push(
    { id: "stop-1", routeId: route.id, name: "Delhi", city: "Delhi", category: "STOP", sequence: 1, status: "ACTIVE", deletedAt: null, points: [] },
    { id: "stop-2", routeId: route.id, name: "Central bus stand", city: "Gurugram", category: "STOP", sequence: 2, status: "ACTIVE", deletedAt: null, points: [] },
  );
  const context = { userId: "agent-1", role: "AGENCY_ADMIN", agencyId: "agency-1", roleScope: "AGENCY", permissions: ["trip:create"] } as Parameters<typeof ensureRouteEndpointStops>[0];
  await ensureRouteEndpointStops(context, route.id);
  expect(sorted().map((stop) => [stop.name, stop.points[0]?.pointType])).toEqual([
    ["Delhi", "BOARDING"], ["Central bus stand", undefined], ["Jaipur", "DROP_OFF"],
  ]);
  expect(rows).toHaveLength(3);
});
