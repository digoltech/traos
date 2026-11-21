"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BusFront,
  CalendarDays,
  Clock3,
  ExternalLink,
  MapPin,
  Route as RouteIcon,
  Ticket,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { SectionHeader } from "../../ui/SectionHeader";
import { Translate } from "../../i18n/Translate";
import { useFormattingLocale } from "../../i18n/format-client";
import {
  getTrip,
  type BookingTrip,
  type Trip,
} from "../auth/services/api-client";
import "../../styles/experience.css";

interface TripInfoModalProps {
  trip: BookingTrip;
  onClose: () => void;
  onChooseTrip: (trip: BookingTrip) => void;
  saving?: boolean;
}

export function TripInfoModal({
  trip,
  onClose,
  onChooseTrip,
  saving = false,
}: TripInfoModalProps) {
  const locale = useFormattingLocale();
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [detail, setDetail] = useState<Trip | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(true);

  useEffect(() => {
    const prevActive = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      prevActive?.focus();
    };
  }, [onClose]);

  useEffect(() => {
    let active = true;
    setLoadingDetail(true);
    getTrip(trip.id)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch(() => {
        // Fallback to trip object passed from table
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });

    return () => {
      active = false;
    };
  }, [trip.id]);

  const activeTrip = detail ?? trip;

  const routeStops =
    (
      activeTrip.route as unknown as {
        stops?: {
          id?: string;
          name: string;
          city?: string | null;
          sequence?: number;
          estimatedMinutesFromOrigin?: number | null;
        }[];
      }
    )?.stops ?? [];

  const sortedStops = [...routeStops].sort(
    (a, b) => (a.sequence ?? 0) - (b.sequence ?? 0),
  );

  const formattedTravelDate = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(activeTrip.travelDate));

  const formattedDeparture = activeTrip.departureTime
    ? new Intl.DateTimeFormat(locale, {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
        timeZone: "Asia/Kolkata",
      }).format(new Date(activeTrip.departureTime)) + " IST"
    : new Intl.DateTimeFormat(locale, { timeZone: "UTC" }).format(
        new Date(activeTrip.travelDate),
      );

  const formattedArrival = activeTrip.arrivalTime
    ? new Intl.DateTimeFormat(locale, {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
        timeZone: "Asia/Kolkata",
      }).format(new Date(activeTrip.arrivalTime)) + " IST"
    : "Not set";

  const formattedFare = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(activeTrip.fare));

  return (
    <div
      className="trip-info-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="trip-info-modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="trip-info-modal-title"
      >
        <header className="trip-info-modal-header">
          <div>
            <span
              style={{
                fontSize: "11px",
                fontWeight: 800,
                color: "var(--brand, #c62828)",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
              }}
            >
              <Translate text="Normal trip details" />
            </span>
            <h2 id="trip-info-modal-title" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <span>{activeTrip.tripCode}</span>
              <Badge>{activeTrip.status.replaceAll("_", " ")}</Badge>
            </h2>
            <p style={{ margin: "2px 0 0", color: "var(--muted, #64748b)", fontSize: "13px" }}>
              {activeTrip.route.name}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="trip-info-modal-close"
            onClick={onClose}
            aria-label="Close trip details"
          >
            <X size={20} />
          </button>
        </header>

        <div className="trip-info-modal-body">
          {/* Trip Profile Hero Card - Identical structure to trip/:id */}
          <Card className="trip-profile-hero">
            <div className="trip-profile-hero-top">
              <span className="eyebrow">
                <Translate text="Scheduled operation" />
              </span>
              <Badge>{activeTrip.status.replaceAll("_", " ")}</Badge>
            </div>

            <div className="trip-profile-route">
              <span>
                <MapPin size={20} />
                {activeTrip.route.source}
              </span>
              <span className="trip-profile-line" aria-hidden="true">
                <span />
              </span>
              <span>
                <MapPin size={20} />
                {activeTrip.route.destination || "Multiple locations"}
              </span>
            </div>

            <div className="trip-profile-main">
              <div>
                <span>
                  <CalendarDays size={17} />
                  <Translate text="Travel date" />
                </span>
                <strong>{formattedTravelDate}</strong>
              </div>
              <div>
                <span>
                  <Clock3 size={17} />
                  <Translate text="Departure" />
                </span>
                <strong>{formattedDeparture}</strong>
              </div>
              <div>
                <span>
                  <Clock3 size={17} />
                  <Translate text="Arrival" />
                </span>
                <strong>{formattedArrival}</strong>
              </div>
              <div>
                <span>
                  <Ticket size={17} />
                  <Translate text="Fare" />
                </span>
                <strong>{formattedFare}</strong>
              </div>
            </div>
          </Card>

          {/* Resources Grid: Bus, Driver, Branch */}
          <div className="trip-profile-grid trip-profile-resources">
            <div className="trip-profile-panel trip-resource-card" style={{ cursor: "default" }}>
              <span className="trip-resource-icon">
                <BusFront size={22} />
              </span>
              <div>
                <small>
                  <Translate text="Bus" />
                </small>
                <strong>{activeTrip.bus?.busNumber ?? "Not assigned"}</strong>
                <span>
                  {activeTrip.bus
                    ? `${activeTrip.bus.registrationNumber ? `${activeTrip.bus.registrationNumber} · ` : ""}${activeTrip.bus.busType ? activeTrip.bus.busType.replaceAll("_", " ") : ""}${activeTrip.bus.climate ? ` · ${activeTrip.bus.climate.replaceAll("_", " ")}` : ""}`
                    : "No bus assigned"}
                </span>
                {activeTrip.bus?.operatorName && (
                  <span style={{ fontSize: "11px", color: "var(--muted, #64748b)" }}>
                    Operator: {activeTrip.bus.operatorName}
                  </span>
                )}
              </div>
            </div>

            <div className="trip-profile-panel trip-resource-card" style={{ cursor: "default" }}>
              <span className="trip-resource-icon">
                <UserRound size={22} />
              </span>
              <div>
                <small>
                  <Translate text="Driver" />
                </small>
                <strong>
                  {activeTrip.driver
                    ? `${activeTrip.driver.firstName} ${activeTrip.driver.lastName}`
                    : "Not assigned"}
                </strong>
                <span>{activeTrip.driver?.phone ?? (loadingDetail ? "Loading…" : "Optional")}</span>
              </div>
            </div>

            <div className="trip-profile-panel trip-resource-card" style={{ cursor: "default" }}>
              <span className="trip-resource-icon">
                <RouteIcon size={22} />
              </span>
              <div>
                <small>
                  <Translate text="Branch" />
                </small>
                <strong>{activeTrip.branch?.name ?? "Main Branch"}</strong>
                <span>{activeTrip.branch?.code ?? ""}</span>
              </div>
            </div>
          </div>

          {/* Route Stops Card */}
          <div className="trip-profile-grid" style={{ gridTemplateColumns: "1fr" }}>
            <Card className="trip-profile-panel">
              <SectionHeader
                eyebrow={<Translate text="Normal trip route" />}
                title={
                  <span>
                    <Translate text="Stops" />
                    {sortedStops.length > 0 && ` (${sortedStops.length})`}
                  </span>
                }
              />
              {sortedStops.length > 0 ? (
                <ol className="trip-stops">
                  {sortedStops.map((stop, index) => (
                    <li key={stop.id ?? index}>
                      <span className="trip-stop-marker">{index + 1}</span>
                      <div>
                        <strong>{stop.name}</strong>
                        <span>
                          {stop.city ? `${stop.city}` : ""}
                          {stop.estimatedMinutesFromOrigin != null
                            ? `${stop.city ? " · " : ""}${stop.estimatedMinutesFromOrigin} min from origin`
                            : ""}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p style={{ color: "var(--muted, #64748b)", margin: "8px 0 0" }}>
                  {loadingDetail ? "Loading stops…" : <Translate text="No stops configured." />}
                </p>
              )}
            </Card>
          </div>
        </div>

        <footer className="trip-info-modal-footer">
          <Link
            className="button button-secondary"
            href={`/dashboard/trips/${encodeURIComponent(trip.id)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink size={15} />
            <Translate text="View full trip page" />
          </Link>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              <Translate text="Close" />
            </Button>
            <Button
              variant="primary"
              disabled={saving || trip.availableSeats === 0}
              onClick={() => {
                onClose();
                onChooseTrip(trip);
              }}
            >
              <Translate text="Select seats" />
              <ArrowRight size={15} />
            </Button>
          </div>
        </footer>
      </div>
    </div>
  );
}
