// Run separately: this fixture intentionally replaces the database client.
import { beforeEach, describe, expect, mock, test } from "bun:test";
import { Prisma } from "@prisma/client";
const profiles: Record<string, unknown>[] = [];
const events: Record<string, unknown>[] = [];
let tripWhere: Record<string, unknown> | undefined;
const db: any = {
  trip: {
    findFirst: async ({ where }: any) => {
      tripWhere = where;
      return where.id === "own-trip" &&
        where.agencyId === "agency-a" &&
        (!where.branchId || where.branchId === "branch-a")
        ? { branchId: "branch-a" }
        : null;
    },
  },
  customer: {
    create: async ({ data }: any) => {
      if (
        profiles.some(
          (row) =>
            row.agencyId === data.agencyId &&
            row.firstName === data.firstName &&
            row.lastName === data.lastName &&
            row.phone === data.phone,
        )
      )
        throw new Prisma.PrismaClientKnownRequestError("Duplicate", {
          code: "P2002",
          clientVersion: "test",
        });
      const row = { id: "customer-id", ...data };
      profiles.push(row);
      return row;
    },
  },
  auditLog: {
    create: async ({ data }: any) => {
      events.push(data);
      return data;
    },
  },
  $transaction: async (callback: any) => callback(db),
};
mock.module("../src/config/prisma.js", () => ({ prisma: db }));
const { createCustomer, customerInput, listCustomers } =
  await import("../src/services/customer.service.js");
const context: any = {
  userId: "owner",
  role: "AGENCY_ADMIN",
  agencyId: "agency-a",
  branchId: "branch-a",
  permissions: ["booking:create", "trip:read"],
};
const input = {
  firstName: "Aarav",
  lastName: "Shah",
  phone: "+91 9876543210",
  leadSource: "REFERRAL",
  leadDetails: "Returning passenger",
};
beforeEach(() => {
  profiles.length = 0;
  events.length = 0;
  tripWhere = undefined;
});
describe("customer creation", () => {
  test("duplicate contacts return a clear conflict without creating a second profile", async () => {
    await createCustomer(context, input);
    await expect(createCustomer(context, input)).rejects.toThrow(
      "already exists",
    );
    expect(profiles).toHaveLength(1);
    expect(events).toHaveLength(1);
  });
  test("linking a trip requires trip read permission", async () => {
    await expect(
      createCustomer(
        { ...context, permissions: ["booking:create"] },
        { ...input, tripId: "own-trip" },
      ),
    ).rejects.toThrow("permission");
    expect(profiles).toHaveLength(0);
  });
  test("stores an enquiry without a trip or booking and records its tenant-scoped audit event", async () => {
    const row = await createCustomer(context, input);
    expect(row.tripId).toBeNull();
    expect(row.agencyId).toBe("agency-a");
    expect(row.leadSource).toBe("REFERRAL");
    expect(events[0]).toMatchObject({
      agencyId: "agency-a",
      branchId: "branch-a",
      actorId: "owner",
      action: "CUSTOMER_CREATED",
    });
  });
  test("validates required contacts and lead source before writing", async () => {
    for (const overrides of [
      { phone: "abc" },
      { firstName: " " },
      { leadSource: "" },
      { leadSource: "FORGED" },
      { email: "bad-email" },
    ]) {
      expect(customerInput.safeParse({ ...input, ...overrides }).success).toBe(
        false,
      );
    }
    expect(profiles).toHaveLength(0);
  });
  test("accepts an optional trip only within the actor's agency and branch", async () => {
    await createCustomer(
      { ...context, role: "BRANCH_ADMIN", roleScope: "BRANCH" },
      { ...input, tripId: "own-trip" },
    );
    expect(tripWhere).toMatchObject({
      agencyId: "agency-a",
      OR: [{ branchId: "branch-a" }, { branchIds: { has: "branch-a" } }],
    });
    expect(profiles[0].tripId).toBe("own-trip");
  });
  test("rejects foreign trips and missing tenant context without creating a profile", async () => {
    await expect(
      createCustomer(context, { ...input, tripId: "foreign-trip" }),
    ).rejects.toThrow("not available");
    await expect(
      createCustomer({ ...context, agencyId: null }, input),
    ).rejects.toThrow("agency");
    expect(profiles).toHaveLength(0);
    expect(events).toHaveLength(0);
  });
});

describe("customer list pagination", () => {
  test("uses one aggregate query for a populated page and keeps total metadata", async () => {
    const statements: string[] = [];
    const queryDb = {
      $queryRaw: async (query: Prisma.Sql) => {
        statements.push(query.sql);
        return [{ id: "customer-1", firstName: "Aarav", __total: 42n }];
      },
    };
    const result = await listCustomers(
      context,
      { page: 1, limit: 20 },
      queryDb as any,
    );
    expect(statements).toHaveLength(1);
    expect(result.data[0]).toEqual({ id: "customer-1", firstName: "Aarav" });
    expect(result.meta.total).toBe(42);
  });

  test("counts separately when the requested page is empty", async () => {
    const statements: string[] = [];
    const queryDb = {
      $queryRaw: async (query: Prisma.Sql) => {
        statements.push(query.sql);
        return statements.length === 1 ? [] : [{ total: 42n }];
      },
    };
    const result = await listCustomers(
      context,
      { page: 9, limit: 20 },
      queryDb as any,
    );
    expect(statements).toHaveLength(2);
    expect(result.data).toEqual([]);
    expect(result.meta.total).toBe(42);
  });
});
