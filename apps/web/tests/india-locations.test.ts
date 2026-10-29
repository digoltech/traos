import { describe, expect, spyOn, test } from "bun:test";
import { GET } from "../app/api/india-cities/route";
import {
  photonLocations,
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
      kind: "state",
    });
    expect(searchLocalLocations("Gujarat")).toEqual([
      { city: "", state: "Gujarat", label: "Gujarat", kind: "state" },
    ]);
    expect(searchLocalLocations("Orissa", true)[0]?.state).toBe("Odisha");
    expect(searchLocalLocations("UP", true)[0]?.state).toBe("Uttar Pradesh");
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
    const fetch = spyOn(globalThis, "fetch").mockResolvedValue(Response.json(postal));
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
    const fetch = spyOn(globalThis, "fetch");
    fetch.mockResolvedValueOnce(Response.json({ features: [] }));
    fetch.mockResolvedValueOnce(Response.json(postal));
    try {
      await GET(
        new Request(
          "http://localhost/api/india-cities?q=ConnaughtPlaceUnknown",
        ),
      );
      expect(String(fetch.mock.calls[0][0])).toContain("https://photon.komoot.io/api/?q=ConnaughtPlaceUnknown");
      expect(String(fetch.mock.calls[1][0])).toBe("https://api.postalpincode.in/postoffice/ConnaughtPlaceUnknown");
    } finally {
      fetch.mockRestore();
    }
  });
  test("maps Photon city and state features into selectable suggestions", () => {
    expect(photonLocations({ features: [
      { properties: { name: "Surat", city: "Surat", state: "Gujarat", countrycode: "in", postcode: "395003" } },
      { properties: { name: "Gujarat", type: "state", countrycode: "in" } },
      { properties: { name: "London", city: "London", state: "England", countrycode: "gb" } },
    ] })).toEqual([
      { city: "Surat", state: "Gujarat", label: "Surat, Gujarat · 395003", pincode: "395003", kind: "city" },
      { city: "", state: "Gujarat", label: "Gujarat", kind: "state" },
    ]);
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
