import { beforeEach, describe, expect, mock, test } from "bun:test";

type Row = Record<string, any>;
const operators: Row[] = [];
let createdBus: Row | null = null;
let createdDriver: Row | null = null;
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
    findFirst: async ({ where }: Row) => where.agencyId === "agency-a" && where.code.equals.toLowerCase() === "main" ? { id: "branch-a", agencyId: "agency-a", code: "MAIN", status: "ACTIVE" } : null,
    findUnique: async ({ where }: Row) =>
      where.id === "branch-a"
        ? { id: "branch-a", agencyId: "agency-a", status: "ACTIVE" }
        : null,
  },
  bus: {
    findFirst: async () => null,
    findUnique: async ({ where }: Row) => where.id === "bus-a" ? { id: "bus-a", agencyId: "agency-a", branchId: "branch-a", branchIds: ["branch-a"], totalSeats: 40, busNumber: "GJ-01", operatorId: null, deletedAt: null } : null,
    create: async ({ data }: Row) => {
      createdBus = data;
      return data;
    },
    groupBy: async () => [],
  },
  driver: {
    findFirst: async () => null,
    findUnique: async ({ where }: Row) => where.id === "driver-a" ? { id: "driver-a", agencyId: "agency-a", branchId: "branch-a", branchIds: ["branch-a"], operatorId: null, deletedAt: null } : null,
    create: async ({ data }: Row) => { createdDriver = data; return data; },
    groupBy: async () => [],
  },
};

mock.module("../src/config/prisma.js", () => ({ prisma: prismaMock }));
mock.module("../src/services/stage4.service.js", () => ({ audit: async () => undefined }));
mock.module("../src/services/activity-notifications.service.js", () => ({ notifyAgencyActivity: async () => undefined }));

const { createBus, createDriver, updateBus, updateDriver, createOperator, listOperators } = await import(
  "../src/services/transport.service.js"
);
const { importRows } = await import("../src/services/bulk-data.service.js");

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
  createdDriver = null;
});

describe("operator records", () => {
  test("creates and lists an operator before it has any buses", async () => {
    const operator = await createOperator(context, { name: "Digol Tours", contactPhone: "5551234567" });
    const page = await listOperators(context, { page: 1, limit: 20 });

    expect(operator.name).toBe("Digol Tours");
    expect(page.data).toHaveLength(1);
    expect(page.data[0]).toMatchObject({
      id: operator.id,
      _count: { buses: 0, drivers: 0 },
      activeVehicles: 0,
      totalSeats: 0,
    });
  });

  test("prevents duplicate operator names regardless of letter case", async () => {
    await createOperator(context, { name: "Digol Tours", contactPhone: "5551234567" });

    await expect(
      createOperator(context, { name: "digol tours", contactPhone: "5551234567" }),
    ).rejects.toThrow("already exists");
  });

  test("reserves Self for agency-owned buses and drivers", async () => {
    await expect(createOperator(context, { name: "Self", contactPhone: "5551234567" })).rejects.toThrow("reserved");
    await createBus(context, { branchId: "branch-a", busNumber: "GJ-SELF", operatorName: "Self", busType: "SEATER", totalSeats: 40 });
    expect(createdBus?.operatorId).toBeNull();
    expect(operators).toHaveLength(0);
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

  test("creates a self driver without an operator", async () => {
    await createDriver(context, { branchId: "branch-a", firstName: "Asha", lastName: "Patel", phone: "1234567890", licenseNumber: "LIC-1" });
    expect(createdDriver).toMatchObject({ firstName: "Asha", agencyId: "agency-a" });
    expect(createdDriver?.operatorId).toBeUndefined();
  });

  test("rejects a driver operator from another agency", async () => {
    operators.push({ id: "foreign-operator", agencyId: "agency-b", name: "Other Fleet" });
    await expect(createDriver(context, { branchId: "branch-a", operatorId: "foreign-operator", firstName: "Asha", lastName: "Patel", phone: "1234567890", licenseNumber: "LIC-2" })).rejects.toThrow("this agency");
    expect(createdDriver).toBeNull();
  });

  test("rejects cross-agency operator reassignment for buses and drivers", async () => {
    operators.push({ id: "foreign-operator", agencyId: "agency-b", name: "Other Fleet" });
    await expect(updateBus(context, "bus-a", { operatorId: "foreign-operator" })).rejects.toThrow("this agency");
    await expect(updateDriver(context, "driver-a", { operatorId: "foreign-operator" })).rejects.toThrow("this agency");
  });

  test("bulk drivers resolve an existing operator and accept Self", async () => {
    operators.push({ id: "operator-a", agencyId: "agency-a", name: "Digol Tours" });
    const result = await importRows(context, "drivers", [
      { branchCode: "MAIN", firstName: "Asha", lastName: "Patel", phone: "1234567890", licenseNumber: "LIC-3", operatorName: "Digol Tours" },
    ], true);
    expect(result.valid).toBe(1);
    expect(createdDriver?.operatorId).toBe("operator-a");
    await importRows(context, "drivers", [
      { branchCode: "MAIN", firstName: "Raj", lastName: "Patel", phone: "1234567890", licenseNumber: "LIC-4", operatorName: "Self" },
    ], true);
    expect(createdDriver?.operatorId).toBeNull();
    const invalid = await importRows(context, "drivers", [
      { branchCode: "MAIN", firstName: "Asha", lastName: "Patel", phone: "1234567890", licenseNumber: "LIC-5", operatorName: "Unknown" },
    ], false);
    expect(invalid.invalid).toBe(1);
    expect(invalid.results[0].message).toContain("was not found");
  });

  test("bulk buses accept Self and reject unknown operators", async () => {
    const row = { branchCode: "MAIN", registrationNumber: "GJ01AB1234", busNumber: "BUS-1", busType: "SEATER", totalSeats: "40" };
    const imported = await importRows(context, "buses", [{ ...row, operatorName: "Self" }], true);
    expect(imported.valid).toBe(1);
    expect(createdBus?.operatorId).toBeNull();
    const invalid = await importRows(context, "buses", [{ ...row, busNumber: "BUS-2", operatorName: "Unknown" }], false);
    expect(invalid.invalid).toBe(1);
    const missingColumn = await importRows(context, "buses", [row], false);
    expect(missingColumn.results[0].message).toContain("operatorName column");
  });
});
