import { describe, expect, test } from "bun:test";
import { allocate, commissionTarget, dateBoundary, eligibleBase, payoutPlan } from "./commission-calculations.js";

describe("commission settlement calculations", () => {
  test("allocates every paise without exceeding the total", () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(101, [2, 3, 5])).toEqual([20, 30, 51]);
    expect(allocate(0, [2, 3])).toEqual([0, 0]);
    expect(allocate(50, [0, 0])).toEqual([0, 0]);
  });

  test("rounds percentage and manual commission to paise", () => {
    expect(commissionTarget(10101, "PERCENTAGE", 2.5)).toBe(253);
    expect(commissionTarget(10101, "AMOUNT", 12.34)).toBe(1234);
  });

  test("caps cancelled sales at the retained fee, including unpaid bookings", () => {
    expect(eligibleBase(10000, 900, 0, false, 0)).toBe(9100);
    expect(eligibleBase(10000, 900, 0, true, 2000)).toBe(2000);
    expect(eligibleBase(10000, 900, 0, true, 0)).toBe(0);
    expect(eligibleBase(10000, 900, 9500, true, 2000)).toBe(0);
  });

  test("does not use another branch's balance to pay an exhausted branch", () => {
    const rows = [
      { branchId: "a", target: 1000, earned: 1000, paid: 0 },
      { branchId: "b", target: 1000, earned: 1000, paid: 0 },
    ];
    const plan = payoutPlan(rows, 1000, new Map([["a", 0], ["b", 1000]]), 1000);
    expect(plan.available).toBe(1000);
    expect(plan.perBooking).toEqual([0, 1000]);
    expect(() => payoutPlan(rows, 1000, new Map([["a", 0], ["b", 1000]]), 1001)).toThrow();
  });

  test("supports partial payouts and carries cancellation debt forward", () => {
    const initial = [{ branchId: "a", target: 1000, earned: 500, paid: 0 }];
    expect(payoutPlan(initial, 500, new Map([["a", 500]]), 400)).toEqual({ available: 1000, perBooking: [400] });
    expect(payoutPlan([{ branchId: "a", target: 1000, earned: 1000, paid: 400 }], 600, new Map([["a", 600]])).available).toBe(600);
    expect(payoutPlan([{ branchId: "a", target: 200, earned: 200, paid: 600 }], -400, new Map([["a", -400]])).available).toBe(0);
  });

  test("uses local calendar boundaries including daylight saving transitions", () => {
    expect(dateBoundary("2026-11-21", "Asia/Kolkata").toISOString()).toBe("2026-11-20T18:30:00.000Z");
    expect(dateBoundary("2026-11-21", "Asia/Kolkata", true).toISOString()).toBe("2026-11-21T18:30:00.000Z");
    expect(dateBoundary("2026-03-08", "America/New_York").toISOString()).toBe("2026-03-08T05:00:00.000Z");
    expect(dateBoundary("2026-03-08", "America/New_York", true).toISOString()).toBe("2026-03-09T04:00:00.000Z");
  });
});
