import { City, State } from "country-state-city";

export type LocationSuggestion = {
  city: string;
  state: string;
  label: string;
  pincode?: string;
};
const states = new Map(
  State.getStatesOfCountry("IN").map((state) => [state.isoCode, state.name]),
);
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
  if (stateOnly)
    return [...states.values()]
      .filter((state) => normalize(state).includes(needle))
      .map((state) => ({ city: "", state, label: state }))
      .slice(0, 80);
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
