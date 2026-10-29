import { City, State } from "country-state-city";

export type LocationSuggestion = {
  city: string;
  state: string;
  label: string;
  pincode?: string;
  kind?: "city" | "state";
};
const stateRows = State.getStatesOfCountry("IN");
const states = new Map(stateRows.map((state) => [state.isoCode, state.name]));
const stateCodes = new Map(stateRows.map((state) => [state.name, state.isoCode]));
const aliases: Record<string, string[]> = {
  Mumbai: ["Bombay"],
  Chennai: ["Madras"],
  Kolkata: ["Calcutta"],
  Bengaluru: ["Bangalore"],
  Bangalore: ["Bengaluru"],
  Gurgaon: ["Gurugram"],
  Gurugram: ["Gurgaon"],
  Kochi: ["Cochin"],
  Thiruvananthapuram: ["Trivandrum"],
  Varanasi: ["Banaras", "Benares"],
  Prayagraj: ["Allahabad"],
};
const stateAliases: Record<string, string[]> = {
  Odisha: ["Orissa"],
  Uttarakhand: ["Uttaranchal"],
  Puducherry: ["Pondicherry"],
  "Delhi": ["NCT of Delhi", "National Capital Territory of Delhi"],
};
const normalize = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
const locations = (City.getCitiesOfCountry("IN") ?? []).map((city) => ({
  city: city.name,
  state: states.get(city.stateCode) ?? city.stateCode,
  label: `${city.name}, ${states.get(city.stateCode) ?? city.stateCode}`,
}));
const index = locations.map((location) => ({
  location,
  terms: [location.city, ...(aliases[location.city] ?? []), location.state].map(
    normalize,
  ),
}));

export function searchLocalLocations(
  query: string,
  stateOnly = false,
): LocationSuggestion[] {
  const needle = normalize(query);
  if (!needle || /^\d+$/.test(needle)) return [];
  const stateMatches = [...states.values()].filter((state) =>
    [state, stateCodes.get(state) ?? "", ...(stateAliases[state] ?? [])].some((name) => normalize(name).includes(needle)),
  );
  if (stateOnly || stateMatches.length)
    return stateMatches.slice(0, 80).map((state) => ({ city: "", state, label: state, kind: "state" as const }));
  return index
    .filter(({ terms }) => terms.some((term) => term.includes(needle)))
    .sort(
      (a, b) =>
        Number(!a.terms[0].startsWith(needle)) -
        Number(!b.terms[0].startsWith(needle)),
    )
    .slice(0, 80)
    .map(({ location }) => location);
}

export function photonLocations(data: unknown): LocationSuggestion[] {
  if (!data || typeof data !== "object" || !Array.isArray((data as { features?: unknown }).features)) return [];
  const found = new Map<string, LocationSuggestion>();
  for (const feature of (data as { features: unknown[] }).features) {
    if (!feature || typeof feature !== "object") continue;
    const properties = (feature as { properties?: Record<string, unknown> }).properties;
    if (!properties || (typeof properties.countrycode === "string" && properties.countrycode.toLowerCase() !== "in")) continue;
    const name = typeof properties.name === "string" ? properties.name.trim() : "";
    const state = typeof properties.state === "string" ? properties.state.trim() : "";
    if (!name) continue;
    const isState = properties.type === "state" || (properties.osm_key === "place" && properties.osm_value === "state");
    const city = isState ? "" : (typeof properties.city === "string" && properties.city.trim() ? properties.city.trim() : name);
    const resolvedState = isState ? name : state;
    const pincode = typeof properties.postcode === "string" ? properties.postcode : undefined;
    const context = [typeof properties.county === "string" ? properties.county : "", resolvedState].filter(Boolean).join(", ");
    const suggestion: LocationSuggestion = {
      city,
      state: resolvedState,
      label: isState ? name : `${name}${context ? `, ${context}` : ""}${pincode ? ` · ${pincode}` : ""}`,
      ...(pincode ? { pincode } : {}),
      kind: isState ? "state" : "city",
    };
    const key = `${normalize(suggestion.city || suggestion.state)}:${normalize(suggestion.state)}`;
    if (!found.has(key)) found.set(key, suggestion);
    if (found.size >= 12) break;
  }
  return [...found.values()];
}

export function postalLocations(data: unknown): LocationSuggestion[] {
  if (!Array.isArray(data)) return [];
  const found = new Map<string, LocationSuggestion>();
  for (const result of data) {
    if (result?.Status !== "Success" || !Array.isArray(result.PostOffice))
      continue;
    for (const office of result.PostOffice) {
      if (
        typeof office?.Name !== "string" ||
        typeof office.State !== "string" ||
        typeof office.Pincode !== "string"
      )
        continue;
      const city =
        office.Block && !/^(NA|Not Available)$/i.test(office.Block)
          ? office.Block
          : office.District || office.Name;
      if (typeof city !== "string") continue;
      const suggestion = {
        city,
        state: office.State,
        pincode: office.Pincode,
        label: `${office.Name}, ${city}, ${office.State} · ${office.Pincode}`,
      };
      found.set(suggestion.label, suggestion);
      if (found.size >= 80) return [...found.values()];
    }
  }
  return [...found.values()];
}
