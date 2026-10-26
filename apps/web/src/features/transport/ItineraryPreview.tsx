import { itineraryDays, type PreviewStop } from "./itinerary-preview";

export function ItineraryPreview({
  departure,
  arrival,
  stops,
}: {
  departure: string;
  arrival: string;
  stops: PreviewStop[];
}) {
  const days = itineraryDays(departure, arrival, stops);
  const unplanned = stops.filter((stop) => !stop.arrivalTime);
  return (
    <section
      className="trip-itinerary-preview"
      aria-label="Day-by-day itinerary preview"
    >
      <h3>Itinerary preview</h3>
      <p className="trip-field-help">
        Follow the journey day by day. All times are in IST.
      </p>
      {!stops.length ? (
        <p>Add a place and visit dates above to see your plan here.</p>
      ) : (
        <>
          <ol className="trip-preview-days">
            {days.map(({ day, date, stops: visits }) => (
              <li key={date}>
                <h4>
                  Day {day}{" "}
                  <span>
                    {new Intl.DateTimeFormat("en-IN", {
                      dateStyle: "medium",
                      timeZone: "UTC",
                    }).format(new Date(`${date}T00:00:00Z`))}
                  </span>
                </h4>
                {visits.length ? (
                  <ul>
                    {visits.map((stop, index) => (
                      <li key={index}>
                        <strong>{stop.place || "Place to be added"}</strong>
                        <p>
                          {stop.arrivalTime.slice(0, 10) === date
                            ? `Arrive ${stop.arrivalTime.slice(11)}`
                            : "Continuing stay"}{" "}
                          ·{" "}
                          {stop.departureTime
                            ? stop.departureTime.slice(0, 10) === date
                              ? `Depart ${stop.departureTime.slice(11)}`
                              : "Overnight stay"
                            : "Departure to be added"}
                        </p>
                        {stop.notes && <p>{stop.notes}</p>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>Travel / free time — no stop planned.</p>
                )}
              </li>
            ))}
          </ol>
          {days.length === 730 && (
            <p className="trip-field-help">
              Showing the first 730 days of the itinerary.
            </p>
          )}
          {unplanned.length > 0 && (
            <p>
              Dates to be added:{" "}
              {unplanned
                .map((stop) => stop.place || "Unnamed place")
                .join(", ")}
            </p>
          )}
        </>
      )}
    </section>
  );
}
