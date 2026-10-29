import type { Trip } from "../auth/services/api-client";

export function isUpcomingDeparture(trip: Trip, now = new Date()) {
  if (trip.departureTime)
    return new Date(trip.departureTime).getTime() >= now.getTime();
  const todayInIndia = new Date(now.getTime() + 330 * 60_000)
    .toISOString()
    .slice(0, 10);
  return trip.travelDate.slice(0, 10) >= todayInIndia;
}
