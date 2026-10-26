import { ArrowRight, BusFront, Compass } from "lucide-react";

export function BookingTypePicker({
  onChoose,
}: {
  onChoose: (type: "TOUR" | "TRANSPORT") => void;
}) {
  return (
    <section
      className="booking-type-picker"
      aria-labelledby="booking-type-heading"
    >
      <span className="booking-type-eyebrow">LET’S PLAN THE BOOKING</span>
      <h2 id="booking-type-heading">What would you like to book?</h2>
      <p>
        Choose a complete organized tour or book seats on a regular bus service.
      </p>
      <div className="booking-type-options">
        <button type="button" onClick={() => onChoose("TOUR")}>
          <span className="booking-type-icon">
            <Compass size={28} aria-hidden="true" />
          </span>
          <strong>Tour packages</strong>
          <span>
            Browse upcoming packages, view the full itinerary, and reserve places
            for your travellers.
          </span>
          <span className="booking-type-action">
            Explore tour packages <ArrowRight size={16} aria-hidden="true" />
          </span>
        </button>
        <button type="button" onClick={() => onChoose("TRANSPORT")}>
          <span className="booking-type-icon">
            <BusFront size={28} aria-hidden="true" />
          </span>
          <strong>Normal booking</strong>
          <span>
            Search by departure city, destination, and date. Choose a bus,
            select seats, and add passengers.
          </span>
          <span className="booking-type-action">
            Find a bus <ArrowRight size={16} aria-hidden="true" />
          </span>
        </button>
      </div>
    </section>
  );
}
