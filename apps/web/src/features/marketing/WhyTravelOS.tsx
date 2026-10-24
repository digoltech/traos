import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { FeatureIcon } from "./FeatureIcon";
import "../../styles/feature-experience.css";

const reasons = [
  {
    slug: "bus-booking-software",
    title: "A clear path from seat to ticket.",
    text: "Search a departure, hold seats and confirm passengers in one booking flow.",
  },
  {
    slug: "trip-scheduling-software",
    title: "Plan the trip behind the booking.",
    text: "Connect routes, stops, timings, fares and assignments before the desk starts selling.",
  },
  {
    slug: "travel-agency-management-software",
    title: "Local teams. Agency-wide context.",
    text: "Give each branch its own operating scope and the owner a view across the agency.",
  },
  {
    slug: "travel-finance-software",
    title: "Collections with their context.",
    text: "Keep payments, balances, cancellations and refund records attached to bookings.",
  },
  {
    slug: "travel-team-access-software",
    title: "The right access for the job.",
    text: "Invite staff into individual accounts with roles and branch assignments.",
  },
  {
    slug: "tour-booking-software",
    title: "Room for more than bus trips.",
    text: "Manage whole tours with traveller capacity and a timed, multi-day itinerary.",
  },
];
export function WhyTravelOS() {
  return (
    <section
      className="why-travelos ops-container"
      id="why-travelos"
      aria-labelledby="why-travelos-title"
    >
      <div className="ops-section-head" data-reveal>
        <span className="ops-eyebrow">WHY TRAVELOS BY DIGOL</span>
        <h2 id="why-travelos-title">
          The details connect.
          <br />
          <em>The day moves forward.</em>
        </h2>
        <p>
          Built around the real work of a travel agency — from the booking desk
          to the branch review.
        </p>
      </div>
      <div className="why-travelos-grid" data-reveal-stagger>
        {reasons.map((reason) => (
          <Link
            className="why-travelos-card"
            href={`/features/${reason.slug}`}
            key={reason.slug}
            data-reveal-item
          >
            <span className="feature-icon">
              <FeatureIcon slug={reason.slug} />
            </span>
            <h3>{reason.title}</h3>
            <p>{reason.text}</p>
            <span className="why-travelos-link">
              See the workflow <ArrowRight size={16} aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
