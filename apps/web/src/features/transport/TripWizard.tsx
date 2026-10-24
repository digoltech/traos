"use client";
import { RequiredMark } from "../../ui/RequiredMark";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { PageHeader } from "../../ui/PageHeader";
import { RecordSkeleton } from "../../ui/Skeleton";
import { useAuth } from "../auth/components/AuthProvider";
import {
  createTrip,
  createRecurringTrips,
  previewRecurringTrips,
  getAgencies,
  getBranches,
  getBuses,
  getDrivers,
  getRoutes,
  getTrip,
  updateTrip,
  type Branch,
  type Bus,
  type Driver,
  type Route,
  type RecurringTripInput,
} from "../auth/services/api-client";
import "../../styles/trip-wizard.css";

type StopDraft = {
  place: string;
  arrivalTime: string;
  departureTime: string;
  notes: string;
};
type Draft = {
  type: "TRANSPORT" | "TOUR";
  agencyId: string;
  branchId: string;
  routeId: string;
  routeMode: "existing" | "new";
  routeName: string;
  routeCode: string;
  source: string;
  destination: string;
  tripCode: string;
  travelDate: string;
  departureTime: string;
  arrivalTime: string;
  busId: string;
  driverId: string;
  capacity: string;
  fare: string;
  status: string;
};
const steps = [
  "Trip type",
  "Route & locations",
  "Schedule",
  "Itinerary",
  "Review",
];
function localDateTime(value: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const part = (name: string) =>
    parts.find((item) => item.type === name)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}
function istTime(value: string) {
  return new Date(`${value}:00+05:30`);
}
const blankStop = (): StopDraft => ({
  place: "",
  arrivalTime: "",
  departureTime: "",
  notes: "",
});
function dayNumber(start: string, visit: string) {
  if (!start || !visit) return 1;
  return Math.max(
    1,
    Math.round(
      (Date.parse(`${visit.slice(0, 10)}T00:00:00Z`) -
        Date.parse(`${start.slice(0, 10)}T00:00:00Z`)) /
        86400000,
    ) + 1,
  );
}
function stayDays(start: string, end: string) {
  if (!start || !end) return 0;
  return Math.max(
    1,
    Math.ceil((istTime(end).getTime() - istTime(start).getTime()) / 86400000),
  );
}

