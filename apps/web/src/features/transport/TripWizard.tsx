"use client";
import { RequiredMark } from "../../ui/RequiredMark";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FormError } from "../../ui/FormError";
import { useStepFocus } from "../../ui/useStepFocus";
import { StepProgress } from "../../ui/StepProgress";
import {
  BusFront,
  CalendarDays,
  ChevronRight,
  Compass,
  LockKeyhole,
} from "lucide-react";
import {
  WeeklyScheduleModal,
  weekDays,
  type WeeklySchedule,
} from "./WeeklyScheduleModal";
import { useRouter } from "next/navigation";
import { cn } from "../../lib/utils";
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
import "../../styles/trip-review.css";
import { generateRouteCode } from "./route-code";
import { LocationInput } from "../../ui/LocationInput";
import { ItineraryPreview } from "./ItineraryPreview";
import { moveStopToDay } from "./itinerary-preview";
import { TripReview } from "./TripReview";
import { TripCreated, type TripCreationResult } from "./TripCreated";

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
function localDateTime(value: string | null) {
  if (!value) return "";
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
  const [step, setStep] = useState(() => {
    if (typeof window !== "undefined" && !tripId) {
      const stepParam = new URLSearchParams(window.location.search).get("step");
      const num = Number(stepParam);
      if (!Number.isNaN(num) && num >= 0 && num <= 4) return num;
    }
    return 0;
  });
  const panelRef = useStepFocus(step);
  const [draft, setDraft] = useState<Draft>(() => {
    let initialType: "TRANSPORT" | "TOUR" = "TRANSPORT";
    if (typeof window !== "undefined" && !tripId) {
      const typeParam = new URLSearchParams(window.location.search).get("type");
      if (typeParam === "tour" || typeParam === "tour-packages" || typeParam === "packages") {
        initialType = "TOUR";
      }
    }
    return {
      type: initialType,
      agencyId: user?.agencyId ?? "",
      branchId: user?.branchId ?? "",
      routeId: "",
      routeMode: "existing",
      routeName: "",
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
    };
  });

  function updateUrl(newType: "TRANSPORT" | "TOUR", newStep: number) {
    if (tripId || typeof window === "undefined") return;
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set("type", newType === "TOUR" ? "tour-packages" : "transport");
    if (newStep > 0) {
      nextUrl.searchParams.set("step", String(newStep));
    } else {
      nextUrl.searchParams.delete("step");
    }
    window.history.pushState(null, "", nextUrl.pathname + nextUrl.search);
  }

  useEffect(() => {
    if (tripId) return;
    const onPop = () => {
      const params = new URLSearchParams(window.location.search);
      const typeParam = params.get("type");
      if (typeParam === "tour" || typeParam === "tour-packages" || typeParam === "packages") {
        setDraft((d) => (d.type !== "TOUR" ? { ...d, type: "TOUR" } : d));
      } else if (typeParam === "transport" || typeParam === "standard") {
        setDraft((d) => (d.type !== "TRANSPORT" ? { ...d, type: "TRANSPORT" } : d));
      }
      const stepParam = Number(params.get("step"));
      if (!Number.isNaN(stepParam) && stepParam >= 0 && stepParam <= 4) {
        setStep(stepParam);
      } else {
        setStep(0);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [tripId]);

  const [stops, setStops] = useState<StopDraft[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [buses, setBuses] = useState<Bus[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [agencies, setAgencies] = useState<{ id: string; name: string }[]>([]);
  const [bookingCount, setBookingCount] = useState(0);
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const [weekly, setWeekly] = useState<WeeklySchedule>({
    weekdays: [],
    endDate: "",
    dayTimings: [],
  });
  const [weeklyOpen, setWeeklyOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const saveInFlight = useRef(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { weekdays, endDate: repeatEndDate } = weekly;
  const [recurrencePreview, setRecurrencePreview] = useState<
    Awaited<ReturnType<typeof previewRecurringTrips>>
  >([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<TripCreationResult | null>(null);
  const [error, setError] = useState("");
  const agencyId = user?.agencyId ?? draft.agencyId;
  const owner = user?.role === "AGENCY_ADMIN" || user?.role === "SUPER_ADMIN";
  const transportStyle = draft.type === "TRANSPORT" ? "selected" : "";
  const tourStyle = draft.type === "TOUR" ? "selected" : "";
  const repeatingTransport =
    draft.type === "TRANSPORT" && repeatWeekly && !tripId;
  const set = (key: keyof Draft, value: string) => {
    setRecurrencePreview([]);
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
    setError("");
    if (key === "type") {
      updateUrl(value as "TRANSPORT" | "TOUR", step);
    }
    setDraft((d) => ({
      ...d,
      [key]: value,
      ...(key === "branchId" ? { busId: "", driverId: "" } : {}),
      ...(key === "travelDate" && d.departureTime && value
        ? { departureTime: `${value}T${d.departureTime.slice(11)}` }
        : {}),
      ...(key === "departureTime" && value
        ? { travelDate: value.slice(0, 10) }
        : {}),
    }));
  };
  const fieldError = (key: string) =>
    fieldErrors[key] ? (
      <span id={`trip-error-${key}`} className="trip-field-error">
        {fieldErrors[key]}
      </span>
    ) : null;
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
        if (!tripId)
          setDraft((current) => ({
            ...current,
            tripCode: `TRP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
          }));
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
  const currentBranch = branches.find(
    (branch) =>
      branch.id === user?.branchId &&
      (!agencyId || branch.agencyId === agencyId),
  );
  const routeCode = generateRouteCode(
    draft.source,
    draft.destination,
    draft.type === "TOUR",
    visibleRoutes.map((route) => route.code),
  );
  const source =
    draft.routeMode === "new" ? draft.source : (selectedRoute?.source ?? "");
  const destination =
    draft.routeMode === "new"
      ? draft.destination
      : (selectedRoute?.destination ?? "");
  const time = (value: string) => istTime(value).getTime();
  function validate(index: number) {
    const errors: Record<string, string> = {};
    if (index >= 1) {
      if (!agencyId) errors.agencyId = "Select an agency.";
      if (draft.routeMode === "existing" && !draft.routeId)
        errors.routeId = "Select a saved route.";
      if (draft.routeMode === "new") {
        for (const [key, label] of [
          ["routeName", "route name"],
          ["source", "start location"],
        ] as const) {
          if (!draft[key].trim()) errors[key] = `Enter the ${label}.`;
        }
        if (draft.type === "TRANSPORT" && !draft.destination.trim())
          errors.destination = "Enter the destination.";
      }
    }
    if (index >= 2) {
      if (!draft.travelDate) errors.travelDate = "Choose a travel date.";
      if (!draft.departureTime || !Number.isFinite(time(draft.departureTime)))
        errors.departureTime = "Enter a departure date and time.";
      if (
        draft.arrivalTime &&
        (!Number.isFinite(time(draft.arrivalTime)) ||
          time(draft.arrivalTime) <= time(draft.departureTime))
      )
        errors.arrivalTime =
          "Arrival must be after departure. Check the date for overnight trips.";
      if (
        !draft.fare.trim() ||
        !Number.isFinite(Number(draft.fare)) ||
        Number(draft.fare) < 0
      )
        errors.fare = "Enter a fare of zero or more.";
      if (
        draft.type === "TOUR" &&
        draft.capacity.trim() !== "" &&
        (!Number.isInteger(Number(draft.capacity)) ||
          Number(draft.capacity) < 1)
      )
        errors.capacity = "Enter a capacity of at least one traveller.";
      if (
        repeatingTransport &&
        (draft.routeMode !== "existing" ||
          !weekdays.length ||
          (repeatEndDate && repeatEndDate < draft.travelDate))
      )
        errors.weekly =
          "Choose a saved route and at least one service day. The end date cannot be before the travel date.";
    }
    if (index >= 3 && draft.type === "TOUR") {
      let previous = time(draft.departureTime);
      stops.forEach((stop, i) => {
        if (
          !stop.place.trim() ||
          !stop.arrivalTime ||
          !stop.departureTime ||
          !Number.isFinite(time(stop.arrivalTime)) ||
          !Number.isFinite(time(stop.departureTime)) ||
          time(stop.arrivalTime) < previous ||
          time(stop.departureTime) <= time(stop.arrivalTime) ||
          (draft.arrivalTime &&
            time(stop.departureTime) > time(draft.arrivalTime))
        )
          errors[`stop-${i}`] =
            `Stop ${i + 1}: enter a place and ordered times within the trip.`;
        previous = time(stop.departureTime);
      });
    }
    setFieldErrors(errors);
    return Object.values(errors).length
      ? "Please check the highlighted fields before continuing."
      : "";
  }
  function next() {
    const issue = validate(step);
    if (issue) {
      setError(issue);
      return;
    }
    setError("");
    const nextStep = Math.min(4, step + 1);
    setStep(nextStep);
    updateUrl(draft.type, nextStep);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function recurrencePayload(): RecurringTripInput {
    const effectiveBranchId =
      draft.branchId ||
      user?.branchId ||
      branches.find((b) => !agencyId || b.agencyId === agencyId)?.id ||
      "";
    return {
      agencyId,
      branchId: effectiveBranchId,
      routeId: draft.routeId,
      busId: draft.busId || null,
      driverId: draft.driverId || null,
      tripCode: draft.tripCode.trim(),
      startDate: draft.travelDate,
      endDate: repeatEndDate || undefined,
      dayTimings: weekly.dayTimings,
      weekdays,
      departureTime: istTime(draft.departureTime).toISOString(),
      arrivalTime: draft.arrivalTime
        ? istTime(draft.arrivalTime).toISOString()
        : null,
      fare: Number(draft.fare),
    };
  }
  async function save() {
    if (saveInFlight.current || created) return;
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
    saveInFlight.current = true;
    setSaving(true);
    setError("");
    try {
      const effectiveBranchId =
        draft.branchId ||
        user?.branchId ||
        branches.find((b) => !agencyId || b.agencyId === agencyId)?.id ||
        "";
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
        setCreated({
          tripId: result.created[0].id,
          tripCode: result.created[0].tripCode,
          count: result.created.length,
          departure: localDateTime(result.created[0].departureTime),
          skipped: result.skipped,
        });
        return;
      }
      const payload = {
        agencyId,
        branchId: effectiveBranchId,
        type: draft.type,
        routeId: draft.routeMode === "existing" ? draft.routeId : undefined,
        newRoute:
          draft.routeMode === "new"
            ? {
                name: draft.routeName.trim(),
                code: routeCode,
                source: draft.source.trim(),
                destination: draft.destination.trim(),
              }
            : undefined,
        tripCode: draft.tripCode.trim(),
        travelDate: new Date(`${draft.travelDate}T00:00:00.000Z`).toISOString(),
        departureTime: istTime(draft.departureTime).toISOString(),
        arrivalTime: draft.arrivalTime
          ? istTime(draft.arrivalTime).toISOString()
          : null,
        busId: draft.busId || null,
        driverId: draft.driverId || null,
        capacity:
          draft.type === "TOUR"
            ? draft.capacity.trim()
              ? Number(draft.capacity)
              : null
            : undefined,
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
      if (tripId) {
        router.push(`/dashboard/trips/${saved.id}`);
        router.refresh();
      } else {
        setCreated({
          tripId: saved.id,
          tripCode: saved.tripCode,
          count: 1,
          skipped: [],
        });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save trip");
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  }
  if (loading) return <RecordSkeleton />;
  if (created)
    return (
      <TripCreated
        result={created}
        source={source}
        destination={destination}
        routeName={
          draft.routeMode === "new"
            ? draft.routeName
            : (selectedRoute?.name ?? "Trip")
        }
        departure={created.departure || draft.departureTime}
      />
    );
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
    <div ref={panelRef} className="trip-wizard step-form-panel">
      <PageHeader
        eyebrow="OPERATIONS"
        title={tripId ? "Edit trip" : "Create trip"}
        description="Plan your route, set the schedule, and review everything before creating your trip."
      />
      <StepProgress
        steps={steps}
        current={step}
        label="Trip setup steps"
        busy={saving}
        onStepChange={(index) => {
          setStep(index);
          updateUrl(draft.type, index);
          setError("");
          setFieldErrors({});
        }}
      />
      <FormError message={error}>
        {Object.keys(fieldErrors).length > 0 && (
          <ul>
            {Object.entries(fieldErrors).map(([key, message]) => (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => {
                    const targetStep = [
                      "agencyId",
                      "branchId",
                      "routeId",
                      "routeName",
                      "routeCode",
                      "source",
                      "destination",
                    ].includes(key)
                      ? 1
                      : key.startsWith("stop-")
                        ? 3
                        : 2;
                    setStep(targetStep);
                    updateUrl(draft.type, targetStep);
                    requestAnimationFrame(() =>
                      formRef.current
                        ?.querySelector<HTMLElement>(
                          key.startsWith("stop-")
                            ? `[data-stop-error="${key.slice(5)}"]`
                            : `[name="${key}"]`,
                        )
                        ?.focus(),
                    );
                  }}
                >
                  {message}
                </button>
              </li>
            ))}
          </ul>
        )}
      </FormError>
      <Card className="trip-wizard-card">
        <div className="trip-step-caption">
          STEP {step + 1} OF 5{" "}
          <span>{tripId ? "Update trip details" : "New trip setup"}</span>
        </div>
        <form
          ref={formRef}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (step < 4) next();
            else void save();
          }}
        >
          {step === 0 && (
            <>
              <h2>What kind of trip is this?</h2>
              <p className="trip-section-description">
                Choose how travellers will book. Use Transport for a bus service
                with seat bookings, or Tour packages for a complete journey with a
                shared itinerary and traveller capacity.
              </p>
              <div className="trip-type-grid">
                <button
                  type="button"
                  className={transportStyle}
                  aria-pressed={draft.type === "TRANSPORT"}
                  disabled={Boolean(tripId && bookingCount)}
                  onClick={() => set("type", "TRANSPORT")}
                >
                  <BusFront size={30} aria-hidden="true" />{" "}
                  <strong>Transport trip</strong>
                  <span>
                    Passengers book individual bus seats and choose where to
                    board and get off along a saved route. Best for city-to-city
                    services. You can schedule a single departure or repeat it
                    weekly.
                  </span>
                </button>
                <button
                  type="button"
                  className={tourStyle}
                  aria-pressed={draft.type === "TOUR"}
                  disabled={Boolean(tripId && bookingCount)}
                  onClick={() => set("type", "TOUR")}
                >
                  <Compass size={30} aria-hidden="true" />{" "}
                  <strong>Tour packages</strong>
                  <span>
                    Travellers book the complete journey at a per-person fare.
                    Set traveller capacity and add multiple places, stays, and
                    visit times to the itinerary. Best for sightseeing packages
                    and round trips; a single destination is optional.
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
                      name="agencyId"
                      aria-invalid={Boolean(fieldErrors.agencyId)}
                      aria-describedby={
                        fieldErrors.agencyId ? "trip-error-agencyId" : undefined
                      }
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
                    {fieldError("agencyId")}
                  </label>
                )}
                <label>
                  <span className="field-caption">
                    Branch
                    <span style={{ fontWeight: 400, color: "var(--muted)", textTransform: "none" }}> (Optional)</span>
                  </span>
                  <select
                    name="branchId"
                    aria-invalid={Boolean(fieldErrors.branchId)}
                    aria-describedby={
                      fieldErrors.branchId ? "trip-error-branchId" : undefined
                    }
                    value={draft.branchId}
                    onChange={(e) => set("branchId", e.target.value)}
                  >
                    <option value="">
                      {currentBranch
                        ? `Default: ${currentBranch.name} (Current branch)`
                        : "Select branch (Optional)"}
                    </option>
                    {branches
                      .filter((b) => !agencyId || b.agencyId === agencyId)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                          {b.id === user?.branchId ? " · Current" : ""}
                        </option>
                      ))}
                  </select>
                  {currentBranch && (
                    <div style={{ marginTop: "8px" }}>
                      <button
                        type="button"
                        className={cn(
                          "branch-capsule-badge",
                          (!draft.branchId || draft.branchId === currentBranch.id) && "active",
                        )}
                        onClick={() => set("branchId", currentBranch.id)}
                        title="Click to select your current branch"
                      >
                        <span className="branch-capsule-dot" />
                        <span>
                          Current Branch: <strong>{currentBranch.name}</strong>
                        </span>
                        {!draft.branchId || draft.branchId === currentBranch.id ? (
                          <span className="branch-capsule-check">✓ Active</span>
                        ) : (
                          <span className="branch-capsule-action">Click to select</span>
                        )}
                      </button>
                    </div>
                  )}
                  {fieldError("branchId")}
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
                      name="routeId"
                      aria-invalid={Boolean(fieldErrors.routeId)}
                      aria-describedby={
                        fieldErrors.routeId ? "trip-error-routeId" : undefined
                      }
                      value={draft.routeId}
                      onChange={(e) => set("routeId", e.target.value)}
                    >
                      <option value="">Select route</option>
                      {visibleRoutes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} · {r.source} →{" "}
                          {r.destination || "Multiple locations"}
                        </option>
                      ))}
                    </select>
                    {fieldError("routeId")}
                  </label>
                  {selectedRoute && (
                    <p className="trip-route-summary">
                      Start: <strong>{source}</strong>
                      <br />
                      Destination:{" "}
                      <strong>
                        {destination || "Multiple locations — see itinerary"}
                      </strong>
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
                      name="routeName"
                      aria-invalid={Boolean(fieldErrors.routeName)}
                      aria-describedby={
                        fieldErrors.routeName
                          ? "trip-error-routeName"
                          : undefined
                      }
                      value={draft.routeName}
                      onChange={(e) => set("routeName", e.target.value)}
                    />
                    {fieldError("routeName")}
                  </label>
                  <label>
                    <span className="field-caption">
                      Route code
                      <LockKeyhole size={13} aria-hidden="true" />
                    </span>
                    <input
                      readOnly
                      name="routeCode"
                      aria-describedby="route-code-help"
                      value={routeCode}
                      placeholder="Generated from locations"
                    />
                    <span id="route-code-help" className="trip-field-help">
                      Generated automatically from the start and destination.
                      Whole tours without a destination use the start and TOUR.
                    </span>
                  </label>
                  <label>
                    <span className="field-caption">
                      Start location
                      <RequiredMark required />
                    </span>
                    <LocationInput
                      required
                      name="source"
                      aria-invalid={Boolean(fieldErrors.source)}
                      aria-describedby={
                        fieldErrors.source ? "trip-error-source" : undefined
                      }
                      value={draft.source}
                      onValueChange={(value) => set("source", value)}
                    />
                    {fieldError("source")}
                  </label>
                  <label>
                    <span className="field-caption">
                      Destination
                      {draft.type === "TOUR" ? (
                        <small>Optional</small>
                      ) : (
                        <RequiredMark required />
                      )}
                    </span>
                    <LocationInput
                      required={draft.type === "TRANSPORT"}
                      name="destination"
                      aria-invalid={Boolean(fieldErrors.destination)}
                      aria-describedby={
                        fieldErrors.destination
                          ? "trip-error-destination"
                          : draft.type === "TOUR"
                            ? "trip-destination-help"
                            : undefined
                      }
                      value={draft.destination}
                      onValueChange={(value) => set("destination", value)}
                    />
                    {fieldError("destination")}
                    {draft.type === "TOUR" && (
                      <span
                        id="trip-destination-help"
                        className="trip-field-help"
                      >
                        Leave blank for a round trip or a journey with multiple
                        locations. Add the places you will visit in Itinerary.
                      </span>
                    )}
                  </label>
                </div>
              )}
            </>
          )}
          {step === 2 && (
            <>
              <h2>Schedule & availability</h2>
              <p className="trip-section-description">
                Set the departure and fare. Arrival, bus, and driver can be
                added later. All times are in IST.
              </p>
              <div className="record-form-grid">
                <label>
                  <span className="field-caption">
                    Trip code
                    <LockKeyhole size={13} aria-hidden="true" />
                  </span>
                  <input
                    readOnly
                    value={draft.tripCode}
                    aria-describedby="trip-code-help"
                  />
                  <span id="trip-code-help" className="trip-field-help">
                    Generated automatically. This code cannot be edited.
                  </span>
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
                    name="fare"
                    aria-invalid={Boolean(fieldErrors.fare)}
                    aria-describedby={
                      fieldErrors.fare ? "trip-error-fare" : undefined
                    }
                    value={draft.fare}
                    onChange={(e) => set("fare", e.target.value)}
                  />
                  {fieldError("fare")}
                </label>
                <label>
                  <span className="field-caption">
                    Travel date
                    <RequiredMark required />
                  </span>
                  <input
                    required
                    type="date"
                    name="travelDate"
                    aria-invalid={Boolean(fieldErrors.travelDate)}
                    aria-describedby={
                      fieldErrors.travelDate
                        ? "trip-error-travelDate"
                        : undefined
                    }
                    value={draft.travelDate}
                    onChange={(e) => set("travelDate", e.target.value)}
                  />
                  {fieldError("travelDate")}
                </label>
                <label>
                  <span className="field-caption">
                    Departure
                    <RequiredMark required />
                  </span>
                  <input
                    required
                    type="datetime-local"
                    name="departureTime"
                    aria-invalid={Boolean(fieldErrors.departureTime)}
                    aria-describedby={
                      fieldErrors.departureTime
                        ? "trip-error-departureTime"
                        : undefined
                    }
                    value={draft.departureTime}
                    onChange={(e) => set("departureTime", e.target.value)}
                  />
                  {fieldError("departureTime")}
                </label>
                <label>
                  <span className="field-caption">
                    Destination arrival <small>Optional</small>
                  </span>
                  <input
                    type="datetime-local"
                    min={draft.departureTime}
                    name="arrivalTime"
                    aria-invalid={Boolean(fieldErrors.arrivalTime)}
                    aria-describedby={
                      fieldErrors.arrivalTime
                        ? "trip-error-arrivalTime"
                        : undefined
                    }
                    value={draft.arrivalTime}
                    onChange={(e) => set("arrivalTime", e.target.value)}
                  />
                  {fieldError("arrivalTime")}
                </label>
                {draft.type === "TOUR" && (
                  <label>
                    <span className="field-caption">
                      Traveller capacity
                      <small>Optional</small>
                    </span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      name="capacity"
                      aria-invalid={Boolean(fieldErrors.capacity)}
                      aria-describedby={
                        fieldErrors.capacity
                          ? "trip-error-capacity"
                          : "trip-capacity-help"
                      }
                      value={draft.capacity}
                      onChange={(e) => set("capacity", e.target.value)}
                    />
                    {fieldError("capacity")}
                    <span id="trip-capacity-help" className="trip-field-help">
                      Leave blank for no fixed traveller limit. Set a number to
                      limit bookings.
                    </span>
                  </label>
                )}
                <label>
                  <span className="field-caption">
                    Bus <small>Optional</small>
                  </span>
                  <select
                    name="busId"
                    aria-invalid={Boolean(fieldErrors.busId)}
                    aria-describedby={
                      fieldErrors.busId ? "trip-error-busId" : undefined
                    }
                    value={draft.busId}
                    onChange={(e) => set("busId", e.target.value)}
                  >
                    <option value="">Assign a bus later</option>
                    {buses
                      .filter(
                        (b) =>
                          !draft.branchId || b.branch.id === draft.branchId,
                      )
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.busNumber} · {b.registrationNumber}
                        </option>
                      ))}
                  </select>
                  {fieldError("busId")}
                </label>
                <label>
                  <span className="field-caption">
                    Driver <small>Optional</small>
                  </span>
                  <select
                    name="driverId"
                    aria-invalid={Boolean(fieldErrors.driverId)}
                    aria-describedby={
                      fieldErrors.driverId ? "trip-error-driverId" : undefined
                    }
                    value={draft.driverId}
                    onChange={(e) => set("driverId", e.target.value)}
                  >
                    <option value="">Assign a driver later</option>
                    {drivers
                      .filter(
                        (d) =>
                          !draft.branchId || d.branch.id === draft.branchId,
                      )
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.firstName} {d.lastName}
                        </option>
                      ))}
                  </select>
                  {fieldError("driverId")}
                </label>
                {tripId && (
                  <label>
                    Status
                    <select
                      value={draft.status}
                      onChange={(e) => set("status", e.target.value)}
                    >
                      {[
                        "SCHEDULED",
                        "IN_PROGRESS",
                        "COMPLETED",
                        "CANCELLED",
                      ].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </>
          )}
          {step === 2 &&
            !draft.arrivalTime &&
            (draft.busId || draft.driverId) && (
              <p className="trip-warning">
                An assigned bus or driver stays reserved until an arrival time
                is added or the trip is completed. Add arrival times to reuse
                the same assignment across weekly trips.
              </p>
            )}
          {step === 2 && draft.type === "TRANSPORT" && !tripId && (
            <section className="trip-recurrence trip-repeat-summary">
              <span className="trip-icon">
                <CalendarDays size={22} />
              </span>
              <div>
                <strong>
                  {repeatWeekly
                    ? "Weekly schedule"
                    : "Run this trip every week"}
                </strong>
                <p>
                  {repeatWeekly
                    ? `${weekdays.map((day) => weekDays[day].slice(0, 3)).join(", ")} / ${repeatEndDate ? `Until ${repeatEndDate}` : "Next 4 weeks"}`
                    : "Choose service days and optional times in the weekly schedule."}
                </p>
                {fieldError("weekly")}
              </div>
              <Button
                name="weekly"
                variant="secondary"
                onClick={() => setWeeklyOpen(true)}
              >
                {repeatWeekly ? "Edit schedule" : "Repeat weekly"}
              </Button>
              {repeatWeekly && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setRepeatWeekly(false);
                    setRecurrencePreview([]);
                  }}
                >
                  Remove
                </Button>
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
                    Plan each day by adding the places you will visit, arrival
                    and departure dates, and activities or stay notes. Add
                    multiple stops on the same day or use Add next day. Your
                    day-by-day preview updates below, including overnight stays.
                  </p>
                  {stops.map((stop, index) => (
                    <div className="trip-stop-card" key={index}>
                      <div tabIndex={-1} data-stop-error={index}>
                        {fieldError(`stop-${index}`)}
                      </div>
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
                            setStops((rows) =>
                              rows.filter((_, i) => i !== index),
                            )
                          }
                        >
                          Remove
                        </button>
                      </div>
                      <div className="record-form-grid">
                        <label>
                          <span className="field-caption">Day of trip</span>
                          <input
                            type="number"
                            min="1"
                            max="730"
                            step="1"
                            value={
                              stop.arrivalTime
                                ? dayNumber(
                                    draft.departureTime,
                                    stop.arrivalTime,
                                  )
                                : ""
                            }
                            placeholder="Choose a day"
                            onChange={(event) => {
                              const day = Number(event.target.value);
                              setStops((rows) =>
                                rows.map((row, i) =>
                                  i === index
                                    ? moveStopToDay(
                                        row,
                                        draft.departureTime,
                                        day,
                                      )
                                    : row,
                                ),
                              );
                            }}
                          />
                        </label>
                        <label>
                          <span className="field-caption">
                            Place
                            <RequiredMark required />
                          </span>
                          <LocationInput
                            required
                            value={stop.place}
                            onValueChange={(value) =>
                              setStops((rows) =>
                                rows.map((r, i) =>
                                  i === index ? { ...r, place: value } : r,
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
                          Activities / stay notes
                          <textarea
                            rows={3}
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
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      const last = stops.at(-1);
                      const base =
                        last?.departureTime ||
                        last?.arrivalTime ||
                        draft.departureTime;
                      if (!base) {
                        setStops((rows) => [...rows, blankStop()]);
                        return;
                      }
                      const date = new Date(`${base.slice(0, 10)}T00:00:00Z`);
                      date.setUTCDate(date.getUTCDate() + 1);
                      const day = date.toISOString().slice(0, 10);
                      setStops((rows) => [
                        ...rows,
                        {
                          ...blankStop(),
                          arrivalTime: `${day}T09:00`,
                          departureTime: `${day}T18:00`,
                        },
                      ]);
                    }}
                  >
                    Add next day
                  </Button>
                  <ItineraryPreview
                    departure={draft.departureTime}
                    arrival={draft.arrivalTime}
                    stops={stops}
                  />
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
              <TripReview
                busy={saving}
                onEdit={(index) => {
                  setStep(index);
                  setError("");
                  setFieldErrors({});
                }}
                details={{
                  type: draft.type,
                  tripCode: draft.tripCode,
                  routeName:
                    draft.routeMode === "new"
                      ? draft.routeName
                      : (selectedRoute?.name ?? "Trip"),
                  routeCode:
                    draft.routeMode === "new"
                      ? routeCode
                      : (selectedRoute?.code ?? ""),
                  source,
                  destination,
                  branch:
                    branches.find((branch) => branch.id === draft.branchId)
                      ?.name ?? "Not selected",
                  departure: draft.departureTime,
                  arrival: draft.arrivalTime,
                  fare: draft.fare,
                  capacity: draft.capacity,
                  bus:
                    buses.find((bus) => bus.id === draft.busId)?.busNumber ??
                    "",
                  driver:
                    drivers.find((driver) => driver.id === draft.driverId)
                      ?.firstName ?? "",
                  status: draft.status,
                  stops,
                  weekly: repeatingTransport
                    ? {
                        days: weekdays
                          .map((day) => weekDays[day].slice(0, 3))
                          .join(", "),
                        until: repeatEndDate
                          ? `Until ${repeatEndDate}`
                          : "Next 4 weeks",
                        timings: weekly.dayTimings
                          .filter((day) => day.departureTime || day.arrivalTime)
                          .map(
                            (day) =>
                              `${weekDays[day.weekday]}: ${day.departureTime || draft.departureTime.slice(11)} to ${day.arrivalTime || draft.arrivalTime.slice(11) || "Arrival not set"}`,
                          ),
                      }
                    : undefined,
                }}
              />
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
                variant="secondary"
                disabled={saving}
                onClick={() => {
                  setError("");
                  const prevStep = Math.max(0, step - 1);
                  setStep(prevStep);
                  updateUrl(draft.type, prevStep);
                }}
              >
                Back
              </Button>
            )}
            {step < 4 ? (
              <Button type="submit">
                Continue <ChevronRight size={16} aria-hidden="true" />
              </Button>
            ) : (
              <Button
                type="submit"
                loading={saving}
                loadingLabel="Saving trip..."
              >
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
        </form>
      </Card>
      {weeklyOpen && (
        <WeeklyScheduleModal
          value={weekly}
          startDate={draft.travelDate}
          departureTime={draft.departureTime}
          arrivalTime={draft.arrivalTime}
          onClose={() => setWeeklyOpen(false)}
          onSave={(value) => {
            setWeekly(value);
            setRepeatWeekly(true);
            setWeeklyOpen(false);
            setRecurrencePreview([]);
            setError("");
            setFieldErrors({});
          }}
        />
      )}
    </div>
  );
}
