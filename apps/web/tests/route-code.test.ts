import { describe, expect, test } from "bun:test";
import { generateRouteCode } from "../src/features/transport/route-code";

describe("automatic trip route codes", () => {
  test("waits for transport endpoints and updates with the locations", () => {
    expect(generateRouteCode("Delhi", "", false, [])).toBe("");
    expect(generateRouteCode("", "Jaipur", false, [])).toBe("");
    expect(generateRouteCode(" Delhi ", "Jaipur", false, [])).toBe("DEL-JAI");
    expect(generateRouteCode("Delhi", "Agra", false, [])).toBe("DEL-AGR");
  });

  test("supports whole tours without a single destination", () => {
    expect(generateRouteCode("Delhi", "", true, [])).toBe("DEL-TOUR");
    expect(generateRouteCode("Delhi", "Jaipur", true, [])).toBe("DEL-JAI");
  });

  test("normalizes punctuation and supports local-language locations", () => {
    expect(generateRouteCode("New Delhi", " St. Ives ", false, [])).toBe(
      "NEW-STI",
    );
    expect(generateRouteCode("दिल्ली", "जयपुर", false, [])).not.toBe("");
  });

  test("avoids existing codes case-insensitively", () => {
    expect(
      generateRouteCode("Delhi", "Jaipur", false, ["del-jai", "DEL-JAI-2"]),
    ).toBe("DEL-JAI-3");
    expect(generateRouteCode("Delhi", "", true, ["DEL-TOUR"])).toBe(
      "DEL-TOUR-2",
    );
  });
});
