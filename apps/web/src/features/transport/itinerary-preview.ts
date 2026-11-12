export type PreviewStop = {
  kind?: string;
  title?: string;
  city?: string | null;
  place?: string;
  dayNumber?: string | number | null;
  visitDate?: string;
  arrivalTime?: string;
  departureTime?: string;
  overnight?: string;
  notes?: string;
};

export function itineraryDays(_departure: string, _arrival: string, stops: PreviewStop[]) {
  return stops.map((stop, index) => ({ day: stop.dayNumber || null, date: stop.visitDate || "", stops: [stop], sequence: index + 1 }));
}

export function moveStopToDay(stop: PreviewStop, departure: string, day: number): PreviewStop {
  if (!departure || !Number.isInteger(day) || day < 1) return stop;
  const date = new Date(`${departure.slice(0,10)}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) return stop;
  date.setUTCDate(date.getUTCDate()+day-1);
  const dayDate=date.toISOString().slice(0,10);
  const move=(value?:string)=>value?`${dayDate}T${value.slice(11)}`:undefined;
  return { ...stop, dayNumber: day, visitDate: dayDate, arrivalTime:move(stop.arrivalTime), departureTime:move(stop.departureTime) };
}
