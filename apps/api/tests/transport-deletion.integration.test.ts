// Run separately: the fixture substitutes Prisma and rolls back failed operations.
import { beforeEach, describe, expect, mock, test } from "bun:test";
type Row = Record<string, any>;
const state: Record<string, Row[]> = {};
const models = [
  "agency",
  "branch",
  "bus",
  "operator",
  "driver",
  "route",
  "stop",
  "trip",
  "booking",
  "tripSeat",
  "tourHold",
  "tripItineraryStop",
  "customer",
  "boardingPoint",
  "busSeatLayout",
  "auditLog",
];
function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, value]) => {
    if (key === "OR") return value.some((item: Row) => matches(row, item));
    if (value && typeof value === "object" && !(value instanceof Date)) {
      if ("in" in value) return value.in.includes(row[key]);
      if ("gt" in value) return row[key] > value.gt;
      if ("not" in value) return (row[key] ?? null) !== value.not;
      return matches(row[key] ?? {}, value);
    }
    if (value === null) return (row[key] ?? null) === null;
    return row[key] === value;
  });
}
const db: any = {};
for (const model of models) {
  state[model] = [];
  db[model] = {
    findUnique: async ({ where }: Row) => structuredClone(state[model].find((row) => matches(row, where)) ?? null),
    findUniqueOrThrow: async ({ where }: Row) => structuredClone(state[model].find((row) => matches(row, where))!),
    findFirst: async ({ where }: Row) =>
      structuredClone(state[model].find((row) => matches(row, where)) ?? null),
    findMany: async ({ where }: Row) =>
      structuredClone(
        state[model]
          .filter((row) => matches(row, where))
          .sort((a, b) => a.id.localeCompare(b.id)),
      ),
    count: async ({ where }: Row) =>
      state[model].filter((row) => matches(row, where)).length,
    update: async ({ where, data }: Row) => {
      const row = state[model].find((row) => matches(row, where));
      Object.assign(row!, data);
      return row;
    },
    updateMany: async ({ where, data }: Row) => {
      const rows = state[model].filter((row) => matches(row, where));
      rows.forEach((row) => Object.assign(row, data));
      return { count: rows.length };
    },
    delete: async ({ where }: Row) => {
      const row = state[model].find((row) => matches(row, where));
      state[model] = state[model].filter((row) => !matches(row, where));
      return row;
    },
    deleteMany: async ({ where }: Row) => {
      const before = state[model].length;
      state[model] = state[model].filter((row) => !matches(row, where));
      return { count: before - state[model].length };
    },
    create: async ({ data }: Row) => {
      state[model].push(data);
      return data;
    },
  };
}
db.$transaction = async (action: any) => {
  const before = structuredClone(state);
  try {
    return await action(db);
  } catch (error) {
    for (const model of models) state[model] = before[model];
    throw error;
  }
};
mock.module("../src/config/prisma.js", () => ({ prisma: db }));
const { previewTransportDeletion, deleteTransportRecord, restoreTransportRecord } =
  await import("../src/services/transport-deletion.service.js");
