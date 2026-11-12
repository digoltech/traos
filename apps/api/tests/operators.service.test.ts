import { beforeEach, describe, expect, mock, test } from "bun:test";

type Row = Record<string, any>;
const operators: Row[] = [];
let createdBus: Row | null = null;
const prismaMock = {
  operator: {
    findFirst: async ({ where }: Row) =>
      operators.find((row) =>
        (!where.id || row.id === where.id) &&
        (!where.agencyId || row.agencyId === where.agencyId) &&
        (!where.name || row.name.toLowerCase() === where.name.equals.toLowerCase()),
      ) ?? null,
    findUnique: async ({ where }: Row) =>
      operators.find((row) => row.id === where.id) ?? null,
    create: async ({ data }: Row) => {
      const row = { id: `operator-${operators.length + 1}`, ...data };
      operators.push(row);
      return row;
    },
    count: async ({ where }: Row) =>
      operators.filter((row) => row.agencyId === where.agencyId).length,
    findMany: async ({ where }: Row) =>
      operators.filter((row) => row.agencyId === where.agencyId),
  },
  branch: {
    findUnique: async ({ where }: Row) =>
      where.id === "branch-a"
        ? { id: "branch-a", agencyId: "agency-a", status: "ACTIVE" }
        : null,
  },
  bus: {
    create: async ({ data }: Row) => {
      createdBus = data;
      return data;
    },
    groupBy: async () => [],
  },
};

mock.module("../src/config/prisma.js", () => ({ prisma: prismaMock }));
mock.module("../src/services/stage4.service.js", () => ({ audit: async () => undefined }));
mock.module("../src/services/activity-notifications.service.js", () => ({ notifyAgencyActivity: async () => undefined }));

const { createBus, createOperator, listOperators } = await import(
  "../src/services/transport.service.js"
);

const context: any = {
  userId: "agency-owner",
  role: "AGENCY_ADMIN",
  agencyId: "agency-a",
  branchId: "branch-a",
  permissions: ["bus:read", "bus:create", "bus:update"],
};

beforeEach(() => {
  operators.length = 0;
  createdBus = null;
});

describe("operator records", () => {
  test("creates and lists an operator before it has any buses", async () => {
    const operator = await createOperator(context, { name: "Digol Tours" });
    const page = await listOperators(context, { page: 1, limit: 20 });

    expect(operator.name).toBe("Digol Tours");
    expect(page.data).toHaveLength(1);
    expect(page.data[0]).toMatchObject({
      id: operator.id,
      _count: { buses: 0 },
      activeVehicles: 0,
      totalSeats: 0,
    });
  });

  test("prevents duplicate operator names regardless of letter case", async () => {
    await createOperator(context, { name: "Digol Tours" });

    await expect(
      createOperator(context, { name: "digol tours" }),
    ).rejects.toThrow("already exists");
  });

  test("creates a bus without an operator", async () => {
    await createBus(context, { branchId: "branch-a", busNumber: "GJ-02", busType: "SEATER", totalSeats: 40 });
    expect(createdBus).toMatchObject({ busNumber: "GJ-02", operatorId: null, operatorName: null });
  });

  test("preserves an operator assigned by the calling workflow", async () => {
    operators.push({ id: "operator-a", agencyId: "agency-a", name: "Digol Tours" });
    await createBus(context, { branchId: "branch-a", busNumber: "GJ-03", operatorId: "operator-a", busType: "SEATER", totalSeats: 40 });
    expect(createdBus).toMatchObject({ operatorId: "operator-a", operatorName: "Digol Tours" });
  });

  test("rejects assigning a bus to an operator from another agency", async () => {
    operators.push({ id: "foreign-operator", agencyId: "agency-b", name: "Other Fleet" });

    await expect(
      createBus(context, {
        branchId: "branch-a",
        busNumber: "GJ-01",
        operatorId: "foreign-operator",
        busType: "SEATER",
        totalSeats: 40,
      }),
    ).rejects.toThrow("this agency");
    expect(createdBus).toBeNull();
  });
});
