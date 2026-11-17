"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  BusFront,
  CalendarDays,
  Clock3,
  MapPin,
} from "lucide-react";
import { localizeText } from "../../i18n/errors";
import { useFormattingLocale } from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";
import { Badge } from "../../ui/Badge";
import { Card } from "../../ui/Card";
import { SectionHeader } from "../../ui/SectionHeader";
import { SkeletonList } from "../../ui/Skeleton";
import { getTrips, type Trip } from "../auth/services/api-client";
import { isUpcomingDeparture } from "./upcoming-trip";
import "../../styles/experience.css";

type UpcomingType = "TRANSPORT" | "TOUR";

export function UpcomingTrips({
  initialTrips,
  initialError = "",
}: {
  initialTrips?: Trip[];
  initialError?: string;
}) {
  const locale = useFormattingLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const type: UpcomingType = searchParams.get("upcoming") === "tour-packages" ? "TOUR" : "TRANSPORT";
  const [trips, setTrips] = useState<Trip[]>(initialTrips ?? []);
  const [loadedType, setLoadedType] = useState<UpcomingType>("TRANSPORT");
  const [loading, setLoading] = useState(initialTrips === undefined || type === "TOUR");
  const [error, setError] = useState(initialError);
  const skipInitialFetch = useRef(initialTrips !== undefined && !initialError && type === "TRANSPORT");

  function changeType(next: UpcomingType) {
    if (next === type) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("upcoming", next === "TOUR" ? "tour-packages" : "normal-trips");
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  }

  useEffect(() => {
    if (skipInitialFetch.current) {
      skipInitialFetch.current = false;
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    getTrips({
      status: "SCHEDULED",
      type,
      departureAfter: type === "TRANSPORT" ? new Date().toISOString() : undefined,
      limit: "6",
    })
      .then((result) => {
        if (active) {
          setTrips(result.data.filter((trip) => isUpcomingDeparture(trip)));
          setLoadedType(type);
        }
      })
      .catch((cause) => {
        if (active) setError(
          cause instanceof Error
            ? cause.message
            : localizeText("Unable to load upcoming trips"),
        );
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [type]);

  return (
    <Card className="journey-section">
      <SectionHeader
        className="section-header-inset"
        eyebrow={<Translate text="Schedule" />}
        title={<Translate text="Upcoming normal trips & tour packages" />}
        description={<Translate text="Your next scheduled departures." />}
        action={
          <div className="journey-section-actions">
            <div className="journey-type-switch" role="group" aria-label="Upcoming trip type">
              <button type="button" aria-pressed={type === "TRANSPORT"} onClick={() => changeType("TRANSPORT")}><Translate text="Normal trips" /></button>
              <button type="button" aria-pressed={type === "TOUR"} onClick={() => changeType("TOUR")}><Translate text="Tour packages" /></button>
            </div>
            <Link prefetch={false} href="/dashboard/trips" className="button button-primary journey-view-all">
              <Translate text="View all" /> <ArrowRight size={16} />
            </Link>
          </div>
        }
      />
      {error ? (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      ) : loading || loadedType !== type ? (
        <SkeletonList rows={3} />
      ) : trips.length === 0 ? (
        <div className="journey-empty">
          <CalendarDays size={28} />
          <strong>
            <Translate text={type === "TOUR" ? "No upcoming tour packages" : "No upcoming normal trips scheduled"} />
          </strong>
          <span>
            <Translate text={type === "TOUR" ? "New tour packages will appear here." : "New scheduled departures will appear here."} />
          </span>
        </div>
      ) : (
        <div className="journey-grid">
          {trips.map((trip) => (
            <Link
              prefetch={false}
              href={`/dashboard/trips/${trip.id}`}
              className="journey-tile"
              key={trip.id}
            >
              <div className="journey-tile-visual">
                {trip.bus?.photos?.[0] ? (
                  <img
                    src={trip.bus.photos[0]}
                    alt={`${trip.bus.busNumber} bus`}
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <BusFront size={54} strokeWidth={1.3} aria-hidden="true" />
                )}
                <span className="journey-tile-bus">
                  {trip.type === "TOUR" ? "Tour package" : `Normal trip · ${trip.bus?.busNumber ?? "Bus pending"}`}
                </span>
              </div>
              <div className="journey-tile-body">
                <div className="journey-tile-top">
                  <span className="journey-code">{trip.tripCode}</span>
                  <Badge>{trip.status.replaceAll("_", " ")}</Badge>
                </div>
                <h3>
                  {trip.route.source} <span aria-hidden="true">→</span>{" "}
                  {trip.route.destination}
                </h3>
                <p className="journey-route-name">{trip.route.name}</p>
                <div className="journey-tile-meta">
                  <span>
                    <CalendarDays size={15} />
                    {new Date(trip.travelDate).toLocaleDateString(locale, {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      timeZone: "UTC",
                    })}
                  </span>
                  <span>
                    <Clock3 size={15} />
                    {trip.departureTime ? new Date(trip.departureTime).toLocaleTimeString(locale, {
                      hour: "numeric",
                      minute: "2-digit",
                      timeZone: "Asia/Kolkata",
                    }) : "Tour package"}
                  </span>
                </div>
                <div className="journey-tile-foot">
                  <span>
                    <MapPin size={14} /> {trip.branch.name}
                  </span>
                  <span>
                    <Translate text={trip.type === "TOUR" ? "View tour package" : "View normal trip"} /> <ArrowRight size={15} />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </Card>
  );
}
