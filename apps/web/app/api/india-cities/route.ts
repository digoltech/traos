import { City } from "country-state-city";

const cities = [
  ...new Set(
    City.getCitiesOfCountry("IN")
      ?.map((city) => city.name.trim())
      .filter(Boolean) ?? [],
  ),
].sort((a, b) => a.localeCompare(b));

export async function GET(request: Request) {
  const query =
    new URL(request.url).searchParams.get("q")?.trim().toLocaleLowerCase() ??
    "";
  const matches = query
    ? cities
        .filter((city) => city.toLocaleLowerCase().includes(query))
        .slice(0, 80)
    : cities;
  return Response.json(
    { cities: matches },
    { headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
