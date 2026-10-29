import { itineraryDays, type PreviewStop } from "./itinerary-preview";

export function ItineraryPreview({ departure, arrival, stops }: { departure: string; arrival: string; stops: PreviewStop[] }) {
  const entries = itineraryDays(departure, arrival, stops);
  return <section className="trip-itinerary-preview" aria-label="Tour schedule preview">
    <h3>Schedule preview</h3>
    {!stops.length ? <p>Add daily schedule entries above to preview the sequence.</p> : <ol className="trip-preview-days">
      {entries.map(({ day, date, stops: [stop], sequence }) => <li key={sequence}>
        <h4>{stop.title || stop.place || stop.kind || `Schedule item ${sequence}`} {day ? <span>Day {day}</span> : null} {date ? <span>{date}</span> : null}</h4>
        <p>{stop.kind || "STOP"}{stop.place ? ` · ${stop.place}` : ""}{stop.arrivalTime ? ` · Arrive ${stop.arrivalTime.slice(11)}` : ""}{stop.departureTime ? ` · Depart ${stop.departureTime.slice(11)}` : ""}</p>
        {stop.overnight && <p>Overnight: {stop.overnight}</p>}{stop.notes && <p>{stop.notes}</p>}
      </li>)}
    </ol>}
  </section>;
}
