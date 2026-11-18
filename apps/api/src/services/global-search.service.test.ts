import { beforeEach, describe, expect, mock, test } from "bun:test";

const tripFindMany = mock(async (query: unknown) => {
  void query;
  return [] as Array<{
    id: string;
    tripCode: string;
    type: "TRANSPORT" | "TOUR";
    travelDate: Date;
    route: { source: string; destination: string; name: string };
  }>;
});

mock.module("../config/prisma.js", () => ({
  prisma: {
    trip: { findMany: tripFindMany },
  },
}));

const { searchWorkspace } = await import("./global-search.service.js");

const agent = {
  userId: "agent-1",
  email: "agent@example.test",
  firstName: "Agent",
  lastName: "One",
  role: "AGENT",
  agencyId: "agency-1",
  branchId: "branch-1",
  branchIds: ["branch-1", "branch-2"],
  permissions: ["trip:read"],
};

const trip = (id: string, tripCode: string) => ({
  id,
  tripCode,
  type: "TRANSPORT" as const,
  travelDate: new Date("2026-12-01T00:00:00.000Z"),
  route: { source: "Alpha City", destination: "Beta City", name: "Alpha to Beta" },
});

describe("workspace global search", () => {
  beforeEach(() => tripFindMany.mockReset());

  test("requires two characters before querying the database", async () => {
    expect(await searchWorkspace(agent, " a ")).toEqual([]);
    expect(tripFindMany).not.toHaveBeenCalled();
  });

  test("requires every query token and returns exact matches ahead of recent partial matches", async () => {
    tripFindMany.mockResolvedValue([
      trip("recent-partial", "ALPHA-2026-01"),
      trip("exact", "ALPHA BETA"),
    ]);

    const results = await searchWorkspace(agent, " Alpha   Beta ");

    expect(tripFindMany).toHaveBeenCalledTimes(1);
    const query = tripFindMany.mock.calls[0]?.[0] as {
      where: { AND?: unknown[]; agencyId: string; deletedAt: null };
    };
    expect(query.where.agencyId).toBe("agency-1");
    expect(query.where.deletedAt).toBeNull();
    expect(query.where.AND).toHaveLength(3);
    expect(query.where.AND?.[0]).toEqual({
      OR: [
        { branchId: { in: ["branch-1", "branch-2"] } },
        { branchIds: { hasSome: ["branch-1", "branch-2"] } },
      ],
    });
    expect(results[0]?.id).toBe("exact");
  });

  test("limits each category and the complete result set", async () => {
    tripFindMany.mockResolvedValue(
      Array.from({ length: 20 }, (_, index) => trip(`trip-${index}`, `Alpha ${index}`)),
    );

    const results = await searchWorkspace(agent, "Alpha");

    expect(results).toHaveLength(6);
    expect(tripFindMany.mock.calls[0]?.[0]).toMatchObject({ take: 20 });
  });
});
