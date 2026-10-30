import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { Prisma } from "@prisma/client";

const statements: Prisma.Sql[] = [];
let branchAgency = "agency-a";
let empty = false;
const prisma = {
  agency: {
    findUnique: async () => ({ id: "agency-a" }),
    findMany: async () => [],
  },
  branch: {
    findUnique: async () => ({ agencyId: branchAgency }),
    findMany: async () => [],
  },
  $queryRaw: async (query: Prisma.Sql) => {
    statements.push(query);
    if (query.sql.includes("SELECT to_jsonb(summary)"))
      return [
        {
          summary: {
            bookings: empty ? 0 : 2,
            confirmed: empty ? 0 : 1,
            cancellations: empty ? 0 : 1,
            trips: empty ? 0 : 1,
            sold: empty ? 0 : 2,
            capacity: empty ? 0 : 4,
            active: empty ? 0 : 1,
            inactive: 0,
            currencies: empty
              ? []
              : [
                  {
                    currency: "INR",
                    grossBooked: 150,
                    payments: 100,
                    refunds: 30,
                  },
                  {
                    currency: "USD",
                    grossBooked: 10,
                    payments: 10,
                    refunds: 0,
                  },
                ],
          },
          trend: empty
            ? []
            : [
                {
                  day: "2026-10-10",
                  currency: "INR",
                  bookings: 2,
                  payments: 100,
                  refunds: 30,
                  sold: 0,
                  capacity: 0,
                },
              ],
        },
      ];
    if (query.sql.includes("COUNT(*)::bigint AS total"))
      return [{ total: empty ? 0n : 1n }];
    if (empty) return [];
    return [
      {
        id: "agency-a",
        name: "Agency A",
        agencyName: null,
        branchName: null,
        status: "ACTIVE",
        bookings: 2,
        confirmed: 1,
        cancellations: 1,
        trips: 1,
        sold: 2,
        capacity: 4,
        total: 1n,
        currencies: [
          { currency: "INR", grossBooked: 150, payments: 100, refunds: 30 },
        ],
      },
    ];
  },
};
mock.module("../config/prisma.js", () => ({ prisma }));
const { getPlatformReport, getPlatformReportRows, csvCell, occupancyPercent } =
  await import("./platform-reports.service.js");
const filters = {
  section: "bookings" as const,
  from: "2026-10-01",
  to: "2026-10-14",
  timezone: "Asia/Kolkata",
  agencyId: "agency-a",
  branchId: "branch-a",
  page: 1,
  limit: 20,
};

beforeEach(() => {
  statements.length = 0;
  branchAgency = "agency-a";
  empty = false;
});

describe("platform reports", () => {
  test("keeps currencies separate, subtracts refunds, and computes occupancy", async () => {
    const result = await getPlatformReport(filters);
    expect(result.summary.currencies).toEqual([
      {
        currency: "INR",
        grossBooked: 150,
        payments: 100,
        refunds: 30,
        netCollections: 70,
      },
      {
        currency: "USD",
        grossBooked: 10,
        payments: 10,
        refunds: 0,
        netCollections: 10,
      },
    ]);
    expect(result.summary.occupancyPercent).toBe(50);
    expect(result.rows[0]?.occupancyPercent).toBe(50);
    expect(result.meta.total).toBe(1);
    expect(statements).toHaveLength(3);
    expect(occupancyPercent(0, 0)).toBeNull();
  });

  test("rejects a branch from another agency before querying reports", async () => {
    branchAgency = "agency-b";
    await expect(getPlatformReport(filters)).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_SCOPE",
    });
    expect(statements).toHaveLength(0);
  });

  test("uses parameterized tenant and trip type filters with transport and tour occupancy", async () => {
    await getPlatformReport({
      ...filters,
      section: "occupancy",
      tripType: "TOUR",
    });
    const sql = statements.map((query) => query.sql).join(" ");
    const values = statements.flatMap((query) => query.values);
    expect(sql).toContain('"BookingPassenger"');
    expect(sql).toContain('"TripSeat"');
    expect(sql).toContain('LEFT JOIN "Bus"');
    expect(sql).toContain("t.status <> 'CANCELLED'");
    expect(sql).toContain("AT TIME ZONE 'UTC'");
    expect(values).toContain("agency-a");
    expect(values).toContain("branch-a");
    expect(values).toContain("TOUR");
  });

  test("CSV escapes formulas and quotes while preserving negative amounts", () => {
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell(-12.5)).toBe('"-12.5"');
    expect(csvCell("Normal, name")).toBe('"Normal, name"');
  });

  test("the export page uses the same rows without recomputing summary or trends", async () => {
    const report = await getPlatformReport(filters);
    statements.length = 0;
    const exportPage = await getPlatformReportRows(filters);
    expect(exportPage.rows).toEqual(report.rows);
    expect(exportPage.meta).toEqual(report.meta);
    expect(statements).toHaveLength(2);
  });

  test("later export pages reuse the validated scope and total", async () => {
    const page = await getPlatformReportRows(
      { ...filters, page: 2 },
      {
        validatedScope: true,
        knownTotal: 220,
      },
    );
    expect(page.meta.total).toBe(220);
    expect(statements).toHaveLength(1);
  });

  test("empty periods have zero totals and unavailable occupancy", async () => {
    empty = true;
    const report = await getPlatformReport(filters);
    expect(report.summary.bookings).toBe(0);
    expect(report.summary.occupancyPercent).toBeNull();
    expect(report.rows).toEqual([]);
    expect(report.meta.total).toBe(0);
  });
});
