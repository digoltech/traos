"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  BusFront,
  CalendarDays,
  Clock3,
  Copy,
  Download,
  Eye,
  MapPin,
  Route as RouteIcon,
  Ticket,
  UserRound,
  X,
} from "lucide-react";
import { localizeText } from "../../../../../src/i18n/errors";
import { useFormattingLocale } from "../../../../../src/i18n/format-client";
import { Translate } from "../../../../../src/i18n/Translate";
import { Badge } from "../../../../../src/ui/Badge";
import { useConfirmation } from "../../../../../src/ui/ConfirmationModal";
import { Button } from "../../../../../src/ui/Button";
import { Card } from "../../../../../src/ui/Card";
import { RecordPage, EditRecordLink } from "../../../../../src/ui/RecordPage";
import { DeleteRecordButton } from "../../../../../src/ui/DeleteRecordButton";
import { SectionHeader } from "../../../../../src/ui/SectionHeader";
import { useAuth } from "../../../../../src/features/auth/components/AuthProvider";
import {
  getTrip,
  cancelTrip,
  getProfile,
  type Trip,
} from "../../../../../src/features/auth/services/api-client";
import { createTripBrochurePdf } from "../../../../../src/features/transport/TripBrochure";
import { DuplicateTripDialog } from "../../../../../src/features/transport/DuplicateTripDialog";
import "../../../../../src/styles/experience.css";

type TripDetail = Trip & {
  route: Trip["route"] & {
    stops: {
      id: string;
      name: string;
      city?: string | null;
      sequence: number;
      estimatedMinutesFromOrigin?: number | null;
    }[];
  };
};

