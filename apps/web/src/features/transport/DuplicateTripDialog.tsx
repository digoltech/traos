"use client";

import { useEffect, useMemo, useState } from "react";
import { Copy, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "../auth/components/AuthProvider";
import {
  createTrip,
  getBranchesPage,
  getBuses,
  getDrivers,
  getRoutes,
  getTrip,
  type Branch,
  type Bus,
  type Driver,
  type Route,
  type Trip,
  type TripPrice,
} from "../auth/services/api-client";
import { fetchAllPages } from "../../ui/fetch-all-pages";
import { Button } from "../../ui/Button";
import { FormError } from "../../ui/FormError";
import { QuickAddOption } from "../../ui/QuickAddOption";
import { QuickTripResourceModal } from "./QuickTripResourceModal";
import { countTourDays } from "./tour-duration";
import "../../styles/transport.css";
import "../../styles/trip-wizard.css";

function localDateTime(value: string | null | undefined) {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

function dateOnlyWithOffset(date: string | null | undefined, delta: number) {
  if (!date) return "";
  const shifted = new Date(`${date.slice(0, 10)}T00:00:00.000Z`);
  shifted.setUTCDate(shifted.getUTCDate() + delta);
  return shifted.toISOString().slice(0, 10);
}

function shiftLocalDateTime(value: string | null | undefined, days: number) {
  if (!value) return null;
  const local = /(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? localDateTime(value) : value.slice(0, 16);
  return `${dateOnlyWithOffset(local.slice(0, 10), days)}T${local.slice(11)}:00+05:30`;
}

function dateTimeInputToIso(value: string | null | undefined) {
  if (!value) return null;
  return new Date(/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}:00+05:30`).toISOString();
}

export function DuplicateTripDialog({
  tripId,
  trip: initialTrip,
  onClose,
}: {
  tripId?: string;
  trip?: Trip;
  onClose: () => void;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(initialTrip ?? null);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [buses, setBuses] = useState<Bus[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [prices, setPrices] = useState<TripPrice[]>([]);
  const [itinerary, setItinerary] = useState<NonNullable<Trip["itinerary"]>>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loadWarning, setLoadWarning] = useState("");
  const [quickResource, setQuickResource] = useState<"route" | "bus" | "driver" | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        let loadedTrip = initialTrip ?? null;
        try {
          loadedTrip = await getTrip(tripId ?? initialTrip?.id ?? "");
        } catch (cause) {
          if (!loadedTrip) throw cause;
          if (active) setLoadWarning("Could not refresh trip details. Review the copied fields before creating the trip.");
        }
        if (!loadedTrip) throw new Error("Trip not found.");
        const tripAgencyId = (loadedTrip as Trip & { agencyId?: string }).agencyId ?? loadedTrip.branch.agencyId;
        if (!tripAgencyId) throw new Error("Unable to determine this trip's agency.");
        const [routeResult, busResult, driverResult, branchResult] = await Promise.allSettled([
          getRoutes({ limit: "100", type: loadedTrip.type }),
          getBuses({ limit: "100" }),
          getDrivers({ limit: "100" }),
          fetchAllPages((page) => getBranchesPage(tripAgencyId, page)),
        ]);
        if (!active) return;
        setTrip(loadedTrip);
        const routeOptions = routeResult.status === "fulfilled" ? routeResult.value.data : [];
        setRoutes(routeOptions.some((route) => route.id === loadedTrip.route.id) ? routeOptions : [loadedTrip.route, ...routeOptions]);
        setBuses(busResult.status === "fulfilled" ? busResult.value.data : []);
        setDrivers(driverResult.status === "fulfilled" ? driverResult.value.data : []);
        const branchOptions = branchResult.status === "fulfilled" ? branchResult.value as Branch[] : [];
        setBranches(branchOptions.some((branch) => branch.id === loadedTrip.branch.id) ? branchOptions : [loadedTrip.branch, ...branchOptions]);
        setSelectedBranchIds(loadedTrip.branchIds?.length ? loadedTrip.branchIds : [loadedTrip.branch.id]);
        if ([routeResult, busResult, driverResult, branchResult].some((result) => result.status === "rejected")) {
          setLoadWarning("Some options could not be loaded. The copied trip details are available; refresh to load all route, branch, bus, and driver choices.");
        }
        setPrices((loadedTrip.prices ?? []).map((price) => ({ ...price })));
        setItinerary((loadedTrip.itinerary ?? []).map((stop) => ({
          ...stop,
          visitDate: null,
          arrivalTime: null,
          departureTime: null,
        })));
        setValues({
          tripCode: `${loadedTrip.tripCode.slice(0, 30)}-COPY-${Date.now().toString(36).toUpperCase()}`,
          type: loadedTrip.type,
          branchId: loadedTrip.branch.id,
          routeId: loadedTrip.route.id,
          travelDate: "",
          returnDate: "",
          durationDays: "",
          departureTime: "",
          arrivalTime: "",
          busId: "",
          driverId: "",
          capacity: loadedTrip.capacity == null ? "" : String(loadedTrip.capacity),
          fare: String(loadedTrip.fare ?? 0),
        });
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load trip details.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [initialTrip, tripId]);

  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape" && !saving && !document.querySelector(".trip-quick-resource-modal")) onClose(); };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [onClose, saving]);

  const agencyId = useMemo(() => user?.agencyId ?? (trip as (Trip & { agencyId?: string }) | null)?.agencyId, [trip, user?.agencyId]);
  const availableBranches = branches.filter((branch) => branch.status === "ACTIVE");
  function selectBranches(ids: string[]) {
    setError("");
    setSelectedBranchIds(ids);
    setValues((current) => {
      const primary = ids.includes(current.branchId) ? current.branchId : ids[0] ?? "";
      return {
        ...current,
        branchId: primary,
        ...(primary !== current.branchId ? { busId: "", driverId: "" } : {}),
      };
    });
  }
  function update(key: string, value: string) {
    if (key === "travelDate") {
      const previousDate = values.travelDate;
      const sourceDate = previousDate || trip?.travelDate.slice(0, 10) || "";
      const days = sourceDate && value
        ? Math.round((Date.parse(`${value}T00:00:00Z`) - Date.parse(`${sourceDate}T00:00:00Z`)) / 86400000)
        : 0;
      const moveInput = (input: string) => input
        ? `${dateOnlyWithOffset(input.slice(0, 10), days)}${input.slice(10)}`
        : "";
      setValues((current) => {
        const next: Record<string, string> = { ...current, [key]: value };
        if (value && trip) {
          next.returnDate = previousDate
            ? moveInput(current.returnDate)
            : dateOnlyWithOffset(trip.returnDate, days);
          next.departureTime = previousDate
            ? moveInput(current.departureTime)
            : localDateTime(shiftLocalDateTime(trip.departureTime, days));
          next.arrivalTime = previousDate
            ? moveInput(current.arrivalTime)
            : localDateTime(shiftLocalDateTime(trip.arrivalTime, days));
        }
        if (trip?.type === "TOUR") next.durationDays = countTourDays(next.travelDate, next.returnDate);
        return next;
      });
      if (value && trip) {
        setItinerary((rows) => rows.map((row) => {
          const source = previousDate ? row : trip.itinerary?.find((entry) => entry.id && entry.id === row.id);
          return {
            ...row,
            visitDate: source?.visitDate ? dateOnlyWithOffset(source.visitDate, days) : null,
            arrivalTime: shiftLocalDateTime(source?.arrivalTime, days),
            departureTime: shiftLocalDateTime(source?.departureTime, days),
          };
        }));
      }
      return;
    }
    setValues((current) => {
      const next = { ...current, [key]: value };
      if (trip?.type === "TOUR" && key === "returnDate") next.durationDays = countTourDays(next.travelDate, next.returnDate);
      return next;
    });
  }

  async function duplicate() {
    if (!trip || saving) return;
    if (!values.tripCode.trim() || !values.travelDate || !values.branchId || !selectedBranchIds.length || !values.routeId) {
      setError("Add a trip code, branch, route, and travel date to continue.");
      return;
    }
    if (values.returnDate && values.returnDate < values.travelDate) {
      setError("Return date must be on or after the travel date.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const result = await createTrip({
        agencyId,
        branchId: values.branchId,
        branchIds: selectedBranchIds,
        routeId: values.routeId,
        tripCode: values.tripCode.trim(),
        type: trip.type,
        travelDate: new Date(`${values.travelDate}T00:00:00.000Z`).toISOString(),
        returnDate: values.returnDate || null,
        durationDays: values.durationDays ? Number(values.durationDays) : null,
        departureTime: dateTimeInputToIso(values.departureTime),
        arrivalTime: dateTimeInputToIso(values.arrivalTime),
        busId: values.busId || null,
        driverId: values.driverId || null,
        capacity: trip.type === "TOUR" && values.capacity ? Number(values.capacity) : null,
        fare: Number(values.fare || 0),
        status: "SCHEDULED",
        prices: prices.map(({ kind, label, amount, amountType, basis, audience, details, busType, seatType, berthType, isDefault }) => ({ kind, label, amount: Number(amount), amountType, basis, audience, details, busType, seatType, berthType, isDefault })),
        itinerary: itinerary.map((stop) => ({
          kind: stop.kind,
          title: stop.title,
          place: stop.place,
          dayNumber: stop.dayNumber,
          visitDate: stop.visitDate,
          arrivalTime: dateTimeInputToIso(stop.arrivalTime),
          departureTime: dateTimeInputToIso(stop.departureTime),
          overnight: stop.overnight,
          notes: stop.notes,
        })),
      });
      router.push(`/dashboard/trips/${result.id}`);
      router.refresh();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to duplicate trip.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="trip-modal-backdrop trip-duplicate-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
      <section className="trip-modal trip-duplicate-modal" role="dialog" aria-modal="true" aria-labelledby="duplicate-trip-title">
        <header className="trip-duplicate-heading">
          <div><span className="eyebrow">COPY EXISTING {trip?.type === "TOUR" ? "TOUR PACKAGE" : "NORMAL TRIP"}</span><h2 id="duplicate-trip-title">Duplicate {trip?.type === "TOUR" ? "tour package" : "normal trip"}</h2><p>The route, schedule, and prices are copied. Choose a new travel date, then assign a bus and driver now or later. You can edit the other details before creating the trip.</p></div>
          <button className="trip-modal-close" type="button" aria-label="Close" onClick={onClose}><X size={18} /></button>
        </header>
        {error && <FormError message={error} />}
        {loadWarning && <p className="trip-duplicate-warning" role="status">{loadWarning}</p>}
        {loading ? <p className="muted">Loading trip details…</p> : trip && <>
          <div className="trip-duplicate-grid">
            <label>Trip code *<input value={values.tripCode ?? ""} onChange={(event) => update("tripCode", event.target.value)} /></label>
            <label>Trip type<input value={trip.type === "TOUR" ? "Tour package" : "Normal trip"} readOnly /></label>
            <label>Route<select value={values.routeId ?? ""} onChange={(event) => { if (event.target.value === "__add_route__") { setQuickResource("route"); return; } update("routeId", event.target.value); }}>{routes.map((route) => <option key={route.id} value={route.id}>{route.name} · {route.source} → {route.destination}</option>)}{(user?.role === "SUPER_ADMIN" || user?.permissions.includes("route:create")) && <QuickAddOption resource="route" />}</select></label>
            <div className="trip-branches-field" role="group" aria-label="Branches">
              <span className="field-caption">Branches</span>
              <div className="trip-branch-options">
                <label className="trip-branch-select-all"><input type="checkbox" checked={availableBranches.length > 0 && availableBranches.every((branch) => selectedBranchIds.includes(branch.id))} onChange={(event) => selectBranches(event.target.checked ? availableBranches.map((branch) => branch.id) : [])} /><span>Select all branches</span></label>
                {availableBranches.map((branch) => <label key={branch.id}><input type="checkbox" checked={selectedBranchIds.includes(branch.id)} onChange={(event) => selectBranches(event.target.checked ? [...selectedBranchIds, branch.id] : selectedBranchIds.filter((id) => id !== branch.id))} /><span>{branch.name}</span></label>)}
              </div>
              <small>{selectedBranchIds.length} {selectedBranchIds.length === 1 ? "branch" : "branches"} selected. One trip code is shared across them.</small>
            </div>
            <label>New travel date *<input type="date" required value={values.travelDate ?? ""} onChange={(event) => update("travelDate", event.target.value)} /></label>
            {trip.type === "TOUR" ? <>
              <label>Return date (optional)<input type="date" min={values.travelDate} value={values.returnDate ?? ""} onChange={(event) => update("returnDate", event.target.value)} /></label>
              <label>Total days (calculated from dates)<input type="number" min="1" value={values.durationDays ?? ""} placeholder="Select both dates" readOnly /></label>
              <label>Traveller capacity (optional)<input type="number" min="1" value={values.capacity ?? ""} onChange={(event) => update("capacity", event.target.value)} /></label>
              <label>Base fare (optional)<input type="number" min="0" value={values.fare ?? ""} onChange={(event) => update("fare", event.target.value)} /></label>
            </> : <>
              <label>Departure<input type="datetime-local" value={values.departureTime ?? ""} onChange={(event) => update("departureTime", event.target.value)} /></label>
              <label>Arrival (optional)<input type="datetime-local" value={values.arrivalTime ?? ""} onChange={(event) => update("arrivalTime", event.target.value)} /></label>
              <label>Fare per passenger<input type="number" min="0" value={values.fare ?? ""} onChange={(event) => update("fare", event.target.value)} /></label>
            </>}
            <label>Bus (optional)<select value={values.busId ?? ""} onChange={(event) => { if (event.target.value === "__add_bus__") { setQuickResource("bus"); return; } update("busId", event.target.value); }}><option value="">Assign later</option>{buses.map((bus) => <option key={bus.id} value={bus.id}>{bus.busNumber}</option>)}{(user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:create")) && <QuickAddOption resource="bus" />}</select></label>
            <label>Driver (optional)<select value={values.driverId ?? ""} onChange={(event) => { if (event.target.value === "__add_driver__") { setQuickResource("driver"); return; } update("driverId", event.target.value); }}><option value="">Assign later</option>{drivers.map((driver) => <option key={driver.id} value={driver.id}>{driver.firstName} {driver.lastName}</option>)}{(user?.role === "SUPER_ADMIN" || user?.permissions.includes("driver:create")) && <QuickAddOption resource="driver" />}</select></label>
          </div>
          {trip.type === "TOUR" && <section className="trip-duplicate-extra">
            <div className="trip-duplicate-section-heading"><strong>Tour schedule</strong><button type="button" className="button button-secondary" onClick={() => setItinerary((rows) => [...rows, { sequence: rows.length + 1, kind: "STOP", title: "", place: "", dayNumber: null, visitDate: null, arrivalTime: null, departureTime: null, overnight: null, notes: null }])}>Add schedule item</button></div>
            {itinerary.length ? itinerary.map((stop, index) => <div className="trip-duplicate-item" key={stop.id ?? index}>
              <div className="trip-duplicate-section-heading"><strong>Item {index + 1}</strong><button type="button" className="trip-duplicate-remove" onClick={() => setItinerary((rows) => rows.filter((_, rowIndex) => rowIndex !== index))}>Remove</button></div>
              <div className="trip-duplicate-grid">
                <label>Type<input value={stop.kind ?? ""} onChange={(event) => setItinerary((rows) => rows.map((row, i) => i === index ? { ...row, kind: event.target.value } : row))} /></label>
                <label>Title<input value={stop.title ?? ""} onChange={(event) => setItinerary((rows) => rows.map((row, i) => i === index ? { ...row, title: event.target.value } : row))} /></label>
                <label>Place<input value={stop.place ?? ""} onChange={(event) => setItinerary((rows) => rows.map((row, i) => i === index ? { ...row, place: event.target.value } : row))} /></label>
                <label>Day number<input type="number" min="1" value={stop.dayNumber ?? ""} onChange={(event) => setItinerary((rows) => rows.map((row, i) => i === index ? { ...row, dayNumber: event.target.value ? Number(event.target.value) : null } : row))} /></label>
                <label>Visit date<input type="date" value={stop.visitDate?.slice(0, 10) ?? ""} onChange={(event) => setItinerary((rows) => rows.map((row, i) => i === index ? { ...row, visitDate: event.target.value || null } : row))} /></label>
                <label>Arrival<input type="datetime-local" value={localDateTime(stop.arrivalTime)} onChange={(event) => setItinerary((rows) => rows.map((row, i) => i === index ? { ...row, arrivalTime: event.target.value || null } : row))} /></label>
                <label>Departure<input type="datetime-local" value={localDateTime(stop.departureTime)} onChange={(event) => setItinerary((rows) => rows.map((row, i) => i === index ? { ...row, departureTime: event.target.value || null } : row))} /></label>
                <label>Overnight details<input value={stop.overnight ?? ""} onChange={(event) => setItinerary((rows) => rows.map((row, i) => i === index ? { ...row, overnight: event.target.value } : row))} /></label>
                <label>Notes<input value={stop.notes ?? ""} onChange={(event) => setItinerary((rows) => rows.map((row, i) => i === index ? { ...row, notes: event.target.value } : row))} /></label>
              </div>
            </div>) : <p className="muted">No schedule items. Add any stops you need for this copy.</p>}
          </section>}
          <section className="trip-duplicate-extra">
            <div className="trip-duplicate-section-heading"><strong>Prices and discounts</strong><div><button type="button" className="button button-secondary" onClick={() => setPrices((rows) => [...rows, { kind: "PRICE", label: "", amount: 0, amountType: "FIXED", basis: "PERSON" }])}>Add price</button> <button type="button" className="button button-secondary" onClick={() => setPrices((rows) => [...rows, { kind: "DISCOUNT", label: "", amount: 0, amountType: "FIXED", basis: "PERSON" }])}>Add discount</button></div></div>
            {prices.length ? prices.map((price, index) => <div className="trip-duplicate-item" key={price.id ?? index}>
              <div className="trip-duplicate-section-heading"><strong>{price.kind === "DISCOUNT" ? "Discount" : "Price"} {index + 1}</strong><button type="button" className="trip-duplicate-remove" onClick={() => setPrices((rows) => rows.filter((_, rowIndex) => rowIndex !== index))}>Remove</button></div>
              <div className="trip-duplicate-grid">
                <label>Entry type<select value={price.kind} onChange={(event) => setPrices((rows) => rows.map((row, i) => i === index ? { ...row, kind: event.target.value as TripPrice["kind"] } : row))}><option value="PRICE">Price</option><option value="DISCOUNT">Discount</option></select></label>
                <label>Name<input value={price.label} onChange={(event) => setPrices((rows) => rows.map((row, i) => i === index ? { ...row, label: event.target.value } : row))} /></label>
                <label>Amount<input type="number" min="0" value={price.amount} onChange={(event) => setPrices((rows) => rows.map((row, i) => i === index ? { ...row, amount: Number(event.target.value) } : row))} /></label>
                <label>Amount type<select value={price.amountType} onChange={(event) => setPrices((rows) => rows.map((row, i) => i === index ? { ...row, amountType: event.target.value as TripPrice["amountType"] } : row))}><option value="FIXED">Fixed</option><option value="PERCENTAGE">Percentage</option></select></label>
                <label>Basis<input value={price.basis} onChange={(event) => setPrices((rows) => rows.map((row, i) => i === index ? { ...row, basis: event.target.value } : row))} /></label>
                <label>Audience<input value={price.audience ?? ""} onChange={(event) => setPrices((rows) => rows.map((row, i) => i === index ? { ...row, audience: event.target.value } : row))} /></label>
                <label>Details<input value={price.details ?? ""} onChange={(event) => setPrices((rows) => rows.map((row, i) => i === index ? { ...row, details: event.target.value } : row))} /></label>
              </div>
            </div>) : <p className="muted">No prices configured for this trip.</p>}
          </section>
          {trip.type !== "TOUR" && <div className="trip-duplicate-copied"><strong>Copied along with this normal trip</strong><span>Normal trip route and service configuration</span></div>}
        </>}
        <footer className="trip-duplicate-footer"><Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button><Button onClick={() => void duplicate()} disabled={loading || saving || !trip}><Copy size={16} /> {saving ? "Creating…" : "Create duplicate"}</Button></footer>
      </section>
      {quickResource && <QuickTripResourceModal resource={quickResource} agencyId={(trip as Trip & { agencyId?: string } | null)?.agencyId ?? trip?.branch.agencyId ?? user?.agencyId ?? ""} branchId={values.branchId ?? trip?.branch.id ?? user?.branchId ?? ""} tripType={trip?.type} routeCodes={routes.map((route) => route.code)} onClose={() => setQuickResource(null)} onCreated={(record) => {
        if (quickResource === "route") { const route = record as Route; setRoutes((rows) => [route, ...rows]); update("routeId", route.id); }
        if (quickResource === "bus") { const bus = record as Bus; setBuses((rows) => [bus, ...rows]); update("busId", bus.id); }
        if (quickResource === "driver") { const driver = record as Driver; setDrivers((rows) => [driver, ...rows]); update("driverId", driver.id); }
        setQuickResource(null);
      }} />}
    </div>
  );
}