export function TripWizard({ tripId }: { tripId?: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>({
    type: "TRANSPORT",
    agencyId: user?.agencyId ?? "",
    branchId: user?.branchId ?? "",
    routeId: "",
    routeMode: "existing",
    routeName: "",
    routeCode: "",
    source: "",
    destination: "",
    tripCode: "",
    travelDate: "",
    departureTime: "",
    arrivalTime: "",
    busId: "",
    driverId: "",
    capacity: "",
    fare: "0",
    status: "SCHEDULED",
  });
  const [stops, setStops] = useState<StopDraft[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [buses, setBuses] = useState<Bus[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [agencies, setAgencies] = useState<{ id: string; name: string }[]>([]);
  const [bookingCount, setBookingCount] = useState(0);
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const [repeatEndDate, setRepeatEndDate] = useState("");
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [recurrencePreview, setRecurrencePreview] = useState<
    Awaited<ReturnType<typeof previewRecurringTrips>>
  >([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const agencyId = user?.agencyId ?? draft.agencyId;
  const owner = user?.role === "AGENCY_ADMIN" || user?.role === "SUPER_ADMIN";
  const transportStyle = draft.type === "TRANSPORT" ? "selected" : "";
  const tourStyle = draft.type === "TOUR" ? "selected" : "";
  const repeatingTransport =
    draft.type === "TRANSPORT" && repeatWeekly && !tripId;
  const set = (key: keyof Draft, value: string) => {
    setRecurrencePreview([]);
    setDraft((d) => ({ ...d, [key]: value }));
  };
  useEffect(() => {
    let alive = true;
    void Promise.all([
      getRoutes({ limit: "100", status: tripId ? "" : "ACTIVE" }),
      getBuses({ limit: "100", status: tripId ? "" : "ACTIVE" }),
      getDrivers({ limit: "100", status: tripId ? "" : "ACTIVE" }),
      user?.agencyId
        ? getBranches(user.agencyId)
        : getAgencies().then(async (items) => {
            const agencies = items as { id: string; name: string }[];
            if (alive) setAgencies(agencies);
            return (
              await Promise.all(agencies.map((a) => getBranches(a.id)))
            ).flat();
          }),
      tripId ? getTrip(tripId) : Promise.resolve(null),
    ])
      .then(([routePage, busPage, driverPage, branchRows, trip]) => {
        if (!alive) return;
        setRoutes(routePage.data);
        setBuses(busPage.data);
        setDrivers(driverPage.data);
        setBranches(branchRows as Branch[]);
        if (trip) {
          setDraft({
            type: trip.type ?? "TRANSPORT",
            agencyId:
              (trip as typeof trip & { agencyId?: string }).agencyId ??
              user?.agencyId ??
              "",
            branchId: trip.branch.id,
            routeId: trip.route.id,
            routeMode: "existing",
            routeName: "",
            routeCode: "",
            source: trip.route.source,
            destination: trip.route.destination,
            tripCode: trip.tripCode,
            travelDate: trip.travelDate.slice(0, 10),
            departureTime: localDateTime(trip.departureTime),
            arrivalTime: localDateTime(trip.arrivalTime),
            busId: trip.bus?.id ?? "",
            driverId: trip.driver?.id ?? "",
            capacity: trip.capacity == null ? "" : String(trip.capacity),
            fare: String(trip.fare),
            status: trip.status,
          });
          setStops(
            (trip.itinerary ?? []).map((s) => ({
              place: s.place,
              arrivalTime: localDateTime(s.arrivalTime),
              departureTime: localDateTime(s.departureTime),
              notes: s.notes ?? "",
            })),
          );
          setBookingCount(trip._count?.bookings ?? 0);
        }
        setLoading(false);
      })
      .catch((cause) => {
        if (alive) {
          setError(
            cause instanceof Error ? cause.message : "Unable to load trip form",
          );
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [tripId, user?.agencyId]);
  const visibleRoutes = routes.filter(
    (r) =>
      !agencyId ||
      !(r as Route & { agencyId?: string }).agencyId ||
      (r as Route & { agencyId?: string }).agencyId === agencyId,
  );
  const selectedRoute = routes.find((r) => r.id === draft.routeId);
  const source =
    draft.routeMode === "new" ? draft.source : (selectedRoute?.source ?? "");
  const destination =
    draft.routeMode === "new"
      ? draft.destination
      : (selectedRoute?.destination ?? "");
  const time = (value: string) => istTime(value).getTime();
  function validate(index: number) {
    if (index >= 1) {
      if (!agencyId || !draft.branchId) return "Select an agency and branch.";
      if (draft.routeMode === "existing" && !draft.routeId)
        return "Select a route.";
      if (
        draft.routeMode === "new" &&
        (!owner ||
          !draft.routeName.trim() ||
          !draft.routeCode.trim() ||
          !draft.source.trim() ||
          !draft.destination.trim())
      )
        return "Enter a route name, code, start, and destination.";
    }
    if (index >= 2) {
      if (
        !draft.tripCode.trim() ||
        !draft.travelDate ||
        !draft.departureTime ||
        !draft.arrivalTime
      )
        return "Enter the trip code and departure and arrival times.";
      if (
        !Number.isFinite(time(draft.departureTime)) ||
        !Number.isFinite(time(draft.arrivalTime)) ||
        time(draft.arrivalTime) <= time(draft.departureTime)
      )
        return "Arrival must be after departure.";
      if (draft.travelDate !== draft.departureTime.slice(0, 10))
        return "Travel date must match departure date.";
      if (
        !draft.fare.trim() ||
        !Number.isFinite(Number(draft.fare)) ||
        Number(draft.fare) < 0
      )
        return "Enter a valid per-person fare.";
      if (draft.type === "TRANSPORT" && (!draft.busId || !draft.driverId))
        return "Select a bus and driver for transport.";
      if (
        draft.type === "TOUR" &&
        (!Number.isInteger(Number(draft.capacity)) ||
          Number(draft.capacity) < 1)
      )
        return "Enter a positive tour capacity.";
      if (
        repeatingTransport &&
        (draft.routeMode !== "existing" ||
          !repeatEndDate ||
          repeatEndDate < draft.travelDate ||
          weekdays.length === 0)
      )
        return "Weekly trips need a saved route, end date, and at least one weekday.";
    }
    if (index >= 3 && draft.type === "TOUR") {
      let previous = time(draft.departureTime);
      for (let i = 0; i < stops.length; i++) {
        const stop = stops[i];
        if (
          !stop.place.trim() ||
          !stop.arrivalTime ||
          !stop.departureTime ||
          !Number.isFinite(time(stop.arrivalTime)) ||
          !Number.isFinite(time(stop.departureTime)) ||
          time(stop.arrivalTime) < previous ||
          time(stop.departureTime) <= time(stop.arrivalTime) ||
          time(stop.departureTime) > time(draft.arrivalTime)
        )
          return `Check the place and times for itinerary stop ${i + 1}.`;
        previous = time(stop.departureTime);
      }
    }
    return "";
  }
  function next() {
    const issue = validate(step);
    if (issue) {
      setError(issue);
      return;
    }
    setError("");
    setStep((s) => Math.min(4, s + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function recurrencePayload(): RecurringTripInput {
    return {
      agencyId,
      branchId: draft.branchId,
      routeId: draft.routeId,
      busId: draft.busId,
      driverId: draft.driverId,
      tripCode: draft.tripCode.trim(),
      startDate: draft.travelDate,
      endDate: repeatEndDate,
      weekdays,
      departureTime: istTime(draft.departureTime).toISOString(),
      arrivalTime: istTime(draft.arrivalTime).toISOString(),
      fare: Number(draft.fare),
    };
  }
  async function save() {
    const issue = validate(3);
    if (issue) {
      setError(issue);
      return;
    }
    if (
      tripId &&
      draft.type === "TOUR" &&
      bookingCount &&
      !window.confirm(
        "This tour already has bookings. Changes to itinerary or timing will affect those travellers. Save changes?",
      )
    )
      return;
    setSaving(true);
    setError("");
    try {
      if (repeatingTransport) {
        if (!recurrencePreview.length) {
          setRecurrencePreview(
            await previewRecurringTrips(recurrencePayload()),
          );
          return;
        }
        const result = await createRecurringTrips(recurrencePayload());
        if (!result.created.length) {
          setError(
            result.skipped.map((s) => `${s.date}: ${s.reason}`).join(" · ") ||
              "No trips were created.",
          );
          return;
        }
        router.push("/dashboard/trips");
        router.refresh();
        return;
      }
      const payload = {
        agencyId,
        branchId: draft.branchId,
        type: draft.type,
        routeId: draft.routeMode === "existing" ? draft.routeId : undefined,
        newRoute:
          draft.routeMode === "new"
            ? {
                name: draft.routeName.trim(),
                code: draft.routeCode.trim(),
                source: draft.source.trim(),
                destination: draft.destination.trim(),
              }
            : undefined,
        tripCode: draft.tripCode.trim(),
        travelDate: new Date(`${draft.travelDate}T00:00:00.000Z`).toISOString(),
        departureTime: istTime(draft.departureTime).toISOString(),
        arrivalTime: istTime(draft.arrivalTime).toISOString(),
        busId: draft.busId || null,
        driverId: draft.driverId || null,
        capacity: draft.type === "TOUR" ? Number(draft.capacity) : undefined,
        fare: Number(draft.fare),
        status: draft.status,
        itinerary:
          draft.type === "TOUR"
            ? stops.map((s) => ({
                place: s.place.trim(),
                arrivalTime: istTime(s.arrivalTime).toISOString(),
                departureTime: istTime(s.departureTime).toISOString(),
                notes: s.notes.trim(),
              }))
            : [],
      };
      const saved = tripId
        ? await updateTrip(tripId, payload)
        : await createTrip(payload);
      router.push(`/dashboard/trips/${saved.id}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save trip");
    } finally {
      setSaving(false);
    }
  }
  if (loading) return <RecordSkeleton />;
  if (
    user &&
    user.role !== "SUPER_ADMIN" &&
    !user.permissions.includes(tripId ? "trip:update" : "trip:create")
  )
    return (
      <div className="state-message">
        You do not have permission to change trips.
      </div>
    );
  return (
    <div className="trip-wizard">
      <PageHeader
        eyebrow="OPERATIONS"
        title={tripId ? "Edit trip" : "Create trip"}
        description="Set up a transport service or a complete tour."
      />
      <ol className="trip-wizard-steps">
        {steps.map((name, index) => (
          <li
            key={name}
            className={index === step ? "active" : index < step ? "done" : ""}
          >
            <span>{index + 1}</span>
            {name}
          </li>
        ))}
      </ol>
      {error && (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      )}
      <Card className="trip-wizard-card">
        {step === 0 && (
          <>
            <h2>What kind of trip is this?</h2>
            <div className="trip-type-grid">
              <button
                type="button"
                className={transportStyle}
                disabled={Boolean(tripId && bookingCount)}
                onClick={() => set("type", "TRANSPORT")}
              >
                🚌 <strong>Transport trip</strong>
                <span>
                  Passengers choose bus seats and boarding and drop-off stops.
                </span>
              </button>
              <button
                type="button"
                className={tourStyle}
                disabled={Boolean(tripId && bookingCount)}
                onClick={() => set("type", "TOUR")}
              >
                🧭 <strong>Whole tour</strong>
                <span>
                  Travellers book the entire journey from start to finish.
                </span>
              </button>
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <h2>Route & locations</h2>
            <div className="record-form-grid">
              {user?.role === "SUPER_ADMIN" && (
                <label>
                  <span className="field-caption">
                    Agency
                    <RequiredMark required />
                  </span>
                  <select
                    required
                    value={draft.agencyId}
                    onChange={(e) => {
                      set("agencyId", e.target.value);
                      set("branchId", "");
                      set("routeId", "");
                    }}
                  >
                    <option value="">Select agency</option>
                    {agencies.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                <span className="field-caption">
                  Branch
                  <RequiredMark required />
                </span>
                <select
                  required
                  value={draft.branchId}
                  onChange={(e) => set("branchId", e.target.value)}
                >
                  <option value="">Select branch</option>
                  {branches
                    .filter((b) => !agencyId || b.agencyId === agencyId)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            <div className="trip-route-switch">
              <label>
                <input
                  name="route-mode"
                  type="radio"
                  checked={draft.routeMode === "existing"}
                  onChange={() => set("routeMode", "existing")}
                />{" "}
                Select saved route
              </label>
              {owner && !tripId && (
                <label>
                  <input
                    name="route-mode"
                    type="radio"
                    checked={draft.routeMode === "new"}
                    onChange={() => set("routeMode", "new")}
                  />{" "}
                  Create a route
                </label>
              )}
            </div>
            {draft.routeMode === "existing" ? (
              <div className="record-form-grid">
                <label>
                  <span className="field-caption">
                    Route
                    <RequiredMark required />
                  </span>
                  <select
                    required
                    value={draft.routeId}
                    onChange={(e) => set("routeId", e.target.value)}
                  >
                    <option value="">Select route</option>
                    {visibleRoutes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} · {r.source} → {r.destination}
                      </option>
                    ))}
                  </select>
                </label>
                {selectedRoute && (
                  <p className="trip-route-summary">
                    Start: <strong>{source}</strong>
                    <br />
                    Destination: <strong>{destination}</strong>
                  </p>
                )}
                {!owner && !visibleRoutes.length && (
                  <p>Ask your agency owner to create a reusable route.</p>
                )}
              </div>
            ) : (
              <div className="record-form-grid">
                <label>
                  <span className="field-caption">
                    Route name
                    <RequiredMark required />
                  </span>
                  <input
                    required
                    value={draft.routeName}
                    onChange={(e) => set("routeName", e.target.value)}
                  />
                </label>
                <label>
                  <span className="field-caption">
                    Route code
                    <RequiredMark required />
                  </span>
                  <input
                    required
                    value={draft.routeCode}
                    onChange={(e) => set("routeCode", e.target.value)}
                  />
                </label>
                <label>
                  <span className="field-caption">
                    Start location
                    <RequiredMark required />
                  </span>
                  <input
                    required
                    value={draft.source}
                    onChange={(e) => set("source", e.target.value)}
                  />
                </label>
                <label>
                  <span className="field-caption">
                    Destination
                    <RequiredMark required />
                  </span>
                  <input
                    required
                    value={draft.destination}
                    onChange={(e) => set("destination", e.target.value)}
                  />
                </label>
              </div>
            )}
          </>
        )}
        {step === 2 && (
          <>
            <h2>Schedule & availability</h2>
            <div className="record-form-grid">
              <label>
                <span className="field-caption">
                  Trip code
                  <RequiredMark required />
                </span>
                <input
                  required
                  value={draft.tripCode}
                  onChange={(e) => set("tripCode", e.target.value)}
                />
              </label>
              <label>
                <span className="field-caption">
                  Fare per person (INR)
                  <RequiredMark required />
                </span>
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.fare}
                  onChange={(e) => set("fare", e.target.value)}
                />
              </label>
              <label>
                <span className="field-caption">
                  Travel date
                  <RequiredMark required />
                </span>
                <input
                  required
                  type="date"
                  value={draft.travelDate}
                  onChange={(e) => set("travelDate", e.target.value)}
                />
              </label>
              <label>
                <span className="field-caption">
                  Departure
                  <RequiredMark required />
                </span>
                <input
                  required
                  type="datetime-local"
                  value={draft.departureTime}
                  onChange={(e) => set("departureTime", e.target.value)}
                />
              </label>
              <label>
                <span className="field-caption">
                  Arrival
                  <RequiredMark required />
                </span>
                <input
                  required
                  type="datetime-local"
                  value={draft.arrivalTime}
                  onChange={(e) => set("arrivalTime", e.target.value)}
                />
              </label>
              {draft.type === "TOUR" && (
                <label>
                  <span className="field-caption">
                    Traveller capacity
                    <RequiredMark required />
                  </span>
                  <input
                    required
                    type="number"
                    min="1"
                    step="1"
                    value={draft.capacity}
                    onChange={(e) => set("capacity", e.target.value)}
                  />
                </label>
              )}
              <label>
                <span className="field-caption">
                  Bus {draft.type === "TOUR" && "(optional)"}
                  <RequiredMark required={draft.type === "TRANSPORT"} />
                </span>
                <select
                  required={draft.type === "TRANSPORT"}
                  value={draft.busId}
                  onChange={(e) => set("busId", e.target.value)}
                >
                  <option value="">
                    {draft.type === "TOUR" ? "No bus assigned" : "Select bus"}
                  </option>
                  {buses
                    .filter(
                      (b) => !draft.branchId || b.branch.id === draft.branchId,
                    )
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.busNumber} · {b.registrationNumber}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                <span className="field-caption">
                  Driver {draft.type === "TOUR" && "(optional)"}
                  <RequiredMark required={draft.type === "TRANSPORT"} />
                </span>
                <select
                  required={draft.type === "TRANSPORT"}
                  value={draft.driverId}
                  onChange={(e) => set("driverId", e.target.value)}
                >
                  <option value="">
                    {draft.type === "TOUR"
                      ? "No driver assigned"
                      : "Select driver"}
                  </option>
                  {drivers
                    .filter(
                      (d) => !draft.branchId || d.branch.id === draft.branchId,
                    )
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.firstName} {d.lastName}
                      </option>
                    ))}
                </select>
              </label>
              {tripId && (
                <label>
                  Status
                  <select
                    value={draft.status}
                    onChange={(e) => set("status", e.target.value)}
                  >
                    {["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"].map(
                      (s) => (
                        <option key={s}>{s}</option>
                      ),
                    )}
                  </select>
                </label>
              )}
            </div>
          </>
        )}
        {step === 2 && draft.type === "TRANSPORT" && !tripId && (
          <section className="trip-recurrence">
            <label>
              <input
                type="checkbox"
                checked={repeatWeekly}
                onChange={(e) => {
                  setRepeatWeekly(e.target.checked);
                  setRecurrencePreview([]);
                }}
              />{" "}
              Repeat weekly
            </label>
            {repeatWeekly && (
              <>
                <p className="muted">
                  Weekly trips use a saved route. Enter the first departure date
                  above.
                </p>
                <label>
                  <span className="field-caption">
                    Repeat until
                    <RequiredMark required />
                  </span>
                  <input
                    required
                    type="date"
                    min={draft.travelDate}
                    value={repeatEndDate}
                    onChange={(e) => {
                      setRepeatEndDate(e.target.value);
                      setRecurrencePreview([]);
                    }}
                  />
                </label>
                <fieldset>
                  <legend>Days of week</legend>
                  <div className="trip-weekdays">
                    {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                      (day, index) => (
                        <label key={day}>
                          <input
                            type="checkbox"
                            checked={weekdays.includes(index)}
                            onChange={(e) => {
                              setWeekdays((rows) =>
                                e.target.checked
                                  ? [...rows, index].sort()
                                  : rows.filter((x) => x !== index),
                              );
                              setRecurrencePreview([]);
                            }}
                          />{" "}
                          {day}
                        </label>
                      ),
                    )}
                  </div>
                </fieldset>
              </>
            )}
          </section>
        )}
        {step === 3 && (
          <>
            <h2>
              {draft.type === "TOUR" ? "Day-by-day itinerary" : "Route stops"}
            </h2>
            {draft.type === "TOUR" ? (
              <>
                <p className="muted">
                  Optional. Add each place with its arrival, departure, and stay
                  notes.
                </p>
                {stops.map((stop, index) => (
                  <div className="trip-stop-card" key={index}>
                    <div className="trip-stop-heading">
                      <strong>
                        Stop {index + 1}
                        {stop.arrivalTime && draft.departureTime
                          ? ` · Day ${dayNumber(draft.departureTime, stop.arrivalTime)}`
                          : ""}
                        {stop.arrivalTime && stop.departureTime
                          ? ` · ${stayDays(stop.arrivalTime, stop.departureTime)} day(s)`
                          : ""}
                      </strong>
                      <button
                        type="button"
                        onClick={() =>
                          setStops((rows) => rows.filter((_, i) => i !== index))
                        }
                      >
                        Remove
                      </button>
                    </div>
                    <div className="record-form-grid">
                      <label>
                        <span className="field-caption">
                          Place
                          <RequiredMark required />
                        </span>
                        <input
                          required
                          value={stop.place}
                          onChange={(e) =>
                            setStops((rows) =>
                              rows.map((r, i) =>
                                i === index
                                  ? { ...r, place: e.target.value }
                                  : r,
                              ),
                            )
                          }
                        />
                      </label>
                      <label>
                        <span className="field-caption">
                          Arrival
                          <RequiredMark required />
                        </span>
                        <input
                          required
                          type="datetime-local"
                          value={stop.arrivalTime}
                          onChange={(e) =>
                            setStops((rows) =>
                              rows.map((r, i) =>
                                i === index
                                  ? { ...r, arrivalTime: e.target.value }
                                  : r,
                              ),
                            )
                          }
                        />
                      </label>
                      <label>
                        <span className="field-caption">
                          Departure
                          <RequiredMark required />
                        </span>
                        <input
                          required
                          type="datetime-local"
                          value={stop.departureTime}
                          onChange={(e) =>
                            setStops((rows) =>
                              rows.map((r, i) =>
                                i === index
                                  ? { ...r, departureTime: e.target.value }
                                  : r,
                              ),
                            )
                          }
                        />
                      </label>
                      <label>
                        Stay notes
                        <input
                          value={stop.notes}
                          onChange={(e) =>
                            setStops((rows) =>
                              rows.map((r, i) =>
                                i === index
                                  ? { ...r, notes: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          placeholder="Optional"
                        />
                      </label>
                    </div>
                  </div>
                ))}
                <Button
                  type="button"
                  onClick={() => setStops((rows) => [...rows, blankStop()])}
                >
                  Add itinerary stop
                </Button>
              </>
            ) : (
              <p className="muted">
                Transport boarding and drop-off stops belong to the reusable
                route. Manage them from the route record. A route created here
                includes start and destination boarding points.
              </p>
            )}
          </>
        )}
        {step === 4 && (
          <>
            <h2>Review trip</h2>
            <dl className="trip-review">
              <div>
                <dt>Type</dt>
                <dd>{draft.type === "TOUR" ? "Whole tour" : "Transport"}</dd>
              </div>
              <div>
                <dt>Route</dt>
                <dd>
                  {draft.routeMode === "new"
                    ? draft.routeName
                    : selectedRoute?.name}{" "}
                  · {source} → {destination}
                </dd>
              </div>
              <div>
                <dt>Schedule</dt>
                <dd>
                  {draft.departureTime} → {draft.arrivalTime}
                </dd>
              </div>
              <div>
                <dt>Fare</dt>
                <dd>₹{draft.fare} per person</dd>
              </div>
              {draft.type === "TOUR" && (
                <>
                  <div>
                    <dt>Capacity</dt>
                    <dd>{draft.capacity} travellers</dd>
                  </div>
                  <div>
                    <dt>Itinerary</dt>
                    <dd>
                      {stops.length
                        ? `${stops.length} stops`
                        : "No stops added"}
                    </dd>
                  </div>
                </>
              )}
            </dl>
            {draft.type === "TOUR" &&
              stops.map((s, i) => (
                <p key={i}>
                  Day {dayNumber(draft.departureTime, s.arrivalTime)} ·{" "}
                  {s.place} · {s.arrivalTime} → {s.departureTime} ·{" "}
                  {stayDays(s.arrivalTime, s.departureTime)} day(s)
                </p>
              ))}
            {Boolean(tripId && bookingCount && draft.type === "TOUR") && (
              <p className="trip-warning">
                This tour has {bookingCount} booking(s). Travellers may be
                affected by schedule or itinerary changes.
              </p>
            )}
          </>
        )}
        {step === 4 && repeatingTransport && recurrencePreview.length > 0 && (
          <div className="trip-recurrence">
            <strong>
              {recurrencePreview.filter((x) => x.create).length} trips can be
              created; {recurrencePreview.filter((x) => !x.create).length}{" "}
              skipped
            </strong>
            <ol>
              {recurrencePreview.map((x) => (
                <li key={x.date}>
                  {x.date} · {x.tripCode}
                  {x.reason ? ` · ${x.reason}` : ""}
                </li>
              ))}
            </ol>
          </div>
        )}
        <div className="trip-wizard-actions">
          <Link
            className="button button-secondary"
            href={tripId ? `/dashboard/trips/${tripId}` : "/dashboard/trips"}
          >
            Cancel
          </Link>
          {step > 0 && (
            <Button
              type="button"
              onClick={() => {
                setError("");
                setStep((s) => s - 1);
              }}
            >
              Back
            </Button>
          )}
          {step < 4 ? (
            <Button type="button" onClick={next}>
              Continue
            </Button>
          ) : (
            <Button type="button" onClick={() => void save()} disabled={saving}>
              {saving
                ? "Saving…"
                : tripId
                  ? "Save changes"
                  : repeatingTransport
                    ? recurrencePreview.length
                      ? "Create valid trips"
                      : "Preview weekly trips"
                    : "Create trip"}
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
