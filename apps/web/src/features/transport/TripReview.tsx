import {
  ArrowRight,
  Building2,
  BusFront,
  CalendarDays,
  Clock3,
  Compass,
  MapPin,
  Pencil,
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

export function TripReview({
  details: d,
  onEdit,
  busy = false,
}: {
  details: TripReviewDetails;
  onEdit: (step: number) => void;
  busy?: boolean;
}) {
  const tour = d.type === "TOUR";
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
                    <span>{time(d.arrival)}</span>
                  </>
                ) : (
                  <span className="trip-summary-optional">{tour ? "Not set" : "Can be added later"}</span>
                )}
              </dd>
            </div>
          </dl>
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
        <section className="trip-summary-section trip-summary-fare">
          <div className="trip-summary-section-heading">
            <h3>
              <Users size={18} aria-hidden="true" />
              Fare & availability
            </h3>
            {edit(tour ? 3 : 4, tour ? "pricing" : "fare")}
          </div>
          {!tour && <p className="trip-summary-price">
            {new Intl.NumberFormat("en-IN", {
              style: "currency",
              currency: "INR",
              maximumFractionDigits: 2,
            }).format(Number(d.fare || 0))}
            <span>per person</span>
          </p>}
          <p className="trip-summary-capacity">
            {tour
              ? d.capacity
                ? `${d.capacity} traveller places`
                : "No fixed traveller limit"
              : "Seat availability follows the assigned bus"}
          </p>
          {tour && d.durationDays && <p className="trip-summary-capacity">{d.durationDays} days</p>}
          {tour && d.prices?.length ? <ul className="trip-summary-prices">{d.prices.map((price,index)=><li key={index}><strong>{price.label}{price.isDefault ? " · Default" : ""}</strong><span>{price.kind === "DISCOUNT" ? "Discount" : "Price"}: {price.amountType === "PERCENTAGE" ? `${price.amount}%` : `₹${Number(price.amount).toLocaleString("en-IN")}`} · {price.basis.toLowerCase()}{price.audience ? ` · ${price.audience}` : ""}</span></li>)}</ul> : tour ? <p className="trip-summary-capacity">Pricing not set</p> : null}
          <span className="trip-summary-status">
            {d.status.replaceAll("_", " ").toLowerCase()}
          </span>
        </section>
        <section className="trip-summary-section trip-summary-operations">
          <div className="trip-summary-section-heading">
            <h3>
              <Building2 size={18} aria-hidden="true" />
              Operating details
            </h3>
            {!tour && edit(2, "bus and driver")}
          </div>
          <dl className="trip-summary-fields">
            <div>
              <dt>Operating branch {edit(1, "branch")}</dt>
              <dd>{d.branch}</dd>
            </div>
            {!tour && <div>
              <dt>Bus</dt>
              <dd>
                {d.bus || (
                  <span className="trip-summary-optional">
                    Not assigned yet
                  </span>
                )}
              </dd>
            </div>}
            {!tour && <div>
              <dt>Driver</dt>
              <dd>
                {d.driver || (
                  <span className="trip-summary-optional">
                    Not assigned yet
                  </span>
                )}
              </dd>
            </div>}
          </dl>
        </section>
      </div>
      {d.repeatDates?.length ? <section className="trip-summary-section"><div className="trip-summary-section-heading"><h3>{tour ? "Tour package" : "Normal trip"} dates ({d.repeatDates.length})</h3>{edit(tour ? 4 : 5, tour ? "repeat tour package" : "repeat normal trip")}</div><p>{d.repeatDates.join(", ")}</p></section> : null}
      {tour && (
        <section className="trip-summary-itinerary">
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
