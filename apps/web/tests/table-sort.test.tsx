import { describe, expect, test } from "bun:test";
import {
  compareSortValues,
  tableText,
  tableChildren,
} from "../src/ui/table-sort";
describe("dashboard table sorting", () => {
  test("sorts numbers numerically and text naturally", () => {
    expect([100, 2, 10].sort(compareSortValues)).toEqual([2, 10, 100]);
    expect(["Trip 10", "Trip 2"].sort(compareSortValues)).toEqual([
      "Trip 2",
      "Trip 10",
    ]);
  });
  test("uses actual dates and keeps equal values stable", () => {
    expect(
      compareSortValues(new Date("2026-10-01"), new Date("2026-02-01")),
    ).toBeGreaterThan(0);
    expect(compareSortValues("Customer", "customer")).toBe(0);
  });
  test("extracts nested rendered values without comparing React objects", () => {
    expect(
      tableText(
        <>
          <strong>Aarav</strong>
          <span>Shah</span>
        </>,
      ),
    ).toBe("Aarav Shah");
    expect(tableText(<time dateTime="2026-10-26T06:30:00Z">26 Oct</time>)).toBe(
      "2026-10-26T06:30:00Z",
    );
    expect(
      tableChildren(
        <>
          <td>A</td>
          <td>B</td>
        </>,
      ),
    ).toHaveLength(2);
  });
});
