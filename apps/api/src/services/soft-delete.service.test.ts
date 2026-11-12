import { describe, expect, test } from "bun:test";
import { deletionData, purgeDeadline, visibilityWhere } from "./soft-delete.service.js";

describe("soft delete retention", () => {
  test("uses six calendar months and clamps end-of-month dates", () => {
    expect(purgeDeadline(new Date("2026-08-31T12:34:56.000Z")).toISOString())
      .toBe("2027-02-28T12:34:56.000Z");
    expect(purgeDeadline(new Date("2026-01-31T09:00:00.000Z")).toISOString())
      .toBe("2026-07-31T09:00:00.000Z");
  });
  test("creates one recoverable group and hides purged stubs from filters", () => {
    const deletion = deletionData(new Date("2026-11-09T00:00:00.000Z"), "group");
    expect(deletion.purgeAt.toISOString()).toBe("2027-05-09T00:00:00.000Z");
    expect(deletion.deletionGroupId).toBe("group");
    expect(visibilityWhere("deleted")).toMatchObject({ deletedAt: { not: null }, purgedAt: null, purgeAt: { gt: expect.any(Date) } });
  });
});
