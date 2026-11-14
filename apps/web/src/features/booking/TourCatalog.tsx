"use client";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Compass,
  MapPin,
  RefreshCw,
  Users,
} from "lucide-react";
import {
  searchBookingTrips,
  type BookingTrip,
} from "../auth/services/api-client";
import { Button } from "../../ui/Button";
import { FormError } from "../../ui/FormError";
import { useFormattingLocale } from "../../i18n/format-client";

export function TourCatalog({
  onBook,
  onChangeType,
}: {
  onBook: (trip: BookingTrip) => void;
  onChangeType: () => void;
}) {
  const locale = useFormattingLocale();
  const [tours, setTours] = useState<BookingTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    searchBookingTrips({ type: "TOUR" })
      .then((rows) => {
        if (active)
          setTours(
            rows.filter(
              (trip) =>
                trip.type === "TOUR" &&
                (trip.availableSeats == null || trip.availableSeats > 0),
            ),
          );
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load tour packages. Please try again.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reload]);
  const refresh = () => {
    setError("");
    setLoading(true);
    setReload((value) => value + 1);
  };
  return (
    <section
      className="booking-tour-catalog"
      aria-labelledby="tour-catalog-heading"
      aria-busy={loading}
    >
      <div className="booking-catalog-heading">
        <div>
          <span className="booking-type-eyebrow">TOUR PACKAGES</span>
          <h2 id="tour-catalog-heading">Choose a tour package</h2>
          <p>
            All available upcoming tour packages. Choose a package to view the itinerary
            and book travellers.
          </p>
        </div>
        <Button variant="secondary" onClick={onChangeType}>
          <ArrowLeft size={15} aria-hidden="true" />
          Change booking type
        </Button>
      </div>
      <FormError message={error} />
      {loading ? (
        <div className="booking-tour-loading" role="status">
          <Compass size={26} aria-hidden="true" />
          Loading available tour packages…
        </div>
      ) : error ? (
        <Button variant="secondary" onClick={refresh}>
          <RefreshCw size={15} aria-hidden="true" />
          Try again
        </Button>
      ) : !tours.length ? (
        <div className="booking-tour-empty">
          <Compass size={32} aria-hidden="true" />
          <h3>No tour packages available right now</h3>
          <p>
            New tour packages will appear here once they are scheduled and have places
            available.
          </p>
          <Button variant="secondary" onClick={refresh}>
            <RefreshCw size={15} aria-hidden="true" />
            Refresh tour packages
          </Button>
        </div>
      ) : (
        <>
          <p className="booking-tour-count">
            {tours.length} {tours.length === 1 ? "tour package" : "tour packages"} available
          </p>
          <div className="booking-tour-grid">
            {tours.map((tour) => (
              <article key={tour.id} className="booking-tour-tile">
                <div className="booking-tour-art" aria-hidden="true">
                  <Compass size={48} strokeWidth={1} />
                  <span>THE WHOLE JOURNEY</span>
                  <span className="booking-tour-art-orbit" />
                </div>
                <div className="booking-tour-body">
                  <span className="booking-tour-code">{tour.tripCode}</span>
                  <h3>{tour.route.name}</h3>
                  <p className="booking-tour-route">
                    <MapPin size={15} aria-hidden="true" />
                    {tour.route.source}
                    <ArrowRight size={14} aria-hidden="true" />
                    {tour.route.destination || "Multiple locations"}
                  </p>
                  <p className="booking-tour-meta">
                    <CalendarDays size={15} aria-hidden="true" />
                    {new Intl.DateTimeFormat(locale, tour.departureTime ? {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                      timeZone: "Asia/Kolkata",
                    } : {day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(tour.departureTime ?? tour.travelDate))}{tour.departureTime ? " IST" : ""}
                  </p>
                  <p className="booking-tour-meta">
                    <Users size={15} aria-hidden="true" />
                    {tour.availableSeats == null
                      ? "No fixed traveller limit"
                      : `${tour.availableSeats} ${tour.availableSeats === 1 ? "place" : "places"} available`}
                  </p>
                  <div className="booking-tour-stops">
                    {tour.itinerary?.length ? (
                      <>
                        {tour.itinerary.slice(0, 3).map((stop, index) => (
                          <span key={index}>{stop.place}</span>
                        ))}
                        {tour.itinerary.length > 3 && (
                          <span>+{tour.itinerary.length - 3} more</span>
                        )}
                      </>
                    ) : (
                      <span>Complete journey</span>
                    )}
                  </div>
                  <div className="booking-tour-footer">
                    <div>
                      <strong>
                        {new Intl.NumberFormat(locale, {
                          style: "currency",
                          currency: "INR",
                          maximumFractionDigits: 2,
                        }).format(Number(tour.fare))}
                      </strong>
                      <span>per person</span>
                    </div>
                    <Button
                      onClick={() => onBook(tour)}
                      aria-label={`Book tour package: ${tour.route.name}`}
                    >
                      Book tour package <ArrowRight size={15} aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
