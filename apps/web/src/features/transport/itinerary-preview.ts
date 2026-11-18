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

export function validateTourStops(
  stops: PreviewStop[],
  draft: { travelDate?: string; returnDate?: string; durationDays?: string | number | null },
): Record<string, string> {
  const errors: Record<string, string> = {};
  const travelDate = draft.travelDate || "";
  const returnDate = draft.returnDate || travelDate;
  const duration = draft.durationDays ? Number(draft.durationDays) : null;

  stops.forEach((stop, i) => {
    // 1. Day number validation
    if (stop.dayNumber != null && stop.dayNumber !== "") {
      const dayNum = Number(stop.dayNumber);
      if (!Number.isInteger(dayNum) || dayNum < 1) {
        errors[`stop-${i}-dayNumber`] = "Day number must be at least 1.";
      } else if (duration && dayNum > duration) {
        errors[`stop-${i}-dayNumber`] = `Day number cannot exceed tour duration (${duration} days).`;
      }
    }

    // 2. Visit date validation
    if (stop.visitDate) {
      if (travelDate && stop.visitDate < travelDate) {
        errors[`stop-${i}-visitDate`] = `Date cannot be earlier than tour travel date (${travelDate}).`;
      } else if (returnDate && stop.visitDate > returnDate) {
        errors[`stop-${i}-visitDate`] = `Date cannot be later than tour return date (${returnDate}).`;
      }
    }

    // 3. Arrival time validation
    if (stop.arrivalTime) {
      const arrDate = stop.arrivalTime.slice(0, 10);
      if (travelDate && arrDate < travelDate) {
        errors[`stop-${i}-arrivalTime`] = `Arrival date (${arrDate}) cannot be before tour start date (${travelDate}).`;
      } else if (returnDate && arrDate > returnDate) {
        errors[`stop-${i}-arrivalTime`] = `Arrival date (${arrDate}) cannot be after tour return date (${returnDate}).`;
      }
    }

    // 4. Departure time validation
    if (stop.departureTime) {
      const depDate = stop.departureTime.slice(0, 10);
      if (travelDate && depDate < travelDate) {
        errors[`stop-${i}-departureTime`] = `Departure date (${depDate}) cannot be before tour start date (${travelDate}).`;
      } else if (returnDate && depDate > returnDate) {
        errors[`stop-${i}-departureTime`] = `Departure date (${depDate}) cannot be after tour return date (${returnDate}).`;
      }
    }

    // 5. Arrival vs Departure time on same stop
    if (stop.arrivalTime && stop.departureTime) {
      if (stop.departureTime < stop.arrivalTime) {
        errors[`stop-${i}-departureTime`] = "Departure time cannot be earlier than arrival time.";
      }
    }

    // 6. Chronological sequence check with previous stop
    if (i > 0) {
      const prev = stops[i - 1];
      const prevEnd = prev.departureTime || prev.arrivalTime;
      const currStart = stop.arrivalTime || stop.departureTime;
      if (prevEnd && currStart && currStart < prevEnd) {
        errors[`stop-${i}`] = `Schedule item ${i + 1} timing is earlier than Schedule item ${i}. Keep stops in travel sequence.`;
      } else if (prev.visitDate && stop.visitDate && stop.visitDate < prev.visitDate) {
        errors[`stop-${i}`] = `Schedule item ${i + 1} date (${stop.visitDate}) is earlier than Schedule item ${i} (${prev.visitDate}). Keep stops in travel sequence.`;
      }
    }
  });

  return errors;
}
