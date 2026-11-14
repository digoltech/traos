"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Download, Eye, MapPin, X } from "lucide-react";
import type { PreviewStop } from "./itinerary-preview";
import type { TripPrice } from "../auth/services/api-client";
import { createTripBrochurePdf } from "./TripBrochure";
import { Button } from "../../ui/Button";
import "../../styles/experience.css";

export type TripCreationResult = {
  type: "TOUR" | "TRANSPORT";
  tripId: string;
  tripCode: string;
  count: number;
  departure?: string;
  skipped: { date: string; reason: string }[];
  travelDate?: string;
  returnDate?: string;
  durationDays?: string;
  capacity?: string;
  stops?: PreviewStop[];
  prices?: TripPrice[];
};
export function TripCreated({
  result,
  source,
  destination,
  routeName,
  departure,
  agencyName = "Travel Agency",
  contact = "",
}: {
  result: TripCreationResult;
  source: string;
  destination: string;
  routeName: string;
  departure: string;
  agencyName?: string;
  contact?: string;
}) {
  const item = result.type === "TOUR" ? "tour package" : "normal trip";
  const items = result.type === "TOUR" ? "tour packages" : "normal trips";
  const heading = useRef<HTMLHeadingElement>(null);
  const [brochureUrl, setBrochureUrl] = useState<string | null>(null);
  const [brochureBusy, setBrochureBusy] = useState(false);
  const [brochureError, setBrochureError] = useState("");
  async function makeBrochure(action: "preview" | "download") {
    if (brochureBusy) return;
    setBrochureBusy(true);
    setBrochureError("");
    try {
      const pdf = await createTripBrochurePdf({
        type: result.type,
        agencyName, contact, tripCode: result.tripCode, routeName, source, destination,
        travelDate: result.travelDate || departure, returnDate: result.returnDate,
        durationDays: result.durationDays, capacity: result.capacity,
        itinerary: result.stops, prices: result.prices,
      });
      if (action === "download") pdf.save(`${result.tripCode}-brochure.pdf`);
      else setBrochureUrl(URL.createObjectURL(pdf.output("blob")));
    } catch (cause) {
      setBrochureError(cause instanceof Error ? cause.message : "Unable to prepare the brochure.");
    } finally {
      setBrochureBusy(false);
    }
  }
  useEffect(() => {
    if (!brochureUrl) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setBrochureUrl(null); };
    window.addEventListener("keydown", onKeyDown);
    return () => { window.removeEventListener("keydown", onKeyDown); URL.revokeObjectURL(brochureUrl); };
  }, [brochureUrl]);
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
            ? `${result.type === "TOUR" ? "Tour package" : "Normal trip"} added successfully!`
            : `${result.count} ${items} added successfully!`}
        </h1>
        <p className="trip-created-description">
          {result.count === 1
            ? `Your ${item} is saved. You can view its details below.`
            : `Your schedule is saved. View the created ${items} and manage each departure from the list.`}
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
            {departure && new Intl.DateTimeFormat("en-IN", {
              dateStyle: "medium",
              ...(departure.length > 10 ? { timeStyle: "short" as const } : {}),
              timeZone: "Asia/Kolkata",
            }).format(new Date(departure.length > 10 ? `${departure}:00+05:30` : `${departure}T00:00:00+05:30`))}{departure.length > 10 ? " IST" : ""}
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
            {result.count > 1 ? `View first ${item}` : `View ${item}`}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link href="/dashboard/trips" className="button button-secondary">
            All normal trips & tour packages
          </Link>
          {result.count === 1 && result.tripId && <>
            <Button variant="secondary" disabled={brochureBusy} onClick={() => void makeBrochure("preview")}><Eye size={16} /> View brochure</Button>
            <Button variant="secondary" disabled={brochureBusy} onClick={() => void makeBrochure("download")}><Download size={16} /> Download brochure PDF</Button>
          </>}
        </div>
        {brochureError && <div className="state-message state-error" role="alert">{brochureError}</div>}
      </section>
      {brochureUrl && <div className="trip-brochure-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setBrochureUrl(null); }}>
        <section className="trip-brochure-dialog" role="dialog" aria-modal="true" aria-labelledby="created-brochure-title">
          <header><div><span>{result.type === "TOUR" ? "TOUR PACKAGE BROCHURE" : "NORMAL TRIP BROCHURE"}</span><h2 id="created-brochure-title">{routeName}</h2><p>Review the PDF before downloading it.</p></div><button type="button" onClick={() => setBrochureUrl(null)} aria-label="Close brochure preview"><X size={20} /></button></header>
          <iframe src={brochureUrl} title={`${item} brochure PDF preview`} />
          <footer><Button variant="secondary" onClick={() => setBrochureUrl(null)}>Close preview</Button><a className="button button-primary" href={brochureUrl} download={`${result.tripCode}-brochure.pdf`}><Download size={16} /> Download PDF</a></footer>
        </section>
      </div>}
    </div>
  );
}