const context: any = {
  userId: "owner",
  role: "AGENCY_ADMIN",
  agencyId: "a",
  branchId: "b",
  permissions: [
    "bus:delete",
    "driver:delete",
    "route:delete",
    "stop:delete",
    "trip:cancel",
  ],
};
beforeEach(() => {
  for (const model of models) state[model] = [];
  state.agency.push({ id: "a" });
  state.branch.push({ id: "b", agencyId: "a" });
  state.route.push({ id: "route", agencyId: "a", name: "Route", status: "ACTIVE" });
  state.bus.push({
    id: "bus",
    agencyId: "a",
    branchId: "b",
    busNumber: "A-01",
    operatorName: "Operator",
    operatorId: "operator",
    status: "ACTIVE",
    updatedAt: new Date("2026-01-01"),
  });
  state.operator.push({
    id: "operator",
    agencyId: "a",
    name: "Operator",
    updatedAt: new Date("2026-01-01"),
  });
  state.trip.push({
    id: "trip",
    agencyId: "a",
    branchId: "b",
    busId: "bus",
    routeId: "route",
    tripCode: "T-01",
    status: "SCHEDULED",
    updatedAt: new Date("2026-01-01"),
  });
});
describe("transport deletion with reviewed impact", () => {
  test("driver deletion retains restorable linked trips and buses", async () => {
    state.driver.push({
      id: "driver",
      agencyId: "a",
      branchId: "b",
      firstName: "Aarav",
      lastName: "Shah",
      status: "ACTIVE",
      updatedAt: new Date("2026-01-01"),
    });
    state.trip[0].driverId = "driver";
    const plan = await previewTransportDeletion(context, "drivers", "driver");
    await deleteTransportRecord(context, "drivers", "driver", {
      version: plan.version,
      acknowledged: true,
    });
    expect(state.driver[0].deletedAt).toBeInstanceOf(Date);
    expect(state.trip[0].deletionGroupId).toBe(state.driver[0].deletionGroupId);
    expect(state.bus).toHaveLength(1);
  });
  test("route preview includes its stops and boarding points", async () => {
    state.route[0].name = "Agency route";
    state.route[0].updatedAt = new Date("2026-01-01");
    state.stop.push({
      id: "stop",
      routeId: "route",
      updatedAt: new Date("2026-01-01"),
    });
    state.boardingPoint.push({ id: "point", stopId: "stop" });
    const plan = await previewTransportDeletion(context, "routes", "route");
    expect(
      plan.associations.find((item) => item.label === "Route stops")?.count,
    ).toBe(1);
    expect(
      plan.associations.find(
        (item) => item.label === "Boarding and drop-off points",
      )?.count,
    ).toBe(1);
    await deleteTransportRecord(context, "routes", "route", {
      version: plan.version,
      acknowledged: true,
    });
    expect(state.route[0].deletedAt).toBeInstanceOf(Date);
    expect(state.stop[0].deletedAt).toBeInstanceOf(Date);
    expect(state.trip[0].deletedAt).toBeInstanceOf(Date);
    expect(state.bus).toHaveLength(1);
  });
  test("stops referenced by boarding bookings remain restorable without deleting the booking", async () => {
    state.stop.push({
      id: "stop",
      routeId: "route",
      route: { agencyId: "a" },
      name: "Boarding stop",
      status: "ACTIVE",
      updatedAt: new Date("2026-01-01"),
    });
    state.booking.push({ id: "booking", boardingStopId: "stop" });
    const plan = await previewTransportDeletion(context, "stops", "stop");
    expect(plan.mode).toBe("delete");
    await deleteTransportRecord(context, "stops", "stop", {
      version: plan.version,
      acknowledged: true,
    });
    expect(state.stop[0].deletedAt).toBeInstanceOf(Date);
    expect(state.booking).toHaveLength(1);
  });
  test("requires explicit acknowledgement and a current preview", async () => {
    await expect(
      deleteTransportRecord(context, "buses", "bus", {
        version: "",
        acknowledged: false,
      }),
    ).rejects.toThrow("confirm");
    await expect(
      deleteTransportRecord(context, "buses", "bus", {
        version: "outdated",
        acknowledged: true,
      }),
    ).rejects.toThrow("changed");
    expect(state.bus).toHaveLength(1);
    expect(state.trip).toHaveLength(1);
  });
  test("soft deletes an unbooked vehicle and linked trips without detaching customer interest", async () => {
    state.customer.push({
      id: "customer",
      agencyId: "a",
      tripId: "trip",
      updatedAt: new Date("2026-01-01"),
    });
    const plan = await previewTransportDeletion(context, "buses", "bus");
    expect(plan.mode).toBe("delete");
    expect(plan.associations).toContainEqual({
      label: "Linked trips",
      count: 1,
      effect: "Soft deleted",
    });
    const result = await deleteTransportRecord(context, "buses", "bus", {
      version: plan.version,
      acknowledged: true,
    });
    expect(result.deleted).toBe(true);
    expect(state.bus[0].deletedAt).toBeInstanceOf(Date);
    expect(state.trip[0].deletedAt).toBeInstanceOf(Date);
    expect(state.customer[0].tripId).toBe("trip");
    expect(state.auditLog).toHaveLength(1);
  });
  test("never erases booking history when the vehicle is soft deleted", async () => {
    state.trip[0].status = "COMPLETED";
    state.booking.push({ id: "booking", tripId: "trip", status: "CONFIRMED" });
    const plan = await previewTransportDeletion(context, "buses", "bus");
    expect(plan.mode).toBe("delete");
    const result = await deleteTransportRecord(context, "buses", "bus", {
      version: plan.version,
      acknowledged: true,
    });
    expect(result.deleted).toBe(true);
    expect(state.bus[0].deletedAt).toBeInstanceOf(Date);
    expect(state.trip).toHaveLength(1);
    expect(state.booking).toHaveLength(1);
  });
  test("new bookings after preview require a new confirmation", async () => {
    const plan = await previewTransportDeletion(context, "buses", "bus");
    state.booking.push({ id: "new-booking", tripId: "trip", status: "CONFIRMED" });
    await expect(
      deleteTransportRecord(context, "buses", "bus", {
        version: plan.version,
        acknowledged: true,
      }),
    ).rejects.toThrow("changed");
    expect(state.bus[0].status).toBe("ACTIVE");
    expect(state.booking).toHaveLength(1);
  });
  test("active holds and confirmed bookings on scheduled trips block deletion", async () => {
    state.tourHold.push({
      id: "hold",
      tripId: "trip",
      expiresAt: new Date(Date.now() + 60000),
    });
    let plan = await previewTransportDeletion(context, "trips", "trip");
    expect(plan.mode).toBe("blocked");
    await expect(
      deleteTransportRecord(context, "trips", "trip", {
        version: plan.version,
        acknowledged: true,
      }),
    ).rejects.toThrow("unavailable");
    state.tourHold = [];
    state.booking.push({ id: "booking", tripId: "trip", status: "CONFIRMED" });
    plan = await previewTransportDeletion(context, "trips", "trip");
    expect(plan.mode).toBe("blocked");
    expect(state.trip).toHaveLength(1);
  });
  test("rejects cross-tenant, cross-branch, and unauthorized requests", async () => {
    await expect(
      previewTransportDeletion(
        { ...context, agencyId: "other" },
        "buses",
        "bus",
      ),
    ).rejects.toThrow("not found");
    await expect(
      previewTransportDeletion(
        {
          ...context,
          role: "BRANCH_ADMIN",
          roleScope: "BRANCH",
          branchId: "other",
        },
        "buses",
        "bus",
      ),
    ).rejects.toThrow("not found");
    await expect(
      previewTransportDeletion({ ...context, permissions: [] }, "buses", "bus"),
    ).rejects.toThrow("permission");
  });
  test("operator deletion removes its record and unassigns agency buses", async () => {
    state.bus.push({
      id: "foreign",
      agencyId: "foreign",
      branchId: "foreign",
      operatorName: "Operator",
      operatorId: "foreign-operator",
      updatedAt: new Date("2026-01-01"),
    });
    state.operator.push({
      id: "foreign-operator",
      agencyId: "foreign",
      name: "Operator",
      updatedAt: new Date("2026-01-01"),
    });
    const plan = await previewTransportDeletion(
      context,
      "operators",
      "operator",
    );
    expect(plan.associations[0].count).toBe(1);
    state.driver.push({ id: "operator-driver", agencyId: "a", branchId: "b", operatorId: "operator", updatedAt: new Date("2026-01-01") });
    const refreshedPlan = await previewTransportDeletion(context, "operators", "operator");
    expect(refreshedPlan.associations.find((item) => item.label === "Linked drivers")?.count).toBe(1);
    await deleteTransportRecord(context, "operators", "operator", {
      version: refreshedPlan.version,
      acknowledged: true,
    });
    expect(state.bus.find((row) => row.id === "bus")?.operatorName).toBeNull();
    expect(state.bus.find((row) => row.id === "bus")?.operatorId).toBeNull();
    expect(state.driver.find((row) => row.id === "operator-driver")?.operatorId).toBeNull();
    expect(state.bus.find((row) => row.id === "foreign")?.operatorName).toBe(
      "Operator",
    );
    expect(state.operator.map((row) => row.id)).toEqual(["operator", "foreign-operator"]);
    expect(state.operator[0].deletedAt).toBeInstanceOf(Date);
    expect(state.bus).toHaveLength(2);
    expect(state.trip).toHaveLength(1);
  });
  test("shared route deletion still requires the agency owner", async () => {
    await expect(
      previewTransportDeletion(
        { ...context, role: "BRANCH_ADMIN", roleScope: "BRANCH" },
        "routes",
        "route",
      ),
    ).rejects.toThrow("agency owners");
  });
  test("restores only operational children in the same deletion group", async () => {
    state.trip.push({ id: "independent", agencyId: "a", branchId: "b", routeId: "route",
      busId: "bus", tripCode: "T-02", status: "SCHEDULED", deletedAt: new Date(),
      purgeAt: new Date(Date.now() + 1000000), deletionGroupId: "other", purgedAt: null,
      updatedAt: new Date("2026-01-01") });
    const plan = await previewTransportDeletion(context, "buses", "bus");
    await deleteTransportRecord(context, "buses", "bus", { version: plan.version, acknowledged: true });
    expect(state.bus[0].deletedAt).toBeInstanceOf(Date);
    expect(state.trip[0].deletedAt).toBeInstanceOf(Date);
    await restoreTransportRecord(context, "buses", "bus");
    expect(state.bus[0].deletedAt).toBeNull();
    expect(state.trip[0].deletedAt).toBeNull();
    expect(state.trip[1].deletedAt).toBeInstanceOf(Date);
  });
  test("rejects restore after the retention deadline", async () => {
    const plan = await previewTransportDeletion(context, "buses", "bus");
    await deleteTransportRecord(context, "buses", "bus", { version: plan.version, acknowledged: true });
    state.bus[0].purgeAt = new Date(Date.now() - 1);
    await expect(restoreTransportRecord(context, "buses", "bus")).rejects.toThrow("expired");
    expect(state.bus[0].deletedAt).toBeInstanceOf(Date);
  });
});
