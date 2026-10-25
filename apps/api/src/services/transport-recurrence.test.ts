import { describe, expect, test } from "bun:test";
import {
  createTrip,
  recurrenceDates,
  itineraryRows,
  listBuses,
  listDrivers,
  listTrips,
  scopedListBranch,
} from "./transport.service.js";

describe("transport list branch scope", () => {
  const branchUser = {
    role: "AGENT",
    agencyId: "agency-1",
    branchId: "branch-1",
    roleScope: "BRANCH",
  } as Parameters<typeof scopedListBranch>[0];
  const branchAdmin = { ...branchUser, role: "BRANCH_ADMIN" } as Parameters<
    typeof scopedListBranch
  >[0];
  const customBranchRole = {
    ...branchUser,
    role: "CUSTOM",
    roleScope: "BRANCH",
  } as Parameters<typeof scopedListBranch>[0];
  const owner = {
    ...branchUser,
    role: "AGENCY_ADMIN",
    roleScope: "AGENCY",
  } as Parameters<typeof scopedListBranch>[0];

  test("keeps branch-scoped lists in the caller's branch", () => {
    expect(scopedListBranch(branchUser)).toBe("branch-1");
    expect(scopedListBranch(branchUser, "branch-1")).toBe("branch-1");
    expect(() => scopedListBranch(branchUser, "branch-2")).toThrow(
      "access to this branch",
    );
    expect(() => scopedListBranch(branchAdmin, "branch-2")).toThrow(
      "access to this branch",
    );
    expect(() => scopedListBranch(customBranchRole, "branch-2")).toThrow(
      "access to this branch",
    );
  });

  test("lets agency owners filter their agency's lists by branch", () => {
    expect(scopedListBranch(owner)).toBeUndefined();
    expect(scopedListBranch(owner, "branch-2")).toBe("branch-2");
  });

  for (const [name, list] of [
    ["buses", listBuses],
    ["drivers", listDrivers],
    ["trips", listTrips],
  ] as const) {
    test(`${name} list rejects a foreign branch filter for every branch-scoped role`, async () => {
      for (const actor of [branchUser, branchAdmin, customBranchRole]) {
        await expect(
          list(actor, { branchId: "branch-2" }),
        ).rejects.toMatchObject({
          statusCode: 403,
          code: "FORBIDDEN",
        });
      }
    });
  }
});

describe("recurrenceDates", () => {
  test("returns selected weekdays inclusive of the date range", () => {
    expect(
      recurrenceDates("2026-09-28", "2026-10-05", [1, 3]).map((date) =>
        date.toISOString().slice(0, 10),
      ),
    ).toEqual(["2026-09-28", "2026-09-30", "2026-10-05"]);
  });

  test("supports leap days and a one day range", () => {
    expect(
      recurrenceDates("2028-02-29", "2028-02-29", [2]).map((date) =>
        date.toISOString().slice(0, 10),
      ),
    ).toEqual(["2028-02-29"]);
  });

  test("rejects inverted ranges and dates beyond a year", () => {
    expect(() => recurrenceDates("2026-10-01", "2026-09-30", [1])).toThrow(
      "date range",
    );
    expect(() => recurrenceDates("2026-01-01", "2027-01-02", [1])).toThrow(
      "one year",
    );
  });

  test("rejects a range with no selected weekday", () => {
    expect(() => recurrenceDates("2026-09-28", "2026-09-29", [4])).toThrow(
      "No selected weekdays",
    );
  });
});

describe("tour itinerary", () => {
  const departure = new Date("2099-06-01T04:00:00Z");
  const arrival = new Date("2099-06-04T14:00:00Z");
  test("accepts stops while the final arrival is not set", () => {
    expect(
      itineraryRows(
        [
          {
            place: "Jaipur",
            arrivalTime: "2099-06-01T10:00:00Z",
            departureTime: "2099-06-02T10:00:00Z",
          },
        ],
        departure,
        null,
      ),
    ).toHaveLength(1);
  });
  test("accepts optional and multi-day ordered stops", () => {
    expect(itineraryRows([], departure, arrival)).toEqual([]);
    const rows = itineraryRows(
      [
        {
          place: " Jaipur ",
          arrivalTime: "2099-06-01T10:00:00Z",
          departureTime: "2099-06-02T10:00:00Z",
          notes: " Overnight ",
        },
        {
          place: "Udaipur",
          arrivalTime: "2099-06-02T15:00:00Z",
          departureTime: "2099-06-04T08:00:00Z",
        },
      ],
      departure,
      arrival,
    );
    expect(rows.map((row) => [row.sequence, row.place, row.notes])).toEqual([
      [1, "Jaipur", "Overnight"],
      [2, "Udaipur", null],
    ]);
  });
  test("rejects overlapping and out-of-range stop times", () => {
    expect(() =>
      itineraryRows(
        [
          {
            place: "A",
            arrivalTime: "2099-05-31T10:00:00Z",
            departureTime: "2099-06-01T10:00:00Z",
          },
        ],
        departure,
        arrival,
      ),
    ).toThrow("ordered times");
    expect(() =>
      itineraryRows(
        [
          {
            place: "A",
            arrivalTime: "2099-06-01T10:00:00Z",
            departureTime: "2099-06-05T10:00:00Z",
          },
        ],
        departure,
        arrival,
      ),
    ).toThrow("ordered times");
    expect(() =>
      itineraryRows(
        [
          {
            place: "A",
            arrivalTime: "2099-06-01T10:00:00Z",
            departureTime: "2099-06-02T10:00:00Z",
          },
          {
            place: "B",
            arrivalTime: "2099-06-02T09:00:00Z",
            departureTime: "2099-06-03T10:00:00Z",
          },
        ],
        departure,
        arrival,
      ),
    ).toThrow("stop 2");
  });
});

test("staff without route permissions cannot create a shared route inside trip setup", async () => {
  const agent = {
    role: "AGENT",
    agencyId: "agency-1",
    branchId: "branch-1",
  } as Parameters<typeof createTrip>[0];
  await expect(
    createTrip(agent, {
      branchId: "branch-1",
      newRoute: {
        name: "Delhi to Jaipur",
        code: "DJ",
        source: "Delhi",
        destination: "Jaipur",
      },
      tripCode: "T1",
      travelDate: "2099-06-01T00:00:00Z",
      departureTime: "2099-06-01T04:00:00Z",
      arrivalTime: "2099-06-02T04:00:00Z",
    }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
});
