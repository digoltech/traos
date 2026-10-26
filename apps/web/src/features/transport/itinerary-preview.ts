export type PreviewStop = {
  place: string;
  arrivalTime: string;
  departureTime: string;
  notes: string;
};
export function moveStopToDay(
  stop: PreviewStop,
  departure: string,
  day: number,
): PreviewStop {
  if (!departure || !Number.isInteger(day) || day < 1 || day > 730) return stop;
  const date = new Date(`${departure.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) return stop;
  date.setUTCDate(date.getUTCDate() + day - 1);
  const clock = stop.arrivalTime.slice(11) || "09:00";
  let arrivalTime = `${date.toISOString().slice(0, 10)}T${clock}`;
  if (day === 1 && arrivalTime < departure) arrivalTime = departure;
  const time = (value: string) => Date.parse(`${value}:00+05:30`);
  const oldDuration = time(stop.departureTime) - time(stop.arrivalTime);
  const duration =
    Number.isFinite(oldDuration) && oldDuration > 0 ? oldDuration : 3600000;
  const departureTime = new Date(time(arrivalTime) + duration + 330 * 60000)
    .toISOString()
    .slice(0, 16);
  return { ...stop, arrivalTime, departureTime };
}
export function itineraryDays(
  departure: string,
  arrival: string,
  stops: PreviewStop[],
) {
  const validDate = (value: string) =>
    /^\d{4}-\d{2}-\d{2}/.test(value) &&
    Number.isFinite(Date.parse(`${value.slice(0, 10)}T00:00:00Z`));
  const dated = stops.filter((stop) => validDate(stop.arrivalTime));
  const start = validDate(departure)
    ? departure.slice(0, 10)
    : dated.map((stop) => stop.arrivalTime.slice(0, 10)).sort()[0];
  if (!start) return [];
  const end = [
    start,
    ...(validDate(arrival) ? [arrival.slice(0, 10)] : []),
    ...dated.flatMap((stop) => [
      stop.arrivalTime.slice(0, 10),
      ...(validDate(stop.departureTime)
        ? [stop.departureTime.slice(0, 10)]
        : []),
    ]),
  ]
    .sort()
    .at(-1)!;
  const count =
    Math.floor(
      (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) /
        86400000,
    ) + 1;
  return Array.from({ length: Math.min(count, 730) }, (_, index) => {
    const date = new Date(Date.parse(`${start}T00:00:00Z`) + index * 86400000)
      .toISOString()
      .slice(0, 10);
    return {
      day: index + 1,
      date,
      stops: dated
        .filter(
          (stop) =>
            stop.arrivalTime.slice(0, 10) <= date &&
            (validDate(stop.departureTime)
              ? stop.departureTime.slice(0, 10)
              : stop.arrivalTime.slice(0, 10)) >= date,
        )
        .sort((a, b) => a.arrivalTime.localeCompare(b.arrivalTime)),
    };
  });
}