export default function TripDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const locale = useFormattingLocale();
  const confirm = useConfirmation();
  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [resourcePreview, setResourcePreview] = useState<"bus" | "driver" | "branch" | null>(null);
  const [brochureUrl, setBrochureUrl] = useState<string | null>(null);
  const [brochureBusy, setBrochureBusy] = useState(false);
  const [brochureError, setBrochureError] = useState("");
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const tripLabel = trip?.type === "TOUR" ? "tour package" : "normal trip";
  useEffect(() => {
    void getTrip(id)
      .then(setTrip)
      .catch((cause) =>
        setError(
          cause instanceof Error
            ? cause.message
            : localizeText("Unable to load trip"),
        ),
      );
  }, [id]);
  useEffect(() => {
    if (!resourcePreview) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setResourcePreview(null);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [resourcePreview]);
  useEffect(() => {
    if (!brochureUrl) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setBrochureUrl(null); };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [brochureUrl]);
  useEffect(() => () => { if (brochureUrl) URL.revokeObjectURL(brochureUrl); }, [brochureUrl]);

  async function makeBrochure(action: "preview" | "download") {
    if (!trip || brochureBusy) return;
    setBrochureBusy(true);
    setBrochureError("");
    try {
      let profile = null;
      try { profile = await getProfile(); } catch { /* Agency name fallback is available from the signed-in user. */ }
      const pdf = await createTripBrochurePdf({
        type: trip.type,
        agencyName: profile?.agency?.name ?? user?.agencyName ?? "Travel Agency",
        contact: [profile?.agency?.phone, profile?.agency?.email].filter(Boolean).join(" · "),
        agencyAddress: [profile?.agency?.address, profile?.agency?.city, profile?.agency?.state].filter(Boolean).join(", "),
        tripCode: trip.tripCode,
        routeName: trip.route.name,
        source: trip.route.source,
        destination: trip.route.destination || "Multiple destinations",
        travelDate: trip.travelDate,
        returnDate: trip.returnDate ?? undefined,
        durationDays: trip.durationDays,
        capacity: trip.capacity,
        itinerary: (trip.itinerary ?? []).map((stop) => ({
          kind: stop.kind ?? undefined, title: stop.title ?? undefined, place: stop.place ?? undefined,
          dayNumber: stop.dayNumber, visitDate: stop.visitDate ?? undefined,
          arrivalTime: stop.arrivalTime ?? undefined, departureTime: stop.departureTime ?? undefined,
          overnight: stop.overnight ?? undefined, notes: stop.notes ?? undefined,
        })),
        prices: trip.prices ?? [],
      });
      if (action === "download") pdf.save(`${trip.tripCode}-brochure.pdf`);
      else {
        const nextUrl = URL.createObjectURL(pdf.output("blob"));
        setBrochureUrl(nextUrl);
      }
    } catch (cause) {
      setBrochureError(cause instanceof Error ? cause.message : "Unable to prepare the brochure.");
    } finally { setBrochureBusy(false); }
  }

  async function cancel() {
    if (cancelling) return;
    if (
      !(await confirm({
        title: `Cancel ${tripLabel}?`,
        description: `${trip?.tripCode ?? `This ${tripLabel}`} will no longer operate. Confirm that you want to cancel it.`,
        confirmLabel: `Cancel ${tripLabel}`,
      }))
    )
      return;
    setCancelling(true);
    setError("");
    try {
      await cancelTrip(id);
      setTrip(await getTrip(id));
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : `Unable to cancel ${tripLabel}`,
      );
    } finally {
      setCancelling(false);
    }
  }

  return (
    <RecordPage
      title={trip?.tripCode ?? "Journey details"}
      description={
        trip
          ? `${trip.route.name} · ${new Date(trip.travelDate).toLocaleDateString(locale)}`
          : "Loading journey"
      }
      backHref="/dashboard/trips"
      eyebrow={trip ? trip.type === "TOUR" ? "Tour package details" : "Normal trip details" : "Journey details"}
      summary={
        trip
          ? [
              { label: "Status", value: trip.status.replaceAll("_", " ") },
              {
                label: "Type",
                value: trip.type === "TOUR" ? "Tour package" : "Normal trip",
              },
              ...(trip.type === "TOUR"
                ? [
                    {
                      label: "Capacity",
                      value: String(
                        trip.capacity ?? "No fixed traveller limit",
                      ),
                    },
                  ]
                : []),
              ...(trip.type === "TOUR" && trip.durationDays ? [{label:"Duration",value:`${trip.durationDays} days`}] : []),
              {
                label: "Bus",
                value:
                  trip.bus?.busNumber ??
                  (trip.type === "TOUR" ? "Tour package" : "—"),
              },
              { label: "Branch", value: trip.branch.name },
            ]
          : undefined
      }
      actions={
        <div className="trip-detail-actions">
          {trip?.type === "TOUR" && trip.status === "SCHEDULED" &&
            (user?.role === "SUPER_ADMIN" || user?.permissions.includes("booking:create")) && (
              <Link className="button button-primary" href={`/dashboard/bookings/new?type=tour&tourId=${encodeURIComponent(trip.id)}`}>
                <Ticket size={16} /> Add booking
              </Link>
            )}
          {trip && (user?.role === "SUPER_ADMIN" || user?.permissions.includes("trip:create")) && (
            <Button variant="secondary" onClick={() => setDuplicateOpen(true)}><Copy size={16} /> Duplicate {tripLabel}</Button>
          )}
          {trip && (
            <div className="trip-detail-brochure-actions">
              <Button variant="secondary" disabled={brochureBusy} onClick={() => void makeBrochure("preview")}><Eye size={16} /> {brochureBusy ? "Preparing…" : "Preview brochure"}</Button>
              <Button variant="secondary" disabled={brochureBusy} onClick={() => void makeBrochure("download")}><Download size={16} /> {brochureBusy ? "Preparing…" : "Download brochure"}</Button>
            </div>
          )}
          {(user?.role === "SUPER_ADMIN" || user?.permissions.includes("trip:update") || (trip && user?.permissions.includes("trip:cancel"))) && (
            <div className="trip-detail-record-actions">
              {(user?.role === "SUPER_ADMIN" || user?.permissions.includes("trip:update")) && (
                <EditRecordLink href={`/dashboard/trips/${id}/edit`} />
              )}
              {trip && (user?.role === "SUPER_ADMIN" || user?.permissions.includes("trip:cancel")) && (
                <DeleteRecordButton resource="trips" id={id} returnHref="/dashboard/trips" />
              )}
            </div>
          )}
        </div>
      }
    >
      {error && (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      )}
      {trip && (
        <div className="trip-profile">
          {(user?.role === "SUPER_ADMIN" ||
            user?.permissions.includes("trip:cancel")) &&
            trip.status !== "CANCELLED" && (
              <Card className="record-section">
                <SectionHeader
                  eyebrow={trip.type === "TOUR" ? "TOUR PACKAGE" : "NORMAL TRIP"}
                  title={`${trip.type === "TOUR" ? "Tour package" : "Normal trip"} status`}
                  description={`Cancel this ${tripLabel} if it will no longer operate.`}
                  action={
                    <Button
                      variant="secondary"
                      disabled={cancelling}
                      onClick={() => void cancel()}
                    >
                      Cancel {tripLabel}
                    </Button>
                  }
                />
              </Card>
            )}
          <Card className="trip-profile-hero">
            <div className="trip-profile-hero-top">
              <span className="eyebrow">
                <Translate text="Scheduled operation" />
              </span>
              <Badge>{trip.status.replaceAll("_", " ")}</Badge>
            </div>
            <div className="trip-profile-route">
              <span>
                <MapPin size={18} />
                {trip.route.source}
              </span>
              <span className="trip-profile-line" aria-hidden="true">
                <span />
              </span>
              <span>
                <MapPin size={18} />
                {trip.route.destination || "Multiple locations"}
              </span>
            </div>
            <div className="trip-profile-main">
              <div>
                <span>
                  <CalendarDays size={17} />
                  <Translate text="Travel date" />
                </span>
                <strong>
                  {new Date(trip.travelDate).toLocaleDateString(locale, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    timeZone: "UTC",
                  })}
                </strong>
              </div>
              <div>
                <span>
                  <Clock3 size={17} />
                  <Translate text={trip.type === "TOUR" ? "Return date" : "Departure"} />
                </span>
                <strong>
                  {trip.type === "TOUR" ? trip.returnDate ? new Date(trip.returnDate).toLocaleDateString(locale,{timeZone:"UTC"}) : "Not set" : trip.departureTime ? new Date(trip.departureTime).toLocaleString(locale, {
                    day: "numeric",
                    month: "short",
                    hour: "numeric",
                    minute: "2-digit",
                    timeZone: "Asia/Kolkata",
                  }) : new Date(trip.travelDate).toLocaleDateString(locale,{timeZone:"UTC"})}
                </strong>
              </div>
              {trip.type === "TRANSPORT" && <div>
                <span>
                  <Clock3 size={17} />
                  <Translate text="Arrival" />
                </span>
                <strong>
                  {trip.arrivalTime
                    ? new Date(trip.arrivalTime).toLocaleString(locale, {
                        day: "numeric",
                        month: "short",
                        hour: "numeric",
                        minute: "2-digit",
                        timeZone: "Asia/Kolkata",
                      })
                    : "Not set"}
                </strong>
              </div>}
              <div>
                <span>
                  <Ticket size={17} />
                  <Translate text="Fare" />
                </span>
                <strong>{trip.type === "TOUR" && !trip.prices?.length && !Number(trip.fare) ? "Pricing not set" : `₹${Number(trip.fare).toLocaleString(locale)}`}</strong>
              </div>
            </div>
          </Card>
          <div className="trip-profile-grid trip-profile-resources">
            <button className="trip-profile-panel trip-resource-card" type="button" onClick={() => setResourcePreview("bus")} aria-label="View bus summary">
                <span className="trip-resource-icon">
                  <BusFront size={22} />
                </span>
                <div>
                  <small>
                    <Translate text="Bus" />
                  </small>
                  <strong>{trip.bus?.busNumber ?? "Not assigned"}</strong>
                  <span>
                    {trip.bus
                      ? `${trip.bus.registrationNumber} · ${trip.bus.busType.replaceAll("_", " ")}`
                      : "Optional for tour packages"}
                  </span>
                </div>
                <ArrowRight className="trip-resource-arrow" size={18} />
            </button>
            <button className="trip-profile-panel trip-resource-card" type="button" onClick={() => setResourcePreview("driver")} aria-label="View driver summary">
                <span className="trip-resource-icon">
                  <UserRound size={22} />
                </span>
                <div>
                  <small>
                    <Translate text="Driver" />
                  </small>
                  <strong>
                    {trip.driver
                      ? `${trip.driver.firstName} ${trip.driver.lastName}`
                      : "Not assigned"}
                  </strong>
                  <span>{trip.driver?.phone ?? "Optional for tour packages"}</span>
                </div>
                <ArrowRight className="trip-resource-arrow" size={18} />
            </button>
            <button className="trip-profile-panel trip-resource-card" type="button" onClick={() => setResourcePreview("branch")} aria-label="View branch summary">
                <span className="trip-resource-icon">
                  <RouteIcon size={22} />
                </span>
                <div>
                  <small>
                    <Translate text="Branch" />
                  </small>
                  <strong>{trip.branch.name}</strong>
                  <span>{trip.branch.code}</span>
                </div>
                <ArrowRight className="trip-resource-arrow" size={18} />
            </button>
          </div>
          <div className="trip-profile-grid">
            <Card className="trip-profile-panel">
              <SectionHeader
                eyebrow={
                  <Translate
                    text={
                      trip.type === "TOUR" ? "Tour package itinerary" : "Normal trip route"
                    }
                  />
                }
                title={
                  <Translate
                    text={trip.type === "TOUR" ? "Day-by-day stops" : "Stops"}
                  />
                }
              />
              {trip.type === "TOUR" ? (
                trip.itinerary?.length ? (
                  <ol className="trip-stops">
                    {trip.itinerary.map((stop, index) => (
                      <li key={stop.id ?? index}>
                        <span className="trip-stop-marker">{index + 1}</span>
                        <div>
                          <strong>{stop.title || stop.place || stop.kind || "Schedule item"}</strong>
                          <span>
                            {stop.visitDate ? new Date(stop.visitDate).toLocaleDateString(locale,{timeZone:"UTC"}) : stop.dayNumber ? `Day ${stop.dayNumber}` : "Sequence item"}{stop.arrivalTime ? ` · ${new Date(stop.arrivalTime).toLocaleTimeString(locale,{timeZone:"Asia/Kolkata"})}` : ""}{stop.departureTime ? ` → ${new Date(stop.departureTime).toLocaleTimeString(locale,{timeZone:"Asia/Kolkata"})}` : ""}
                          </span>
                          {stop.notes && <span>{stop.notes}</span>}
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p>No itinerary stops added.</p>
                )
              ) : trip.route.stops.length ? (
                <ol className="trip-stops">
                  {trip.route.stops.map((stop, index) => (
                    <li key={stop.id}>
                      <span className="trip-stop-marker">{index + 1}</span>
                      <div>
                        <strong>{stop.name}</strong>
                        <span>
                          {stop.city ?? ""}
                          {stop.estimatedMinutesFromOrigin != null
                            ? ` · ${stop.estimatedMinutesFromOrigin} min from origin`
                            : ""}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p>
                  <Translate text="No stops configured." />
                </p>
              )}
            </Card>
          </div>
          {resourcePreview && (
            <div className="trip-resource-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setResourcePreview(null); }}>
              <section className="trip-resource-modal" role="dialog" aria-modal="true" aria-labelledby="trip-resource-modal-title">
                <button className="trip-resource-modal-close" type="button" onClick={() => setResourcePreview(null)} aria-label="Close details"><X size={19} /></button>
                <span className="eyebrow">Assigned resource</span>
                <h2 id="trip-resource-modal-title">{resourcePreview === "bus" ? "Bus" : resourcePreview === "driver" ? "Driver" : "Branch"}</h2>
                {resourcePreview === "bus" && (trip.bus ? <div className="trip-resource-modal-info"><strong>{trip.bus.busNumber}</strong><span>{trip.bus.registrationNumber} · {trip.bus.busType.replaceAll("_", " ")}</span><span>{trip.bus.totalSeats} seats · {trip.bus.status.replaceAll("_", " ")}</span></div> : <p>No bus has been assigned to this {tripLabel}.</p>)}
                {resourcePreview === "driver" && (trip.driver ? <div className="trip-resource-modal-info"><strong>{trip.driver.firstName} {trip.driver.lastName}</strong><span>{trip.driver.phone}</span>{trip.driver.email && <span>{trip.driver.email}</span>}<span>License {trip.driver.licenseNumber} · {trip.driver.status.replaceAll("_", " ")}</span></div> : <p>No driver has been assigned to this {tripLabel}.</p>)}
                {resourcePreview === "branch" && <div className="trip-resource-modal-info"><strong>{trip.branch.name}</strong><span>Branch code: {trip.branch.code}</span></div>}
                {(resourcePreview === "bus" && trip.bus || resourcePreview === "driver" && trip.driver || resourcePreview === "branch") && <Link className="trip-resource-modal-link" href={resourcePreview === "bus" ? `/dashboard/buses/${trip.bus!.id}` : resourcePreview === "driver" ? `/dashboard/drivers/${trip.driver!.id}` : `/dashboard/branches/${trip.branch.id}`} onClick={() => setResourcePreview(null)}>View details <ArrowRight size={16} /></Link>}
              </section>
            </div>
          )}
        </div>
      )}
      {brochureError && <div className="state-message state-error" role="alert">{brochureError}</div>}
      {brochureUrl && <div className="trip-brochure-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setBrochureUrl(null); }}>
        <section className="trip-brochure-dialog" role="dialog" aria-modal="true" aria-labelledby="trip-brochure-title">
          <header><div><span>SHARE-READY PDF</span><h2 id="trip-brochure-title">{trip?.route.name ?? `${tripLabel} brochure`}</h2><p>Preview the brochure before sharing or downloading it.</p></div><button type="button" onClick={() => setBrochureUrl(null)} aria-label="Close brochure preview"><X size={20} /></button></header>
          <iframe src={brochureUrl} title={`${tripLabel} brochure PDF preview`} />
          <footer><Button variant="secondary" onClick={() => setBrochureUrl(null)}>Close preview</Button><a className="button button-primary" href={brochureUrl} download={`${trip?.tripCode ?? "trip"}-brochure.pdf`}><Download size={16} /> Download PDF</a></footer>
        </section>
      </div>}
      {duplicateOpen && trip && <DuplicateTripDialog trip={trip} onClose={() => setDuplicateOpen(false)} />}
    </RecordPage>
  );
}
