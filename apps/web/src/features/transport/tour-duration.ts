/** Count calendar days inclusively, independent of local time zones and DST. */
export function countTourDays(travelDate: string, returnDate: string): string {
  if (!travelDate || !returnDate || returnDate < travelDate) return "";
  const start = Date.parse(`${travelDate.slice(0, 10)}T00:00:00.000Z`);
  const end = Date.parse(`${returnDate.slice(0, 10)}T00:00:00.000Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return "";
  return String(Math.round((end - start) / 86_400_000) + 1);
}
