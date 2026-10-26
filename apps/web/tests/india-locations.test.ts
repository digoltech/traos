import { describe, expect, spyOn, test } from "bun:test";
import { GET } from "../app/api/india-cities/route";
import {
  postalLocations,
  searchLocalLocations,
} from "../src/lib/india-locations";

const postal = [
  {
    Status: "Success",
    PostOffice: [
      {
        Name: "Connaught Place",
        Block: "New Delhi",
        District: "Central Delhi",
        State: "Delhi",
        Pincode: "110001",
      },
    ],
  },
];
describe("India location search", () => {
  test("finds cities, states, and alternate names locally", () => {
    expect(
      searchLocalLocations("ahmedabad").some((row) => row.city === "Ahmedabad"),
    ).toBe(true);
    expect(
      searchLocalLocations("gujarat").every((row) => row.state === "Gujarat"),
    ).toBe(true);
    expect(
      searchLocalLocations("Bangalore").some((row) => row.city === "Bengaluru"),
    ).toBe(true);
    expect(
      searchLocalLocations("Gurugram").some((row) => row.city === "Gurgaon"),
    ).toBe(true);
    expect(searchLocalLocations("guj", true)).toContainEqual({
      city: "",
      state: "Gujarat",
      label: "Gujarat",
    });
  });
  test("bounds empty and partial numeric results", async () => {
    expect(searchLocalLocations(" ")).toEqual([]);
    expect(searchLocalLocations("1100")).toEqual([]);
    expect(searchLocalLocations("Pradesh").length).toBeLessThanOrEqual(80);
    const response = await GET(
      new Request("http://localhost/api/india-cities?q=Delhi"),
    );
    const data = await response.json();
    expect(data.cities).toContain("Delhi");
    expect(data.locations[0].state).toBe("Delhi");
  });
  test("looks up pincode and supplies city, state, and postal locality", async () => {
    const fetch = spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json(postal),
    );
    try {
      const data = await (
        await GET(new Request("http://localhost/api/india-cities?q=110001"))
      ).json();
      expect(fetch.mock.calls[0][0]).toBe(
        "https://api.postalpincode.in/pincode/110001",
      );
      expect(data.cities).toEqual(["New Delhi"]);
      expect(data.locations[0].label).toContain("Connaught Place");
      expect(data.locations[0].pincode).toBe("110001");
    } finally {
      fetch.mockRestore();
    }
  });
  test("falls back to postal name search for missing locations", async () => {
    const fetch = spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json(postal),
    );
    try {
      await GET(
        new Request(
          "http://localhost/api/india-cities?q=ConnaughtPlaceUnknown",
        ),
      );
      expect(fetch.mock.calls[0][0]).toBe(
        "https://api.postalpincode.in/postoffice/ConnaughtPlaceUnknown",
      );
    } finally {
      fetch.mockRestore();
    }
  });
  test("handles postal failures without caching an outage", async () => {
    const fetch = spyOn(globalThis, "fetch").mockRejectedValue(
      new Error("Unavailable"),
    );
    try {
      const response = await GET(
        new Request("http://localhost/api/india-cities?q=110001"),
      );
      expect((await response.json()).unavailable).toBe(true);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    } finally {
      fetch.mockRestore();
    }
    expect(postalLocations([{ Status: "Error", PostOffice: null }])).toEqual(
      [],
    );
  });
});
