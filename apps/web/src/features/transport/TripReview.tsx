import {
  ArrowRight,
  Building2,
  BusFront,
  CalendarDays,
  Clock3,
  Compass,
  MapPin,
  Pencil,
  Trash2,
  Users,
} from "lucide-react";
import { ItineraryPreview } from "./ItineraryPreview";
import type { PreviewStop } from "./itinerary-preview";

export type TripReviewDetails = {
  type: "TRANSPORT" | "TOUR";
  tripCode: string;
  routeName: string;
  routeCode: string;
  source: string;
  destination: string;
  branch: string;
  departure: string;
  arrival: string;
  fare: string;
  capacity: string;
  durationDays?: string;
  prices?: {kind:string;label:string;amount:string;amountType:string;basis:string;audience:string;isDefault?:boolean}[];
  bus: string;
  driver: string;
  status: string;
  stops: PreviewStop[];
  weekly?: { days: string; until: string; timings: string[] };
  repeatDates?: string[];
  repeatDateRows?: {
    date: string;
    departureTime: string;
    arrivalTime: string;
    create?: boolean;
    reason?: string;
  }[];
  repeatDateMin?: string;
  repeatDateMax?: string;
};
const date = (value: string) =>
  value
    ? new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      timeZone: "Asia/Kolkata",
    }).format(new Date(`${value.slice(0,10)}T00:00:00Z`))
    : "Not set";
const time = (value: string) =>
  value.length > 10
    ? new Intl.DateTimeFormat("en-IN", {
        hour: "numeric",
        minute: "2-digit",
      timeZone: "Asia/Kolkata",
    }).format(new Date(`${value}:00+05:30`))
    : "Not set";
const money = (value: string) => new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
}).format(Number(value || 0));

