export function isPastTrip(
  trip: {
    status: string;
    arrivalTime: string | null;
    travelDate: string;
  },
  now = Date.now(),
) {
  if (trip.status === "COMPLETED" || trip.status === "CANCELLED") return true;
  if (trip.arrivalTime) return Date.parse(trip.arrivalTime) <= now;
  const todayIST = new Date(now + 330 * 60000).toISOString().slice(0, 10);
  return trip.travelDate.slice(0, 10) < todayIST;
}
