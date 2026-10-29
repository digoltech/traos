import {
  photonLocations,
  postalLocations,
  searchLocalLocations,
} from "../../../src/lib/india-locations";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = params.get("q")?.trim().slice(0, 100) ?? "";
  const stateOnly = params.get("kind") === "state";
  let locations = searchLocalLocations(query, stateOnly);
  let unavailable = false;
  let usesOpenStreetMap = false;
  const numeric = /^\d+$/.test(query);
  if (!stateOnly && /^[1-9]\d{5}$/.test(query)) {
    try {
      const response = await fetch(`https://api.postalpincode.in/pincode/${query}`, {
        signal: AbortSignal.timeout(3000),
        next: { revalidate: 86400 },
      });
      if (!response.ok) throw new Error("Location lookup unavailable");
      locations = postalLocations(await response.json());
    } catch {
      unavailable = true;
    }
  }
  if (!stateOnly && !numeric && query.length >= 3 && !locations.length) {
    try {
      const photonUrl = new URL("https://photon.komoot.io/api/");
      photonUrl.searchParams.set("q", query);
      photonUrl.searchParams.set("countrycode", "IN");
      photonUrl.searchParams.set("limit", "12");
      photonUrl.searchParams.set("lang", "en");
      const response = await fetch(photonUrl, {
        signal: AbortSignal.timeout(2500),
        next: { revalidate: 86400 },
        headers: { "User-Agent": "Traos location search (https://traos.digoltech.com)" },
      });
      if (!response.ok) throw new Error("Photon search unavailable");
      const remote = photonLocations(await response.json());
      usesOpenStreetMap = remote.length > 0;
      const seen = new Set(locations.map((location) => `${location.city.toLowerCase()}:${location.state.toLowerCase()}`));
      locations = [...locations, ...remote.filter((location) => !seen.has(`${location.city.toLowerCase()}:${location.state.toLowerCase()}`))].slice(0, 12);
      if (!locations.length && !/^[1-9]\d{5}$/.test(query)) {
        const postalResponse = await fetch(`https://api.postalpincode.in/postoffice/${encodeURIComponent(query)}`, {
          signal: AbortSignal.timeout(3000),
          next: { revalidate: 86400 },
        });
        if (postalResponse.ok) locations = postalLocations(await postalResponse.json());
      }
    } catch {
      unavailable = true;
    }
  }
  return Response.json(
    {
      cities: [
        ...new Set(
          locations.slice(0, 12).map((location) => location.city || location.state),
        ),
      ],
      locations: locations.slice(0, 12),
      attribution: usesOpenStreetMap ? "© OpenStreetMap contributors" : undefined,
      unavailable,
    },
    {
      headers: {
        "Cache-Control": unavailable ? "no-store" : "public, max-age=600, stale-while-revalidate=86400",
      },
    },
  );
}
