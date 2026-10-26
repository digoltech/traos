"use client";
import { useEffect, useRef, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, MapPin } from "lucide-react";

export type TripCreationResult = {
  tripId: string;
  tripCode: string;
  count: number;
  departure?: string;
  skipped: { date: string; reason: string }[];
};
export function TripCreated({
  result,
  source,
  destination,
  routeName,
  departure,
}: {
  result: TripCreationResult;
  source: string;
  destination: string;
  routeName: string;
  departure: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, []);
  return (
    <div className="trip-wizard trip-created">
      <section
        className="trip-created-card"
        aria-labelledby="trip-created-heading"
      >
        <div className="trip-created-art" aria-hidden="true">
          <span className="trip-created-halo" />
          <span className="trip-created-ring">
            <svg viewBox="0 0 48 48" fill="none">
              <path d="m13 24 8 8 15-16" />
            </svg>
          </span>
          {Array.from({ length: 8 }, (_, i) => (
            <span
              key={i}
              className="trip-created-spark"
              style={
                {
                  "--spark-angle": `${i * 45}deg`,
                  "--spark-delay": `${i * 25}ms`,
                } as CSSProperties
              }
            />
          ))}
        </div>
        <span className="trip-created-eyebrow">ALL SET FOR THE JOURNEY</span>
        <h1 id="trip-created-heading" ref={heading} tabIndex={-1}>
          {result.count === 1
            ? "Trip added successfully!"
            : `${result.count} trips added successfully!`}
        </h1>
        <p className="trip-created-description">
          {result.count === 1
            ? "Your trip is saved. You can view the details and manage everything from your trip page."
            : "Your weekly schedule is saved. View the created trips and manage each departure from the trips page."}
        </p>
        <div className="trip-created-ticket">
          <div className="trip-created-ticket-top">
            <strong>{routeName}</strong>
            <span>
              {result.count === 1
                ? result.tripCode
                : `${result.count} departures`}
            </span>
          </div>
          <p>
            <MapPin size={16} aria-hidden="true" />
            {source}
            <ArrowRight size={16} aria-hidden="true" />
            {destination || "Multiple locations"}
          </p>
          <p>
            <CalendarDays size={16} aria-hidden="true" />
            {result.count > 1 && "Starts "}
            {new Intl.DateTimeFormat("en-IN", {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: "Asia/Kolkata",
            }).format(new Date(`${departure}:00+05:30`))}{" "}
            IST
          </p>
        </div>
        {result.skipped.length > 0 && (
          <details className="trip-created-skipped">
            <summary>
              {result.skipped.length}{" "}
              {result.skipped.length === 1
                ? "departure was"
                : "departures were"}{" "}
              skipped
            </summary>
            <ul>
              {result.skipped.map((row, i) => (
                <li key={`${row.date}-${i}`}>
                  {row.date} · {row.reason}
                </li>
              ))}
            </ul>
          </details>
        )}
        <div className="trip-created-actions">
          <Link
            href={`/dashboard/trips/${result.tripId}`}
            className="button button-primary"
          >
            {result.count > 1 ? "View first trip" : "View trip"}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link href="/dashboard/trips" className="button button-secondary">
            All trips
          </Link>
        </div>
      </section>
    </div>
  );
}
