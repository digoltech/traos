import { beforeEach, expect, mock, test } from "bun:test";

type Row = Record<string, unknown>;
const rows: Record<string, Row[]> = {};
const names = ["userDocument", "notification", "tripDraft", "role", "trip", "stop", "bus", "driver", "route", "operator", "user", "branch", "agency"];
const auditRows: Row[] = [];
const prisma: Record<string, unknown> = { auditLog: { create: async ({ data }: { data: Row }) => { auditRows.push(data); return data; } } };
for (const name of names) {
  rows[name] = [];
  prisma[name] = {
    findMany: async () => rows[name].filter((row) => !row.purgedAt),
    deleteMany: async ({ where }: { where: { id: string } }) => {
      if (name === "trip" && rows[name].find((row) => row.id === where.id)?.hasBooking)
        return { count: 0 };
      const before = rows[name].length;
      rows[name] = rows[name].filter((row) => row.id !== where.id);
      return { count: before - rows[name].length };
    },
    updateMany: async ({ where, data }: { where: { id: string }; data: Row }) => {
      const row = rows[name].find((candidate) => candidate.id === where.id && !candidate.purgedAt);
      if (!row) return { count: 0 };
      Object.assign(row, data);
      return { count: 1 };
    },
  };
}
mock.module("../src/config/prisma.js", () => ({ prisma }));
const { purgeExpiredSoftDeletes } = await import("../src/services/soft-delete-purge.service.js");

beforeEach(() => {
  for (const name of names) rows[name] = [];
  auditRows.length = 0;
});

test("purges an unreferenced document once", async () => {
  rows.userDocument.push({ id: "doc", user: { agencyId: "agency" } });
  expect(await purgeExpiredSoftDeletes()).toBe(1);
  expect(rows.userDocument).toHaveLength(0);
  expect(auditRows).toMatchObject([{ entityType: "UserDocument", entityId: "doc" }]);
  expect(await purgeExpiredSoftDeletes()).toBe(0);
});

test("keeps a minimal nonrestorable trip stub when booking history remains", async () => {
  rows.trip.push({ id: "trip", agencyId: "agency", tripCode: "PRIVATE", hasBooking: true });
  expect(await purgeExpiredSoftDeletes(new Date("2027-05-09T00:00:00Z"))).toBe(1);
  expect(rows.trip[0].tripCode).toBe("purged-trip");
  expect(rows.trip[0].purgedAt).toBeInstanceOf(Date);
  expect(await purgeExpiredSoftDeletes()).toBe(0);
  expect(auditRows).toHaveLength(1);
});
