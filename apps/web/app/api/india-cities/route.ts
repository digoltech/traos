import {
  postalLocations,
  searchLocalLocations,
} from "../../../src/lib/india-locations";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = params.get("q")?.trim().slice(0, 100) ?? "";
  const stateOnly = params.get("kind") === "state";
  let locations = searchLocalLocations(query, stateOnly);
  let unavailable = false;
  const numeric = /^\d+$/.test(query);
  if (
    !stateOnly &&
    (/^[1-9]\d{5}$/.test(query) ||
      (!numeric && query.length >= 3 && !locations.length))
  ) {
    try {
      const url = numeric
        ? `https://api.postalpincode.in/pincode/${query}`
        : `https://api.postalpincode.in/postoffice/${encodeURIComponent(query)}`;
      const response = await fetch(url, {
        signal: AbortSignal.timeout(5000),
        next: { revalidate: 86400 },
      });
      if (!response.ok) throw new Error("Location lookup unavailable");
      locations = postalLocations(await response.json());
    } catch {
      unavailable = true;
    }
  }
  return Response.json(
    {
      cities: [
        ...new Set(
          locations.map((location) => location.city || location.state),
        ),
      ],
      locations,
      unavailable,
    },
    {
      headers: {
        "Cache-Control": unavailable ? "no-store" : "public, max-age=86400",
      },
    },
  );
}