export function TripReview({
  details: d,
  onEdit,
  onRepeatDateChange,
  onRepeatTimeChange,
  onRepeatDateRemove,
  busy = false,
}: {
  details: TripReviewDetails;
  onEdit: (step: number) => void;
  onRepeatDateChange?: (previousDate: string, nextDate: string) => void;
  onRepeatTimeChange?: (date: string, key: "departureTime" | "arrivalTime", value: string) => void;
  onRepeatDateRemove?: (date: string) => void;
  busy?: boolean;
}) {
  const tour = d.type === "TOUR";
  const categories = d.prices?.filter((price) => price.kind === "PRICE") ?? [];
  const discounts = d.prices?.filter((price) => price.kind === "DISCOUNT") ?? [];
  const edit = (step: number, label: string) => (
    <button
      type="button"
      className="trip-summary-edit"
      onClick={() => onEdit(step)}
      disabled={busy}
      aria-label={`Edit ${label}`}
    >
      <Pencil size={13} aria-hidden="true" /> Edit
    </button>
  );
  return (
    <div className="trip-summary">
      <header className="trip-summary-heading">
        <div>
          <span className="trip-summary-eyebrow">THE FINAL LOOK</span>
          <h2>Ready for the journey?</h2>
          <p>Review the details and make it official.</p>
        </div>
      </header>
      <section className="trip-summary-route" aria-label="Journey summary">
        <div className="trip-summary-route-top">
          <span className="trip-summary-type">
            {tour ? (
              <Compass size={15} aria-hidden="true" />
            ) : (
              <BusFront size={15} aria-hidden="true" />
            )}
            {tour ? "Tour package" : "Normal trip"}
          </span>
          <span className="trip-summary-code">{d.tripCode}</span>
          {edit(0, "trip type")}
        </div>
        <h3>{d.routeName}</h3>
        <div className="trip-summary-journey">
          <div>
            <span>STARTING FROM</span>
            <strong>
              <MapPin size={18} aria-hidden="true" />
              {d.source}
            </strong>
          </div>
          <span className="trip-summary-connector" aria-hidden="true">
            <span />
            <ArrowRight size={22} />
          </span>
          <div>
            <span>{d.destination ? "DESTINATION" : "THE JOURNEY"}</span>
            <strong>
              <MapPin size={18} aria-hidden="true" />
              {d.destination || "Multiple locations"}
            </strong>
          </div>
        </div>
        <div className="trip-summary-route-bottom">
          <span>{d.routeCode ? `Route ${d.routeCode}` : "New route"}</span>
          {edit(1, "route and locations")}
        </div>
      </section>
      <div className="trip-summary-grid">
        <section className="trip-summary-section">
          <div className="trip-summary-section-heading">
            <h3>
              <CalendarDays size={18} aria-hidden="true" />
              Schedule
            </h3>
            {edit(tour ? 1 : 2, "schedule")}
          </div>
          <dl className="trip-summary-fields">
            <div>
              <dt>Travel date</dt>
              <dd>
                {date(d.departure)}
                {!tour && <span>{time(d.departure)}</span>}
              </dd>
            </div>
            <div>
              <dt>{tour ? "Return date" : "Arrival · IST"}</dt>
              <dd>
                {d.arrival ? (
                  <>
                    {date(d.arrival)}
                    {!tour && <span>{time(d.arrival)}</span>}
                  </>
                ) : (
                  <span className="trip-summary-optional">{tour ? "Not set" : "Can be added later"}</span>
                )}
              </dd>
            </div>
          </dl>
          {tour && d.durationDays && <p className="trip-summary-duration">{d.durationDays} {Number(d.durationDays) === 1 ? "day" : "days"}</p>}
          {d.weekly && (
            <div className="trip-summary-weekly">
              <strong>
                <Clock3 size={14} aria-hidden="true" />
                Weekly service
              </strong>
              <p>
                {d.weekly.days} · {d.weekly.until}
              </p>
              {d.weekly.timings.map((timing) => (
                <p key={timing}>{timing}</p>
              ))}
            </div>
          )}
        </section>
        <section className="trip-summary-section trip-summary-operations">
          <div className="trip-summary-section-heading">
            <h3>
              <Building2 size={18} aria-hidden="true" />
              Operating details
            </h3>
            {edit(1, "operating details")}
          </div>
          <dl className="trip-summary-fields">
            <div>
              <dt>Operating branch</dt>
              <dd>{d.branch}</dd>
            </div>
            <div>
              <dt>Bus</dt>
              <dd>
                {d.bus || (
                  <span className="trip-summary-optional">
                    Not assigned yet
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt>Driver</dt>
              <dd>
                {d.driver || (
                  <span className="trip-summary-optional">
                    Not assigned yet
                  </span>
                )}
              </dd>
            </div>
          </dl>
          <span className="trip-summary-status">{d.status.replaceAll("_", " ").toLowerCase()}</span>
        </section>
        <section className="trip-summary-section trip-summary-fare">
          <div className="trip-summary-section-heading">
            <h3>
              <Users size={18} aria-hidden="true" />
              Fare & availability
              <span className="trip-summary-limit-pill">
                {tour ? d.capacity ? `${d.capacity} places` : "No limit" : "By bus capacity"}
              </span>
            </h3>
            {edit(tour ? 3 : 4, tour ? "pricing" : "fare")}
          </div>
          {categories.length ? (
            <div className="trip-summary-fare-group">
              <h4>Fare categories</h4>
              <ul className="trip-summary-fare-list">
                {categories.map((price, index) => (
                  <li key={index}>
                    <div className="trip-summary-fare-name">
                      <strong>{price.label}</strong>
                      {price.isDefault && <span className="trip-summary-default">Default</span>}
                      <small>Per {price.basis.toLowerCase()}</small>
                    </div>
                    <strong className="trip-summary-fare-amount">{money(price.amount)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          ) : tour ? <p className="trip-summary-empty-prices">Pricing not set</p> : (
            <div className="trip-summary-fare-group">
              <h4>Fare</h4>
              <p className="trip-summary-fallback-fare">{money(d.fare)} <span>per person</span></p>
            </div>
          )}
          {discounts.length > 0 && (
            <div className="trip-summary-fare-group">
              <h4>Discounts</h4>
              <ul className="trip-summary-fare-list">
                {discounts.map((price, index) => (
                  <li key={index}>
                    <div className="trip-summary-fare-name">
                      <strong>{price.label}</strong>
                      <small>{price.audience === "COUPLE" ? "Couples" : price.audience === "CHILD" ? "Children" : "All travellers"} · per {price.basis.toLowerCase()}</small>
                    </div>
                    <strong className="trip-summary-fare-amount trip-summary-discount-amount">
                      {price.amountType === "PERCENTAGE" ? `${price.amount}% off` : `${money(price.amount)} off`}
                    </strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
      {d.repeatDateRows?.length ? (
        <section className="trip-summary-section trip-summary-repeat-dates">
          <div className="trip-summary-section-heading">
            <h3>Normal trip dates ({d.repeatDateRows.length})</h3>
            {edit(5, "repeat normal trip")}
          </div>
          <div className="trip-repeat-table-wrap">
            <table className="trip-repeat-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Departure · IST</th>
                  <th scope="col">Arrival · IST</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {d.repeatDateRows.map((row) => (
                  <tr key={row.date}>
                    <td>
                      <input
                        type="date"
                        aria-label={`Trip date ${row.date}`}
                        min={d.repeatDateMin}
                        max={d.repeatDateMax}
                        value={row.date}
                        disabled={busy}
                        onChange={(event) => onRepeatDateChange?.(row.date, event.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="time"
                        aria-label={`Departure time for ${row.date}`}
                        value={row.departureTime}
                        disabled={busy}
                        onChange={(event) => onRepeatTimeChange?.(row.date, "departureTime", event.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="time"
                        aria-label={`Arrival time for ${row.date}`}
                        value={row.arrivalTime}
                        disabled={busy}
                        onChange={(event) => onRepeatTimeChange?.(row.date, "arrivalTime", event.target.value)}
                      />
                    </td>
                    <td>
                      <span className={`trip-repeat-status ${row.create === false ? "is-skipped" : row.create === true ? "is-ready" : "is-pending"}`} title={row.reason}>
                        {row.create === false ? "Skipped" : row.create === true ? "Ready" : "Review needed"}
                      </span>
                      {row.reason && <small className="trip-repeat-reason">{row.reason}</small>}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="trip-repeat-remove"
                        aria-label={`Remove trip date ${row.date}`}
                        title="Remove date"
                        disabled={busy}
                        onClick={() => onRepeatDateRemove?.(row.date)}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : d.repeatDates?.length ? (
        <section className="trip-summary-section">
          <div className="trip-summary-section-heading"><h3>{tour ? "Tour package" : "Normal trip"} dates ({d.repeatDates.length})</h3>{edit(tour ? 4 : 5, tour ? "repeat tour package" : "repeat normal trip")}</div>
          <p>{d.repeatDates.join(", ")}</p>
        </section>
      ) : null}
      {tour && (
        <section className="trip-summary-section trip-summary-itinerary">
          <div className="trip-summary-section-heading">
            <h3>
              <Compass size={18} aria-hidden="true" />
              The day-by-day plan{" "}
              <span className="trip-summary-stop-count">
                {d.stops.length} {d.stops.length === 1 ? "stop" : "stops"}
              </span>
            </h3>
            {edit(2, "daily schedule")}
          </div>
          <ItineraryPreview
            departure={d.departure}
            arrival={d.arrival}
            stops={d.stops}
          />
        </section>
      )}
    </div>
  );
}
