export function generateRouteCode(
  source: string,
  destination: string,
  wholeTour: boolean,
  existingCodes: string[],
) {
  const locationCode = (name: string) =>
    name
      .trim()
      .normalize("NFKC")
      .replace(/[^\p{L}\p{N}]/gu, "")
      .slice(0, 3)
      .toUpperCase();
  const start = locationCode(source);
  const end = locationCode(destination);
  if (!start || (!end && !wholeTour)) return "";
  const base = `${start}-${end || "TOUR"}`;
  const used = new Set(existingCodes.map((code) => code.toUpperCase()));
  let code = base;
  let suffix = 2;
  while (used.has(code)) code = `${base}-${suffix++}`;
  return code;
}
