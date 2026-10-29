import { describe, expect, test } from "bun:test";
import { buildTourRepeatDates } from "../src/features/transport/TourRepeatCalendar";

describe("tour repeat dates", () => {
  test("combines exact dates and weekdays once, including dates beyond the weekly range", () => {
    expect(buildTourRepeatDates("2026-10-29", "2026-11-05", [4], ["2026-10-30", "2026-11-05", "2026-12-12"]))
      .toEqual(["2026-10-29", "2026-10-30", "2026-11-05", "2026-12-12"]);
  });

  test("keeps exact dates when no weekdays are selected", () => {
    expect(buildTourRepeatDates("2026-10-29", "2026-11-25", [], ["2026-11-04", "2026-11-06", "2026-11-08"]))
      .toEqual(["2026-11-04", "2026-11-06", "2026-11-08"]);
  });

  test("excludes dates before the first tour and outside one year", () => {
    expect(buildTourRepeatDates("2026-10-29", "2026-11-01", [], ["2026-10-28", "2027-11-01"]))
      .toEqual([]);
  });
});
