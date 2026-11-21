"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  BarChart3,
  BusFront,
  CalendarDays,
  Clock3,
  Copy,
  Download,
  Eye,
  Pencil,
  Plus,
  Info,
  MapPin,
  Route as RouteIcon,
  Ticket,
  Ban,
  Trash2,
  UserRound,
  X,
  Share2,
} from "lucide-react";
import { localizeText } from "../../../../../src/i18n/errors";
import { useFormattingLocale } from "../../../../../src/i18n/format-client";
import { Translate } from "../../../../../src/i18n/Translate";
import { Badge } from "../../../../../src/ui/Badge";
import { Button } from "../../../../../src/ui/Button";
import { Card } from "../../../../../src/ui/Card";
import { RecordPage, EditRecordLink } from "../../../../../src/ui/RecordPage";
import { SectionHeader } from "../../../../../src/ui/SectionHeader";
import { useAuth } from "../../../../../src/features/auth/components/AuthProvider";
import {
  getTrip,
  cancelTrip,
  cancelTripSeries,
  deleteTrip,
  deleteTripSeries,
  getTripSeries,
  type TripOccurrence,
  getProfile,
  type Trip,
} from "../../../../../src/features/auth/services/api-client";
import { createTripBrochurePdf } from "../../../../../src/features/transport/TripBrochure";
import { TripShareModal } from "../../../../../src/features/transport/TripShareModal";
import { DuplicateTripDialog } from "../../../../../src/features/transport/DuplicateTripDialog";
import { TripResourceDetailsModal } from "../../../../../src/features/transport/TripResourceDetailsModal";
import { TripAssignmentModal } from "../../../../../src/features/transport/TripAssignmentModal";
import { TripBookingsTab } from "../../../../../src/features/transport/TripBookingsTab";
import { TripStatsTab } from "../../../../../src/features/transport/TripStatsTab";
import { TripCancellationsTab } from "../../../../../src/features/transport/TripCancellationsTab";
import "../../../../../src/styles/experience.css";
import "../../../../../src/styles/trip-cancellation.css";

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
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const { user } = useAuth();
  const canReadFinance = user?.role === "SUPER_ADMIN" || user?.permissions.includes("finance:read");
  const canUpdateTrip = user?.role === "SUPER_ADMIN" || Boolean(user?.permissions.includes("trip:update"));
  const canDeleteTrip =
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes("trip:delete")) ||
    Boolean(user?.permissions.includes("trip:cancel"));
  const activeTab: "info" | "bookings" | "stats" | "cancellations" =
    tabParam === "bookings" || tabParam === "stats" || (tabParam === "cancellations" && canReadFinance)
      ? tabParam
      : "info";

  function setTab(nextTab: "info" | "bookings" | "stats" | "cancellations") {
    const params = new URLSearchParams(searchParams.toString());
    if (nextTab === "info") {
      params.delete("tab");
    } else {
      params.set("tab", nextTab);
    }
    const query = params.toString();
    router.replace(query ? `?${query}` : window.location.pathname, { scroll: false });
  }
  const locale = useFormattingLocale();
  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [series, setSeries] = useState<TripOccurrence[]>([]);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancellingOccurrenceId, setCancellingOccurrenceId] = useState<string | null>(null);
  const [stopDate, setStopDate] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletingOccurrenceId, setDeletingOccurrenceId] = useState<string | null>(null);
  const [deleteStopDate, setDeleteStopDate] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [resourcePreview, setResourcePreview] = useState<"bus" | "driver" | "branch" | null>(null);
  const [resourceEdit, setResourceEdit] = useState<"bus" | "driver" | "branch" | null>(null);
  const closeResourceEdit = useCallback(() => setResourceEdit(null), []);
  const reloadTrip = useCallback(async () => { setTrip(await getTrip(id)); }, [id]);
  const [brochureUrl, setBrochureUrl] = useState<string | null>(null);
  const [brochureBusy, setBrochureBusy] = useState(false);
  const [brochureError, setBrochureError] = useState("");
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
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
    void getTripSeries(id).then((rows) => {
      setSeries(rows);
      const initialDate = rows.find((row) => row.status === "SCHEDULED")?.travelDate.slice(0, 10) ?? rows[0]?.travelDate.slice(0, 10) ?? "";
      setStopDate(initialDate);
      setDeleteStopDate(initialDate);
    }).catch(() => setSeries([]));
  }, [id]);
  useEffect(() => {
    if (!cancelOpen) return;
    const onEscape = (event: KeyboardEvent) => { if (event.key === "Escape" && !cancelling) setCancelOpen(false); };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [cancelOpen, cancelling]);
  useEffect(() => {
    if (!deleteOpen) return;
    const onEscape = (event: KeyboardEvent) => { if (event.key === "Escape" && !deleting) setDeleteOpen(false); };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [deleteOpen, deleting]);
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

  async function cancelOccurrence(occurrenceId: string) {
    if (cancelling) return;
    setCancelling(true);
    setCancellingOccurrenceId(occurrenceId);
    setError("");
    try {
      await cancelTrip(occurrenceId);
      const [updatedTrip, updatedSeries] = await Promise.all([getTrip(id), getTripSeries(id)]);
      setTrip(updatedTrip);
      setSeries(updatedSeries);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : `Unable to cancel ${tripLabel}`,
      );
    } finally {
      setCancelling(false);
      setCancellingOccurrenceId(null);
    }
  }

  async function cancelRepetitions() {
    if (cancelling || !stopDate) return;
    setCancelling(true);
    setError("");
    try {
      await cancelTripSeries(id, stopDate);
      const [updatedTrip, updatedSeries] = await Promise.all([getTrip(id), getTripSeries(id)]);
      setTrip(updatedTrip);
      setSeries(updatedSeries);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Unable to cancel ${tripLabel} repetitions`);
    } finally {
      setCancelling(false);
    }
  }

  async function cancelAllRepetitions() {
    if (cancelling) return;
    setCancelling(true);
    setError("");
    try {
      if (series.length > 1) {
        const earliestDate = series.map((s) => s.travelDate.slice(0, 10)).sort()[0] || "1970-01-01";
        await cancelTripSeries(id, earliestDate);
      } else if (trip) {
        await cancelTrip(trip.id);
      }
      const [updatedTrip, updatedSeries] = await Promise.all([getTrip(id), getTripSeries(id)]);
      setTrip(updatedTrip);
      setSeries(updatedSeries);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Unable to cancel all ${tripLabel} repetitions`);
    } finally {
      setCancelling(false);
    }
  }

  async function deleteOccurrence(occurrenceId: string) {
    if (deleting) return;
    setDeleting(true);
    setDeletingOccurrenceId(occurrenceId);
    setDeleteError("");
    try {
      await deleteTrip(occurrenceId);
      if (occurrenceId === trip?.id) {
        router.replace("/dashboard/trips");
        router.refresh();
        return;
      }
      const [updatedTrip, updatedSeries] = await Promise.all([getTrip(id), getTripSeries(id)]);
      setTrip(updatedTrip);
      setSeries(updatedSeries);
    } catch (cause) {
      setDeleteError(
        cause instanceof Error ? cause.message : `Unable to delete ${tripLabel}`,
      );
    } finally {
      setDeleting(false);
      setDeletingOccurrenceId(null);
    }
  }

  async function deleteRepetitions() {
    if (deleting || !deleteStopDate) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteTripSeries(id, deleteStopDate);
      if (trip && trip.travelDate.slice(0, 10) >= deleteStopDate) {
        router.replace("/dashboard/trips");
        router.refresh();
        return;
      }
      const [updatedTrip, updatedSeries] = await Promise.all([getTrip(id), getTripSeries(id)]);
      setTrip(updatedTrip);
      setSeries(updatedSeries);
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : `Unable to delete ${tripLabel} repetitions`);
    } finally {
      setDeleting(false);
    }
  }

  async function deleteAllRepetitions() {
    if (deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      if (series.length > 1) {
        const earliestDate = series.map((s) => s.travelDate.slice(0, 10)).sort()[0] || "1970-01-01";
        await deleteTripSeries(id, earliestDate);
      } else if (trip) {
        await deleteTrip(trip.id);
      }
      router.replace("/dashboard/trips");
      router.refresh();
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : `Unable to delete all ${tripLabel} repetitions`);
      setDeleting(false);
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
      hideHero
      eyebrow={trip ? trip.type === "TOUR" ? "Tour package details" : "Normal trip details" : "Journey details"}
    >
      <div className="trip-detail-toolbar">
        <strong>{trip?.tripCode ?? "Journey details"}</strong>
        <div className="trip-detail-actions">
          {trip && (user?.role === "SUPER_ADMIN" || user?.permissions.includes("trip:create")) && <Button variant="secondary" onClick={() => setDuplicateOpen(true)}><Copy size={16} /> Duplicate {tripLabel}</Button>}
          {trip && trip.status === "SCHEDULED" &&
            (user?.role === "SUPER_ADMIN" || user?.permissions.includes("booking:create")) && (
              <Link
                className="button button-primary"
                href={
                  trip.type === "TOUR"
                    ? `/dashboard/bookings/new?type=tour&tourId=${encodeURIComponent(trip.id)}&tripId=${encodeURIComponent(trip.id)}`
                    : `/dashboard/bookings/new?type=standard&tripId=${encodeURIComponent(trip.id)}`
                }
              >
                <Ticket size={16} /> Add booking
              </Link>
            )}
          {trip && (
            <Button
              variant="secondary"
              onClick={() => setShareOpen(true)}
              title="Share trip/tour via WhatsApp or brochure"
            >
              <Share2 size={16} /> Share
            </Button>
          )}
          {trip && <div className="trip-detail-brochure-actions"><Button variant="secondary" disabled={brochureBusy} onClick={() => void makeBrochure("preview")}><Eye size={16} /> {brochureBusy ? "Preparing…" : "Preview"}</Button><Button variant="secondary" disabled={brochureBusy} onClick={() => void makeBrochure("download")}><Download size={16} /> {brochureBusy ? "Preparing…" : "Download"}</Button></div>}
          <div className="trip-detail-record-actions">
            {(user?.role === "SUPER_ADMIN" || user?.permissions.includes("trip:update")) && <EditRecordLink href={`/dashboard/trips/${id}/edit`} />}
            {trip && (user?.role === "SUPER_ADMIN" || user?.permissions.includes("trip:cancel")) && (trip.status !== "CANCELLED" || series.some((row) => row.status === "SCHEDULED")) && <Button variant="secondary" onClick={() => { setError(""); setCancelOpen(true); }}><Ban size={16} /> Cancel {trip.type === "TOUR" ? "tour" : "trip"}</Button>}
            {trip && canDeleteTrip && (
              <Button
                variant="destructive"
                onClick={() => {
                  setDeleteError("");
                  setDeleteStopDate(trip.travelDate.slice(0, 10));
                  setDeleteOpen(true);
                }}
              >
                <Trash2 size={16} /> Delete {trip.type === "TOUR" ? "tour" : "trip"}
              </Button>
            )}
          </div>
        </div>
      </div>
      <div
        className="workspace-tabs"
        role="tablist"
        aria-label="Trip sections"
        style={{ marginTop: "1rem", marginBottom: "1.5rem" }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "info"}
          onClick={() => setTab("info")}
        >
          <Info size={16} />
          <Translate text="Trip info" />
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "bookings"}
          onClick={() => setTab("bookings")}
        >
          <Ticket size={16} />
          <Translate text="Bookings" />
          {trip?._count?.bookings !== undefined && (
            <span style={{ fontSize: "0.82em", opacity: 0.85 }}>({trip._count.bookings})</span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "stats"}
          onClick={() => setTab("stats")}
        >
          <BarChart3 size={16} />
          <Translate text="Stats" />
        </button>
        {canReadFinance && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "cancellations"}
            onClick={() => setTab("cancellations")}
          >
            <Ban size={16} />
            <Translate text="Cancellations" />
          </button>
        )}
      </div>
      {error && (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      )}
      {trip && activeTab === "info" && (
        <div className="trip-profile">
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
            <article className="trip-profile-panel trip-resource-card"><div className="trip-resource-card-heading"><span className="trip-resource-icon"><BusFront size={21} /></span><span>BUS</span></div><strong>{trip.bus?.busNumber ?? "No bus assigned"}</strong><p>{trip.bus ? [trip.bus.registrationNumber, trip.bus.busType.replaceAll("_", " ")].filter(Boolean).join(" · ") : "Assign a bus when ready."}</p><div className="trip-resource-card-actions">{trip.bus && <button type="button" onClick={() => setResourcePreview("bus")}><Eye size={15} /> View</button>}{canUpdateTrip && <button type="button" className="trip-resource-edit" onClick={() => setResourceEdit("bus")}>{trip.bus ? <Pencil size={15} /> : <Plus size={15} />}{trip.bus ? "Edit" : "Assign"}</button>}</div></article>
            <article className="trip-profile-panel trip-resource-card"><div className="trip-resource-card-heading"><span className="trip-resource-icon"><UserRound size={21} /></span><span>DRIVER</span></div><strong>{trip.driver ? `${trip.driver.firstName} ${trip.driver.lastName}` : "No driver assigned"}</strong><p>{trip.driver?.phone ?? "Assign a driver when ready."}</p><div className="trip-resource-card-actions">{trip.driver && <button type="button" onClick={() => setResourcePreview("driver")}><Eye size={15} /> View</button>}{canUpdateTrip && <button type="button" className="trip-resource-edit" onClick={() => setResourceEdit("driver")}>{trip.driver ? <Pencil size={15} /> : <Plus size={15} />}{trip.driver ? "Edit" : "Assign"}</button>}</div></article>
            <article className="trip-profile-panel trip-resource-card"><div className="trip-resource-card-heading"><span className="trip-resource-icon"><RouteIcon size={21} /></span><span>BRANCHES</span></div><strong>{(trip.branchIds?.length ?? 1) > 1 ? `${trip.branchIds?.length} branches` : trip.branch.name}</strong><p>{trip.branch.name} · Primary{(trip.branchIds?.length ?? 1) > 1 ? ` + ${(trip.branchIds?.length ?? 1) - 1} more` : ""}</p><div className="trip-resource-card-actions"><button type="button" onClick={() => setResourcePreview("branch")}><Eye size={15} /> View</button>{canUpdateTrip && <button type="button" className="trip-resource-edit" onClick={() => setResourceEdit("branch")}><Pencil size={15} /> Edit</button>}</div></article>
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
          {resourcePreview && <TripResourceDetailsModal kind={resourcePreview} trip={trip} locale={locale} onClose={() => setResourcePreview(null)} />}
          {resourceEdit && <TripAssignmentModal trip={trip} initialResource={resourceEdit} agencyId={trip.branch.agencyId ?? user?.agencyId ?? ""} onClose={closeResourceEdit} onSaved={reloadTrip} />}
        </div>
      )}
      {trip && activeTab === "bookings" && <TripBookingsTab trip={trip} />}
      {trip && activeTab === "stats" && <TripStatsTab trip={trip} />}
      {trip && activeTab === "cancellations" && canReadFinance && <TripCancellationsTab trip={trip} />}
      {brochureError && <div className="state-message state-error" role="alert">{brochureError}</div>}
      {cancelOpen && trip && <div className="trip-cancel-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !cancelling) setCancelOpen(false); }}>
        <section className="trip-cancel-dialog" role="dialog" aria-modal="true" aria-labelledby="trip-cancel-title">
          <header className="trip-cancel-header">
            <div>
              <h2 id="trip-cancel-title">Manage {trip.type === "TOUR" ? "tour" : "trip"} cancellations</h2>
              <p>Cancel one scheduled departure, or stop future repetitions from a date you choose.</p>
            </div>
            <button className="trip-cancel-close" type="button" onClick={() => setCancelOpen(false)} disabled={cancelling} aria-label="Close cancellation"><X size={20} /></button>
          </header>
          <div className="trip-cancel-content">
            <div className="trip-cancel-occurrences">
              <div className="trip-cancel-section-heading">
                <div>
                  <h3>{series.length > 1 ? "All repetitions" : "Scheduled departure"}</h3>
                  <p>Choose a departure to cancel only that {trip.type === "TOUR" ? "tour" : "trip"}.</p>
                </div>
                <div className="trip-cancel-header-actions">
                  <span>{series.length > 1 ? series.length : 1} total</span>
                  <button
                    className="trip-cancel-all-button"
                    type="button"
                    disabled={
                      cancelling ||
                      !(series.length
                        ? series.some((row) => row.status === "SCHEDULED")
                        : trip.status === "SCHEDULED")
                    }
                    onClick={() => void cancelAllRepetitions()}
                    aria-label="Cancel all repetitions"
                  >
                    {cancelling && !cancellingOccurrenceId
                      ? "Cancelling…"
                      : `Cancel (${
                          series.length
                            ? series.filter((row) => row.status === "SCHEDULED").length
                            : trip.status === "SCHEDULED"
                              ? 1
                              : 0
                        }) total`}
                  </button>
                </div>
              </div>
              <ul>{(series.length ? series : [{ id: trip.id, tripCode: trip.tripCode, travelDate: trip.travelDate, status: trip.status }]).map((row) => <li key={row.id}>
                <span className="trip-cancel-row-date"><CalendarDays size={17} aria-hidden="true" />{new Date(row.travelDate).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</span>
                <span className="trip-cancel-row-code">{row.tripCode}{row.id === trip.id && <small>Current trip</small>}</span>
                {row.status === "SCHEDULED" ? <button className="trip-cancel-row-button" type="button" disabled={cancelling} onClick={() => void cancelOccurrence(row.id)} aria-label={`Cancel ${row.tripCode}`}>{cancellingOccurrenceId === row.id ? "Cancelling…" : "Cancel"}</button> : <Badge>{row.status.replaceAll("_", " ")}</Badge>}
              </li>)}</ul>
            </div>
            {series.length > 1 && <div className="trip-cancel-series-panel">
              <div className="trip-cancel-section-heading"><div><h3>Cancel future repetitions</h3><p>Scheduled departures on or after the selected date will be cancelled.</p></div></div>
              <div className="trip-cancel-series-controls">
                <label className="trip-cancel-date">
                  <span>Stop from date</span>
                  <input type="date" value={stopDate} onChange={(event) => setStopDate(event.target.value)} />
                </label>
                <Button variant="destructive" disabled={cancelling || !stopDate || !series.some((row) => row.status === "SCHEDULED" && row.travelDate.slice(0, 10) >= stopDate)} onClick={() => void cancelRepetitions()}>{cancelling && !cancellingOccurrenceId ? "Cancelling…" : "Cancel repetitions"}</Button>
              </div>
            </div>}
            {error && <div className="state-message state-error" role="alert">{error}</div>}
          </div>
          <footer className="trip-cancel-actions"><Button variant="secondary" disabled={cancelling} onClick={() => setCancelOpen(false)}>Done</Button></footer>
        </section>
      </div>}
      {deleteOpen && trip && (
        <div
          className="trip-cancel-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deleting) setDeleteOpen(false);
          }}
        >
          <section
            className="trip-cancel-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="trip-delete-title"
          >
            <header className="trip-cancel-header">
              <div>
                <h2 id="trip-delete-title">Manage {trip.type === "TOUR" ? "tour" : "trip"} deletions</h2>
                <p>Delete one scheduled departure, or delete multiple repetitions from a date you choose.</p>
              </div>
              <button
                className="trip-cancel-close"
                type="button"
                onClick={() => setDeleteOpen(false)}
                disabled={deleting}
                aria-label="Close deletion"
              >
                <X size={20} />
              </button>
            </header>
            <div className="trip-cancel-content">
              <div className="trip-cancel-occurrences">
                <div className="trip-cancel-section-heading">
                  <div>
                    <h3>{series.length > 1 ? "All repetitions" : "Scheduled departure"}</h3>
                    <p>Choose a departure to delete only that {trip.type === "TOUR" ? "tour" : "trip"}.</p>
                  </div>
                  <div className="trip-cancel-header-actions">
                    <span>{series.length > 1 ? series.length : 1} total</span>
                    <button
                      className="trip-cancel-all-button"
                      type="button"
                      disabled={deleting || (series.length === 0 && !trip)}
                      onClick={() => void deleteAllRepetitions()}
                      aria-label="Delete all repetitions"
                    >
                      {deleting && !deletingOccurrenceId
                        ? "Deleting…"
                        : `Delete (${series.length > 1 ? series.length : 1}) total`}
                    </button>
                  </div>
                </div>
                <ul>
                  {(series.length
                    ? series
                    : [{ id: trip.id, tripCode: trip.tripCode, travelDate: trip.travelDate, status: trip.status }]
                  ).map((row) => (
                    <li key={row.id}>
                      <span className="trip-cancel-row-date">
                        <CalendarDays size={17} aria-hidden="true" />
                        {new Date(row.travelDate).toLocaleDateString(locale, {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          timeZone: "UTC",
                        })}
                      </span>
                      <span className="trip-cancel-row-code">
                        {row.tripCode}
                        {row.id === trip.id && <small>Current trip</small>}
                      </span>
                      <button
                        className="trip-cancel-row-button"
                        type="button"
                        disabled={deleting}
                        onClick={() => void deleteOccurrence(row.id)}
                        aria-label={`Delete ${row.tripCode}`}
                      >
                        {deletingOccurrenceId === row.id ? "Deleting…" : "Delete"}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              {series.length > 1 && (
                <div className="trip-cancel-series-panel">
                  <div className="trip-cancel-section-heading">
                    <div>
                      <h3>Delete future repetitions</h3>
                      <p>Scheduled departures on or after the selected date will be deleted.</p>
                    </div>
                  </div>
                  <div className="trip-cancel-series-controls">
                    <label className="trip-cancel-date">
                      <span>Stop from date</span>
                      <input
                        type="date"
                        value={deleteStopDate}
                        onChange={(event) => setDeleteStopDate(event.target.value)}
                      />
                    </label>
                    <Button
                      variant="destructive"
                      disabled={
                        deleting ||
                        !deleteStopDate ||
                        !series.some((row) => row.travelDate.slice(0, 10) >= deleteStopDate)
                      }
                      onClick={() => void deleteRepetitions()}
                    >
                      {deleting && !deletingOccurrenceId ? "Deleting…" : "Delete repetitions"}
                    </Button>
                  </div>
                </div>
              )}
              {deleteError && (
                <div className="state-message state-error" role="alert">
                  {deleteError}
                </div>
              )}
            </div>
            <footer className="trip-cancel-actions">
              <Button variant="secondary" disabled={deleting} onClick={() => setDeleteOpen(false)}>
                Done
              </Button>
            </footer>
          </section>
        </div>
      )}
      {brochureUrl && <div className="trip-brochure-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setBrochureUrl(null); }}>
        <section className="trip-brochure-dialog" role="dialog" aria-modal="true" aria-labelledby="trip-brochure-title">
          <header><div><span>SHARE-READY PDF</span><h2 id="trip-brochure-title">{trip?.route.name ?? `${tripLabel} brochure`}</h2><p>Preview the brochure before sharing or downloading it.</p></div><button type="button" onClick={() => setBrochureUrl(null)} aria-label="Close brochure preview"><X size={20} /></button></header>
          <iframe src={brochureUrl} title={`${tripLabel} brochure PDF preview`} />
          <footer><Button variant="secondary" onClick={() => setBrochureUrl(null)}>Close preview</Button><a className="button button-primary" href={brochureUrl} download={`${trip?.tripCode ?? "trip"}-brochure.pdf`}><Download size={16} /> Download PDF</a></footer>
        </section>
      </div>}
      {duplicateOpen && trip && <DuplicateTripDialog trip={trip} onClose={() => setDuplicateOpen(false)} />}
      {shareOpen && trip && (
        <TripShareModal
          trip={trip}
          agencyName={user?.agencyId ? "Traos Transport" : "Traos Transport"}
          onClose={() => setShareOpen(false)}
        />
      )}
    </RecordPage>
  );
}
