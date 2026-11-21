"use client";
import { RequiredMark } from "../../ui/RequiredMark";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FormError } from "../../ui/FormError";
import { useStepFocus } from "../../ui/useStepFocus";
import { fetchAllPages } from "../../ui/fetch-all-pages";
import { StepProgress } from "../../ui/StepProgress";
import {
  BusFront,
  ChevronRight,
  Compass,
  LockKeyhole,
  Plus,
  ArrowUp,
  ArrowDown,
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
  getBranchesPage,
  getBuses,
  getDrivers,
  getRoutes,
  getRoute,
  ensureRouteEndpointStops,
  createStop,
  reorderRouteStops,
  getTrip,
  saveTripDraft,
  getTripDraft,
  deleteTripDraft,
  completeTripDraft,
  updateTrip,
  type Branch,
  type Bus,
  type Driver,
  type Route,
  type Trip,
  type Stop,
  type RecurringTripInput,
} from "../auth/services/api-client";
import "../../styles/trip-wizard.css";
import "../../styles/trip-review.css";
import { generateRouteCode } from "./route-code";
import { LocationInput } from "../../ui/LocationInput";
import { ItinerarySidebarPreview, ItineraryPreviewModal } from "./ItineraryPreview";
import { validateTourStops } from "./itinerary-preview";
import { TripReview } from "./TripReview";
import { TripCreated, type TripCreationResult } from "./TripCreated";
import { QuickTripResourceModal } from "./QuickTripResourceModal";
import { QuickAddOption } from "../../ui/QuickAddOption";
import { BranchMultiSelect } from "../../ui/BranchMultiSelect";
import { buildTourRepeatDates } from "./TourRepeatCalendar";
import { TourRepeatStep, type TourRepeatMode } from "./TourRepeatStep";
import { RouteStopsManager } from "./RouteStopsManager";
import { countTourDays } from "./tour-duration";
import { TourPricingEditor, tourCategoryLabel, type TourBerthType, type TourBusType, type TourSeatType, type TourPriceDraft } from "./TourPricingEditor";

type StopDraft = {
  kind: string;
  city: string;
  title: string;
  place: string;
  dayNumber: string;
  visitDate: string;
  arrivalTime: string;
  departureTime: string;
  overnight: string;
  notes: string;
};
type TransportStopDraft = {
  id: string;
  name: string;
  city: string;
  pointType: "BOARDING" | "DROP_OFF" | "BOTH";
};
type PriceDraft = TourPriceDraft;
type Draft = {
  type: "TRANSPORT" | "TOUR";
  agencyId: string;
  branchId: string;
  branchIds: string[];
  routeId: string;
  routeMode: "existing" | "new";
  routeName: string;
  source: string;
  destination: string;
  tripCode: string;
  travelDate: string;
  returnDate: string;
  durationDays: string;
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
  "Normal trip route",
  "Itinerary",
  "Normal trip fare",
  "Repeat schedule",
  "Review",
];
const tourSteps = ["Trip type", "Tour package details", "Itinerary", "Tour package pricing", "Repeat tour package", "Review"];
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
const blankStop = (dayNumber = "", visitDate = ""): StopDraft => ({
  kind: "STOP",
  city: "",
  title: "",
  place: "",
  dayNumber,
  visitDate,
  arrivalTime: "",
  departureTime: "",
  overnight: "",
  notes: "",
});
const blankPrice = (kind: "PRICE" | "DISCOUNT" = "PRICE"): PriceDraft => ({ kind, label: "", amount: "", amountType: "FIXED", basis: "PERSON", audience: "", details: "" });
export function TripWizard({ tripId, initialType, onSaved, onCancel }: { tripId?: string; initialType?: "TRANSPORT" | "TOUR"; onSaved?: (trip: Trip) => void; onCancel?: () => void }) {
  const router = useRouter();
  const { user } = useAuth();
  const showTransportTypeStep = !tripId && !onSaved;
  const [step, setStep] = useState(() => {
    if (typeof window !== "undefined" && !tripId) {
      const typeParam = new URLSearchParams(window.location.search).get("type");
      const selectedType = initialType ?? (typeParam === "tour" || typeParam === "tour-packages" || typeParam === "packages" ? "TOUR" : "TRANSPORT");
      const stepParam = new URLSearchParams(window.location.search).get("step");
      const num = Number(stepParam);
      if (!Number.isNaN(num) && num >= 0 && num <= 5) return selectedType === "TRANSPORT" && !showTransportTypeStep ? Math.max(1, num) : num;
      return selectedType === "TRANSPORT" && !showTransportTypeStep ? 1 : 0;
    }
    return initialType === "TRANSPORT" && !showTransportTypeStep ? 1 : 0;
  });
  const panelRef = useStepFocus(step);
  const [draft, setDraft] = useState<Draft>(() => {
    let selectedType: "TRANSPORT" | "TOUR" = initialType ?? "TRANSPORT";
    if (typeof window !== "undefined" && !tripId && !initialType) {
      const typeParam = new URLSearchParams(window.location.search).get("type");
      if (typeParam === "tour" || typeParam === "tour-packages" || typeParam === "packages") {
        selectedType = "TOUR";
      }
    }
    return {
      type: selectedType,
      agencyId: user?.agencyId ?? "",
      branchId: user?.branchId ?? "",
      branchIds: user?.branchId ? [user.branchId] : [],
      routeId: "",
      routeMode: "existing",
      routeName: "",
      source: "",
      destination: "",
      tripCode: "",
      travelDate: "",
      returnDate: "",
      durationDays: "",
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
    if (tripId || onSaved || typeof window === "undefined") return;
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
        setDraft((d) => (d.type !== "TOUR" ? { ...d, type: "TOUR", routeId: "" } : d));
      } else if (typeParam === "transport" || typeParam === "standard") {
        setDraft((d) => (d.type !== "TRANSPORT" ? { ...d, type: "TRANSPORT", routeId: "" } : d));
      }
      const stepParam = Number(params.get("step"));
      const isTour = typeParam === "tour" || typeParam === "tour-packages" || typeParam === "packages";
      if (!Number.isNaN(stepParam) && stepParam >= 0 && stepParam <= 5) {
        setStep(isTour || showTransportTypeStep ? stepParam : Math.max(1, stepParam));
      } else {
        setStep(isTour || showTransportTypeStep ? 0 : 1);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [tripId, showTransportTypeStep]);

  const [stops, setStops] = useState<StopDraft[]>([]);
  const [transportStops, setTransportStops] = useState<TransportStopDraft[]>([]);
  const [routeStops, setRouteStops] = useState<Stop[]>([]);
  const [loadedRouteId, setLoadedRouteId] = useState("");
  const [routeStopsError, setRouteStopsError] = useState("");
  const [stopName, setStopName] = useState("");
  const [stopCity, setStopCity] = useState("");
  const [stopPointType, setStopPointType] = useState<TransportStopDraft["pointType"]>("BOTH");
  const [stopBusy, setStopBusy] = useState(false);
  const [prices, setPrices] = useState<PriceDraft[]>([]);
  const [selectedBusTypes, setSelectedBusTypes] = useState<TourBusType[]>([]);
  const [selectedSeatTypes, setSelectedSeatTypes] = useState<TourSeatType[]>([]);
  const [draftId, setDraftId] = useState<string | undefined>();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [quickResource, setQuickResource] = useState<"route"|"bus"|"driver"|null>(null);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [buses, setBuses] = useState<Bus[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [agencies, setAgencies] = useState<{ id: string; name: string }[]>([]);
  const [bookingCount, setBookingCount] = useState(0);
  const [tourRepeatMode, setTourRepeatMode] = useState<TourRepeatMode>("NONE");
  const [tourDates, setTourDates] = useState<string[]>([]);
  const [customDateTimings, setCustomDateTimings] = useState<Record<string, { departureTime?: string; arrivalTime?: string }>>({});
  const [weekly, setWeekly] = useState<WeeklySchedule>({
    weekdays: [],
    endDate: "",
    dayTimings: [],
  });
  const [weeklyOpen, setWeeklyOpen] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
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
  const finalStep = draft.type === "TRANSPORT" && tripId ? 4 : 5;
  const stepLabels = draft.type === "TOUR" ? tourSteps : (showTransportTypeStep ? steps : steps.slice(1).filter((label) => !(tripId && label === "Repeat schedule"))).map((label) => label === "Itinerary" ? "Route stops" : label);
  const displayedStep = draft.type === "TOUR" || showTransportTypeStep ? step + 1 : step;
  const transportStyle = draft.type === "TRANSPORT" ? "selected" : "";
  const tourStyle = draft.type === "TOUR" ? "selected" : "";
  const repeatingTransport =
    draft.type === "TRANSPORT" && tourRepeatMode !== "NONE" && !tripId;
  const repeatingTour = draft.type === "TOUR" && tourRepeatMode !== "NONE" && !tripId;
  const maxRepeatDate = draft.travelDate
    ? new Date(Date.parse(`${draft.travelDate}T00:00:00.000Z`) + 365 * 86400000).toISOString().slice(0, 10)
    : undefined;
  const asTimeInput = (value?: string | null) => value
    ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value))
    : "";
  const repeatDateRows = tourDates.map((date) => {
    const occurrence = recurrencePreview.find((item) => item.date === date);
    return {
      date,
      departureTime: customDateTimings[date]?.departureTime ?? (occurrence ? asTimeInput(occurrence.departureTime) : draft.departureTime.slice(11)),
      arrivalTime: customDateTimings[date]?.arrivalTime ?? (occurrence ? asTimeInput(occurrence.arrivalTime) : draft.arrivalTime.slice(11)),
      create: occurrence?.create,
      reason: occurrence?.reason,
    };
  }).sort((left, right) => left.date.localeCompare(right.date));
  function changeRepeatDates(dates: string[]) {
    setTourDates(dates);
    setCustomDateTimings((current) => Object.fromEntries(Object.entries(current).filter(([date]) => dates.includes(date))));
    setRecurrencePreview([]);
    setError("");
  }
  function changeRepeatDate(previousDate: string, nextDate: string) {
    if (!nextDate || nextDate < draft.travelDate || (maxRepeatDate && nextDate > maxRepeatDate)) return;
    if (nextDate !== previousDate && tourDates.includes(nextDate)) {
      setError("Each normal trip date must be unique.");
      return;
    }
    setTourDates((current) => current.map((date) => date === previousDate ? nextDate : date).sort());
    setCustomDateTimings((current) => {
      const next = { ...current };
      if (next[previousDate]) {
        next[nextDate] = next[previousDate];
        delete next[previousDate];
      }
      return next;
    });
    setRecurrencePreview([]);
    setError("");
  }
  function changeRepeatTime(date: string, key: "departureTime" | "arrivalTime", value: string) {
    setCustomDateTimings((current) => ({ ...current, [date]: { ...current[date], [key]: value } }));
    setRecurrencePreview([]);
    setError("");
  }
  function removeRepeatDate(date: string) {
    setTourDates((current) => current.filter((item) => item !== date));
    setCustomDateTimings((current) => {
      const next = { ...current };
      delete next[date];
      return next;
    });
    setRecurrencePreview([]);
    setError("");
  }
  const set = (key: Exclude<keyof Draft, "branchIds">, value: string) => {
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
    setDraft((d) => {
      const next = {
        ...d,
        [key]: value,
        ...(key === "type" && d.type !== value ? { routeId: "", source: "", destination: "" } : {}),
        ...(key === "branchId" ? { branchIds: value ? [value] : [], busId: "", driverId: "" } : {}),
        ...(key === "travelDate"
          ? { departureTime: d.departureTime && value ? `${value}T${d.departureTime.slice(11)}` : "" }
          : {}),
        ...(key === "departureTime" && value
          ? { travelDate: value.slice(0, 10) }
          : {}),
      };
      if (next.type === "TOUR" && (key === "travelDate" || key === "returnDate")) {
        next.durationDays = countTourDays(next.travelDate, next.returnDate);
      }
      return next;
    });
  };
  function setSelectedBranches(ids: string[]) {
    setRecurrencePreview([]);
    setError("");
    setFieldErrors((current) => {
      const next = { ...current };
      delete next.branchId;
      return next;
    });
    setDraft((current) => {
      const primary = ids.includes(current.branchId) ? current.branchId : ids[0] ?? "";
      return {
        ...current,
        branchId: primary,
        branchIds: ids,
        ...(primary !== current.branchId ? { busId: "", driverId: "" } : {}),
      };
    });
  }
  const updateStop = (index: number, key: keyof StopDraft, value: string) => {
    setStops((rows) => {
      const nextRows = rows.map((row, i) => {
        if (i !== index) return row;
        const updated = { ...row, [key]: value };

        // Smart sync between dayNumber and visitDate
        if (key === "dayNumber" && draft.travelDate) {
          const num = Number(value);
          if (Number.isInteger(num) && num >= 1) {
            const d = new Date(`${draft.travelDate}T00:00:00Z`);
            if (Number.isFinite(d.getTime())) {
              d.setUTCDate(d.getUTCDate() + num - 1);
              const computedDate = d.toISOString().slice(0, 10);
              const maxDate = draft.returnDate || computedDate;
              if (computedDate <= maxDate) {
                updated.visitDate = computedDate;
                if (updated.arrivalTime) {
                  updated.arrivalTime = `${computedDate}T${updated.arrivalTime.slice(11)}`;
                }
                if (updated.departureTime) {
                  updated.departureTime = `${computedDate}T${updated.departureTime.slice(11)}`;
                }
              }
            }
          }
        } else if (key === "visitDate" && draft.travelDate && value) {
          const startD = new Date(`${draft.travelDate}T00:00:00Z`).getTime();
          const currD = new Date(`${value}T00:00:00Z`).getTime();
          if (Number.isFinite(startD) && Number.isFinite(currD) && currD >= startD) {
            const dayDiff = Math.round((currD - startD) / 86400000) + 1;
            const maxDays = draft.durationDays ? Number(draft.durationDays) : Infinity;
            if (dayDiff <= maxDays) {
              updated.dayNumber = String(dayDiff);
            }
          }
          if (updated.arrivalTime) {
            updated.arrivalTime = `${value}T${updated.arrivalTime.slice(11)}`;
          }
          if (updated.departureTime) {
            updated.departureTime = `${value}T${updated.departureTime.slice(11)}`;
          }
        } else if (key === "arrivalTime" && value) {
          const arrDate = value.slice(0, 10);
          if (arrDate && !updated.visitDate && draft.travelDate) {
            updated.visitDate = arrDate;
            const startD = new Date(`${draft.travelDate}T00:00:00Z`).getTime();
            const currD = new Date(`${arrDate}T00:00:00Z`).getTime();
            if (Number.isFinite(startD) && Number.isFinite(currD) && currD >= startD) {
              const dayDiff = Math.round((currD - startD) / 86400000) + 1;
              updated.dayNumber = String(dayDiff);
            }
          }
        }
        return updated;
      });

      const stopErrors = validateTourStops(nextRows, draft);
      setFieldErrors((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          if (k.startsWith("stop-")) delete next[k];
        });
        Object.assign(next, stopErrors);
        return next;
      });

      return nextRows;
    });
  };

  const removeStop = (index: number) => {
    setStops((rows) => {
      const nextRows = rows.filter((_, i) => i !== index);
      const stopErrors = validateTourStops(nextRows, draft);
      setFieldErrors((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          if (k.startsWith("stop-")) delete next[k];
        });
        Object.assign(next, stopErrors);
        return next;
      });
      return nextRows;
    });
  };

  const addStop = () => {
    setStops((rows) => {
      const last = rows[rows.length - 1];
      let nextDay = "1";
      let nextDate = draft.travelDate || "";
      if (last) {
        nextDay = last.dayNumber || "1";
        nextDate = last.visitDate || draft.travelDate || "";
      }
      const nextRows = [...rows, blankStop(nextDay, nextDate)];
      const stopErrors = validateTourStops(nextRows, draft);
      setFieldErrors((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          if (k.startsWith("stop-")) delete next[k];
        });
        Object.assign(next, stopErrors);
        return next;
      });
      return nextRows;
    });
  };
  const fieldError = (key: string) =>
    fieldErrors[key] ? (
      <span id={`trip-error-${key}`} className="trip-field-error">
        {fieldErrors[key]}
      </span>
    ) : null;
  useEffect(() => {
    let active = true;
    void getRoutes({ limit: "100", status: tripId ? "" : "ACTIVE", type: draft.type })
      .then((page) => { if (active) setRoutes(page.data); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load routes"); });
    return () => { active = false; };
  }, [draft.type, tripId]);
  useEffect(() => {
    let alive = true;
    void Promise.all([
      getBuses({ limit: "100", status: tripId ? "" : "ACTIVE" }),
      getDrivers({ limit: "100", status: tripId ? "" : "ACTIVE" }),
      user?.agencyId
        ? fetchAllPages((page) => getBranchesPage(user.agencyId!, page))
        : getAgencies().then(async (items) => {
            const agencies = items as { id: string; name: string }[];
            if (alive) setAgencies(agencies);
            return (
              await Promise.all(agencies.map((a) => fetchAllPages((page) => getBranchesPage(a.id, page))))
            ).flat();
          }),
      tripId ? getTrip(tripId) : Promise.resolve(null),
    ])
      .then(async ([busPage, driverPage, branchRows, trip]) => {
        if (!alive) return;
        if (!tripId)
          setDraft((current) => ({
            ...current,
            tripCode: `TRP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
          }));
        setBuses(busPage.data);
        setDrivers(driverPage.data);
        setBranches(branchRows as Branch[]);
        const draftParam = !tripId ? new URLSearchParams(window.location.search).get("draft") : null;
        if (draftParam) {
          const saved = await getTripDraft(draftParam);
          const data = saved.data as { draft: Draft; stops: StopDraft[]; transportStops?: TransportStopDraft[]; prices: PriceDraft[]; pricingBusTypes?: TourBusType[]; pricingSeatTypes?: TourSeatType[]; step: number; wizardVersion?: number; tourRepeatMode?: "NONE" | "WEEKLY" | "DATES"; weekly?: WeeklySchedule; tourDates?: string[]; customDateTimings?: Record<string, { departureTime?: string; arrivalTime?: string }> };
          setDraft({ ...data.draft, branchIds: data.draft.branchIds?.length ? data.draft.branchIds : data.draft.branchId ? [data.draft.branchId] : [], routeMode: "existing", routeId: data.draft.routeMode === "new" ? "" : data.draft.routeId, durationDays: data.draft.type === "TOUR" && data.draft.returnDate ? countTourDays(data.draft.travelDate, data.draft.returnDate) : data.draft.durationDays });
          setStops(data.stops ?? []);
          setTransportStops(data.transportStops ?? []);
          setPrices((data.prices ?? []).map((price) => {
            const legacySeat = price.seatType as string | undefined;
            const seatType = legacySeat === "UPPER" || legacySeat === "LOWER" ? "SLEEPER" : price.seatType;
            const berthType = price.berthType ?? (legacySeat === "UPPER" || legacySeat === "LOWER" ? legacySeat as TourBerthType : null);
            return { ...price, seatType, berthType, label: price.kind === "PRICE" && price.busType && seatType ? tourCategoryLabel(price.busType, seatType, berthType) : price.label };
          }));
          setSelectedBusTypes(data.pricingBusTypes?.slice(0, 1) ?? []);
          setSelectedSeatTypes(data.pricingSeatTypes?.filter((seat) => seat === "SEATER" || seat === "SLEEPER").slice(0, 1) ?? []);
          setTourRepeatMode(data.tourRepeatMode ?? "NONE");
          setWeekly(data.weekly ?? { weekdays: [], endDate: "", dayTimings: [] });
          setTourDates(data.tourDates ?? []);
          setCustomDateTimings(data.customDateTimings ?? {});
          setStep(data.draft.type === "TRANSPORT" ? Math.max(showTransportTypeStep ? 0 : 1, data.wizardVersion === 2 ? data.step ?? 0 : (data.step ?? 0) > 1 ? (data.step ?? 0) - 1 : data.step ?? 0) : data.step ?? 0);
          setDraftId(saved.id);
        }
        if (trip) {
          setDraft({
            type: trip.type ?? "TRANSPORT",
            agencyId:
              (trip as typeof trip & { agencyId?: string }).agencyId ??
              user?.agencyId ??
              "",
            branchId: trip.branch.id,
            branchIds: trip.branchIds?.length ? trip.branchIds : [trip.branch.id],
            routeId: trip.route.id,
            routeMode: "existing",
            routeName: "",
            source: trip.route.source,
            destination: trip.route.destination,
            tripCode: trip.tripCode,
            travelDate: trip.travelDate.slice(0, 10),
            returnDate: trip.returnDate?.slice(0, 10) ?? "",
            durationDays: trip.type === "TOUR" && trip.returnDate ? countTourDays(trip.travelDate.slice(0, 10), trip.returnDate.slice(0, 10)) : trip.durationDays == null ? "" : String(trip.durationDays),
            departureTime: localDateTime(trip.departureTime ?? null),
            arrivalTime: localDateTime(trip.arrivalTime),
            busId: trip.bus?.id ?? "",
            driverId: trip.driver?.id ?? "",
            capacity: trip.capacity == null ? "" : String(trip.capacity),
            fare: String(trip.fare),
            status: trip.status,
          });
          setStops(
            (trip.itinerary ?? []).map((s) => ({ kind:s.kind ?? "STOP", city:s.city ?? "", title:s.title ?? "", place:s.place ?? "", dayNumber:s.dayNumber ? String(s.dayNumber) : "", visitDate:s.visitDate?.slice(0,10) ?? "", arrivalTime:localDateTime(s.arrivalTime ?? null), departureTime:localDateTime(s.departureTime ?? null), overnight:s.overnight ?? "", notes:s.notes ?? "" })),
          );
          const legacyClimate = trip.bus?.climate ?? "AC";
          const legacySeat = trip.bus?.busType === "SLEEPER" ? "SLEEPER" : "SEATER";
          const legacyPrice = trip.type === "TOUR" && Number(trip.fare) <= 0 ? [] : [{
            ...blankPrice(),
            label: tourCategoryLabel(trip.type === "TOUR" ? "AC" : legacyClimate, trip.type === "TOUR" ? "SEATER" : legacySeat),
            amount: String(trip.fare),
            busType: (trip.type === "TOUR" ? "AC" : legacyClimate) as TourBusType,
            seatType: (trip.type === "TOUR" ? "SEATER" : legacySeat) as TourSeatType,
            berthType: null,
            isDefault: true,
          }];
          const loadedPrices = trip.prices?.length ? trip.prices.map(p => ({kind:p.kind, label:p.kind === "PRICE" && p.busType && p.seatType ? tourCategoryLabel(p.busType, p.seatType, p.berthType) : p.label, amount:String(p.amount), amountType:p.amountType, basis:p.basis, audience:p.audience ?? "", details:p.details ?? "", busType:p.busType ?? undefined, seatType:p.seatType ?? undefined, berthType:p.berthType ?? null, isDefault:p.isDefault ?? false})) : legacyPrice;
          setPrices(loadedPrices);
          setSelectedBusTypes([]);
          setSelectedSeatTypes([]);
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
  }, [tripId, user?.agencyId, showTransportTypeStep]);
  const visibleRoutes = routes.filter(
    (r) =>
      r.type === draft.type &&
      (!agencyId ||
      !(r as Route & { agencyId?: string }).agencyId ||
      (r as Route & { agencyId?: string }).agencyId === agencyId),
  );
  const selectedRoute = visibleRoutes.find((r) => r.id === draft.routeId);
  useEffect(() => {
    if (draft.type !== "TRANSPORT" || draft.routeMode !== "existing" || !draft.routeId) return;
    let active = true;
    const routeId = draft.routeId;
    void ensureRouteEndpointStops(routeId)
      .then((route) => {
        if (!active) return;
        setRouteStops(route.stops);
        setRouteStopsError("");
        setLoadedRouteId(routeId);
      })
      .catch((cause) => {
        if (!active) return;
        setRouteStopsError(cause instanceof Error ? cause.message : "Could not load this route's stops.");
        setLoadedRouteId(routeId);
      });
    return () => { active = false; };
  }, [draft.type, draft.routeMode, draft.routeId]);
  const activeRouteStops = routeStops.filter((stop) => stop.status === "ACTIVE").sort((a, b) => a.sequence - b.sequence);
  const routeStopIssue = (() => {
    if (draft.type !== "TRANSPORT" || draft.routeMode !== "existing" || !draft.routeId) return "";
    if (loadedRouteId !== draft.routeId) return "Loading route stops. Please wait a moment.";
    if (routeStopsError) return routeStopsError;
    const boarding = activeRouteStops.filter((stop) => stop.points.some((point) => point.status === "ACTIVE" && (point.pointType === "BOARDING" || point.pointType === "BOTH")));
    const dropOff = activeRouteStops.filter((stop) => stop.points.some((point) => point.status === "ACTIVE" && (point.pointType === "DROP_OFF" || point.pointType === "BOTH")));
    if (!boarding.length) return `The selected route${selectedRoute ? ` (${selectedRoute.name})` : ""} has no boarding stop. Add a boarding point below.`;
    if (!dropOff.length) return `The selected route${selectedRoute ? ` (${selectedRoute.name})` : ""} has no drop-off stop. Add a drop-off point below.`;
    if (boarding.length === 1 && dropOff.length === 1 && boarding[0].id === dropOff[0].id)
      return "This route has one stop for both boarding and drop-off. Add a second stop, then put boarding before drop-off.";
    if (!boarding.some((start) => dropOff.some((end) => start.sequence < end.sequence)))
      return "A boarding stop must come before a drop-off stop. Use the arrows to put them in travel order.";
    return "";
  })();

  async function addTransportStop() {
    if (!stopCity.trim() || !stopName.trim() || stopBusy) {
      if (!stopCity.trim() || !stopName.trim()) setRouteStopsError("Choose a city and enter a stop name before adding it.");
      return;
    }
    setRouteStopsError("");
    if (draft.routeMode === "new") {
      if (transportStops.length >= 98) {
        setRouteStopsError("A route can have up to 100 stops, including its start and destination.");
        return;
      }
      setTransportStops((rows) => [...rows, { id: crypto.randomUUID(), name: stopName.trim(), city: stopCity.trim(), pointType: stopPointType }]);
      setStopName("");
      setStopCity("");
      setFieldErrors((errors) => { const next = { ...errors }; delete next.routeStops; return next; });
      return;
    }
    if (!draft.routeId) {
      setRouteStopsError("Select a saved route before adding a stop.");
      return;
    }
    setStopBusy(true);
    try {
      const created = await createStop(draft.routeId, { name: stopName.trim(), city: stopCity.trim(), pointType: stopPointType });
      const orderedStops = [...routeStops].sort((a, b) => a.sequence - b.sequence);
      const lastDropOff = orderedStops.findLastIndex((stop) => stop.status === "ACTIVE" && stop.points.some((point) => point.status === "ACTIVE" && (point.pointType === "DROP_OFF" || point.pointType === "BOTH")));
      if (lastDropOff >= 0) {
        const ids = orderedStops.map((stop) => stop.id);
        ids.splice(lastDropOff, 0, created.id);
        await reorderRouteStops(draft.routeId, ids);
      }
      setRouteStops((await getRoute(draft.routeId)).stops);
      setStopName("");
      setStopCity("");
      setFieldErrors((errors) => { const next = { ...errors }; delete next.routeStops; return next; });
      setError("");
    } catch (cause) {
      setRouteStopsError(cause instanceof Error ? cause.message : "Could not add this stop. Try again.");
      try { setRouteStops((await getRoute(draft.routeId)).stops); } catch { /* Keep the current list visible. */ }
    } finally {
      setStopBusy(false);
    }
  }
  const currentBranch = branches.find(
    (branch) =>
      branch.id === user?.branchId &&
      (!agencyId || branch.agencyId === agencyId),
  );
  const availableBranches = branches.filter((branch) => (!agencyId || branch.agencyId === agencyId) && branch.status === "ACTIVE");
  const selectedBranchIds = draft.branchIds.length ? draft.branchIds : draft.branchId ? [draft.branchId] : [];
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
    if (index >= 1 && !selectedBranchIds.length) errors.branchId = "Select at least one branch.";
    if (index >= 1) {
      if (!agencyId) errors.agencyId = "Select an agency.";
      if (draft.routeMode === "existing" && (!draft.routeId || !selectedRoute))
        errors.routeId = draft.type === "TOUR" ? "Select a tour package route." : "Select a normal trip route.";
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
      if (!tripId && draft.type === "TOUR" && draft.travelDate && draft.travelDate < new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })) errors.travelDate = "Choose today or a future travel date.";
      if (draft.returnDate && draft.returnDate < draft.travelDate)
        errors.returnDate = "Return date must be on or after travel date.";
      if (draft.durationDays && (!Number.isInteger(Number(draft.durationDays)) || Number(draft.durationDays) < 1))
        errors.durationDays = "Enter at least one day.";
      if (draft.type === "TRANSPORT" && draft.departureTime && !Number.isFinite(time(draft.departureTime)))
        errors.departureTime = "Enter a valid departure time.";
      if (repeatingTransport && !draft.departureTime)
        errors.departureTime = "Set a departure time to repeat this normal trip.";
      if (
        draft.type === "TRANSPORT" && draft.arrivalTime &&
        (!draft.departureTime || !Number.isFinite(time(draft.arrivalTime)) ||
          time(draft.arrivalTime) <= time(draft.departureTime))
      )
        errors.arrivalTime =
          "Set a departure time before arrival, and make sure arrival is later.";
    }
    if (index >= 5 && repeatingTransport) {
      if (draft.routeMode !== "existing")
        errors.weekly = "Choose a saved route before repeating this trip.";
      else if (tourRepeatMode === "WEEKLY" && (!weekdays.length || (repeatEndDate && (repeatEndDate < draft.travelDate || Date.parse(repeatEndDate) - Date.parse(draft.travelDate) > 365 * 86400000))))
        errors.weekly = "Choose at least one weekday. The end date must be on or after travel date and within one year.";
      else if (tourRepeatMode === "DATES" && (!tourDates.length || tourDates.some((date) => date < draft.travelDate || Date.parse(date) - Date.parse(draft.travelDate) > 365 * 86400000)))
        errors.weekly = "Choose one or more dates on or after the travel date, within one year.";
    }
    if (index >= 3 && draft.type === "TOUR") {
      const tourStopErrors = validateTourStops(stops, draft);
      Object.assign(errors, tourStopErrors);
    }
    if (index >= 3 && draft.type === "TRANSPORT" && routeStopIssue)
      errors.routeStops = routeStopIssue;
    if (index >= 4 && draft.type === "TOUR" && draft.capacity.trim() !== "" &&
        (!Number.isInteger(Number(draft.capacity)) || Number(draft.capacity) < 1))
      errors.capacity = "Enter a capacity of at least one traveller.";
    if (index >= 4) prices.forEach((price, i) => {
      if (!price.label.trim() || !price.amount.trim() || !Number.isFinite(Number(price.amount)) || Number(price.amount) < (draft.type === "TRANSPORT" ? 0 : 0.01) || (price.amountType === "PERCENTAGE" && Number(price.amount) > 100))
        errors[`price-${i}`] = `Complete price or discount ${i + 1} with a valid amount.`;
      if (price.kind === "DISCOUNT" && price.audience === "CUSTOM" && !price.label.trim())
        errors[`price-${i}`] = "Name this custom discount.";
    });
    if (index >= 4) {
      const categories = prices.filter(price => price.kind === "PRICE");
      if (!categories.length || categories.filter(price => price.isDefault).length !== 1 || categories.some(price => !price.busType || !price.seatType)) errors.categories = "Add at least one valid fare category and choose a default.";
      if (new Set(categories.map(price => `${price.busType}:${price.seatType}:${price.berthType ?? ""}`)).size !== categories.length) errors.categories = "Each bus, seat and berth combination can be priced once.";
      if (categories.some(price => price.amountType !== "FIXED" || (price.berthType && !["UPPER", "LOWER"].includes(price.berthType)))) errors.categories = "Fare categories must use fixed prices and valid seat details.";
      const discounts = prices.filter(price => price.kind === "DISCOUNT");
      if (new Set(discounts.map(price => price.audience)).size !== discounts.length) errors.categories = "Add each discount only once.";
      if (discounts.some(price => !["COUPLE", "CHILD", "CUSTOM"].includes(price.audience) || (price.audience === "CUSTOM" && !price.label.trim()) || Number(price.amount) <= 0 || (price.amountType === "PERCENTAGE" && Number(price.amount) > 100))) errors.categories = "Enter a valid discount and name custom discounts.";
    }
    setFieldErrors(errors);
    return Object.values(errors)[0] ?? "";
  }
  function next() {
    const issue = validate(draft.type === "TOUR" ? [0, 2, 3, 4, 4, 4][step] : [0, 2, 3, 4, 5, 5][step]);
    if (issue) {
      setError(issue);
      return;
    }
    if (draft.type === "TOUR" && step === 4 && repeatingTour && !recurrencePreview.length) {
      void save().then((previewReady) => {
        if (previewReady !== true) return;
        setStep(5);
        updateUrl(draft.type, 5);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      return;
    }
    if (draft.type === "TRANSPORT" && step === 4 && repeatingTransport && !recurrencePreview.length) {
      void save().then((previewReady) => {
        if (previewReady !== true) return;
        setStep(5);
        updateUrl(draft.type, 5);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      return;
    }
    setError("");
    const nextStep = Math.min(finalStep, step + 1);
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
      branchIds: selectedBranchIds.length ? selectedBranchIds : [effectiveBranchId],
      routeId: draft.routeId,
      busId: draft.busId || null,
      driverId: draft.driverId || null,
      tripCode: draft.tripCode.trim(),
      startDate: draft.travelDate,
      endDate: tourRepeatMode === "WEEKLY" ? repeatEndDate || undefined : undefined,
      dayTimings: weekly.dayTimings,
      weekdays: tourRepeatMode === "WEEKLY" ? weekdays : [],
      dates: tourRepeatMode === "DATES" ? tourDates : undefined,
      dateTimings: tourRepeatMode === "DATES"
        ? tourDates.map((date) => ({ date, ...customDateTimings[date] })).filter((timing) => timing.departureTime || timing.arrivalTime)
        : undefined,
      departureTime: istTime(draft.departureTime).toISOString(),
      arrivalTime: draft.arrivalTime
        ? istTime(draft.arrivalTime).toISOString()
        : null,
      fare: Number(prices.find((price) => price.kind === "PRICE" && price.isDefault)?.amount ?? draft.fare),
      prices: prices.map((price) => ({ ...price, amount: Number(price.amount) })),
    };
  }
  async function save() {
    if (saveInFlight.current || created) return;
    const issue = validate(draft.type === "TRANSPORT" && repeatingTransport ? 5 : 4);
    if (issue) {
      setError(issue);
      return;
    }
    if (
      tripId &&
      draft.type === "TOUR" &&
      bookingCount &&
      !window.confirm(
        "This tour package already has bookings. Changes to itinerary or timing will affect those travellers. Save changes?",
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
      if (repeatingTour && !recurrencePreview.length) {
        if (draft.routeMode !== "existing" || (tourRepeatMode === "WEEKLY" && !weekdays.length) || (tourRepeatMode === "DATES" && !tourDates.length)) {
          setError("Choose an existing route and at least one weekday or calendar date.");
          return;
        }
        const start = new Date(`${draft.travelDate}T00:00:00.000Z`);
        const endDate = tourRepeatMode === "DATES"
          ? [...tourDates].sort().at(-1) || draft.travelDate
          : repeatEndDate || new Date(start.getTime() + 27 * 86400000).toISOString().slice(0, 10);
        const end = new Date(`${endDate}T00:00:00.000Z`);
        if (!Number.isFinite(start.getTime()) || end < start || end.getTime() - start.getTime() > 365 * 86400000) {
          setError("Choose an end date within one year of the first tour package date.");
          return;
        }
        const preview = buildTourRepeatDates(draft.travelDate, endDate, tourRepeatMode === "WEEKLY" ? weekdays : [], tourRepeatMode === "DATES" ? tourDates : []);
        if (!preview.length) {
          setError("Choose a weekday in the repeat range or a calendar date on or after the first tour package date.");
          return;
        }
        const baseCode = draft.tripCode.trim().slice(0, 29);
        setRecurrencePreview(preview.map((date) => ({
          date,
          tripCode: `${baseCode}-${date.replaceAll("-", "")}`,
          departureTime: "",
          arrivalTime: null,
          create: true,
        })));
        return true;
      }
      if (repeatingTransport) {
        if (!recurrencePreview.length) {
          const preview = await previewRecurringTrips(recurrencePayload());
          setRecurrencePreview(preview);
          return true;
        }
        const result = await createRecurringTrips(recurrencePayload());
        if (!result.created.length) {
          setError(
            result.skipped.map((s) => `${s.date}: ${s.reason}`).join(" · ") ||
              "No normal trips were created.",
          );
          return;
        }
        if (onSaved) { onSaved(await getTrip(result.created[0].id)); return; }
        setCreated({
          type: "TRANSPORT",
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
        branchIds: selectedBranchIds.length ? selectedBranchIds : [effectiveBranchId],
        type: draft.type,
        routeId: draft.routeMode === "existing" ? draft.routeId : undefined,
        newRoute:
          draft.routeMode === "new"
            ? {
                name: draft.routeName.trim(),
                code: routeCode,
                source: draft.source.trim(),
                destination: draft.destination.trim(),
                ...(draft.type === "TRANSPORT" ? { stops: transportStops.map(({ name, city, pointType }) => ({ name, city, pointType })) } : {}),
              }
            : undefined,
        tripCode: draft.tripCode.trim(),
        travelDate: new Date(`${draft.travelDate}T00:00:00.000Z`).toISOString(),
        departureTime: draft.departureTime ? istTime(draft.departureTime).toISOString() : null,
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
      fare: Number(prices.find(p=>p.kind==="PRICE" && p.isDefault)?.amount ?? draft.fare),
        returnDate: draft.returnDate || null,
        durationDays: draft.durationDays ? Number(draft.durationDays) : null,
        prices: prices.map((p) => ({ kind:p.kind, label:p.label.trim(), amount:Number(p.amount), amountType:p.amountType, basis:p.basis, audience:p.audience || null, details:p.details || null, busType:p.busType ?? null, seatType:p.seatType ?? null, berthType:p.berthType ?? null, isDefault:p.isDefault ?? false })),
        status: draft.status,
        itinerary:
          draft.type === "TOUR"
            ? stops.map((s) => ({
                kind:s.kind, city:s.city || null, title:s.title || null, place:s.place || null,
                dayNumber:s.dayNumber ? Number(s.dayNumber) : null,
                visitDate:s.visitDate || null,
                arrivalTime:s.arrivalTime ? istTime(s.arrivalTime).toISOString() : null,
                departureTime:s.departureTime ? istTime(s.departureTime).toISOString() : null,
                overnight:s.overnight || null, notes:s.notes || null,
              }))
            : [],
      };
      if (repeatingTour) {
        const seriesId = crypto.randomUUID();
        const startDate = new Date(`${draft.travelDate}T00:00:00.000Z`);
        const shiftIso = (value: string | null | undefined, offset: number) => {
          if (!value) return value;
          const date = new Date(value);
          date.setUTCDate(date.getUTCDate() + offset);
          return date.toISOString();
        };
        const createdTrips = [];
        const failedOccurrences: { date: string; reason: string }[] = [];
        for (const occurrence of recurrencePreview.filter((item) => item.create)) {
          const dateDelta = Math.round((new Date(`${occurrence.date}T00:00:00.000Z`).getTime() - startDate.getTime()) / 86400000);
          try {
            createdTrips.push(await createTrip({
              ...payload,
              seriesId,
              tripCode: occurrence.tripCode,
              travelDate: new Date(`${occurrence.date}T00:00:00.000Z`).toISOString(),
              returnDate: draft.returnDate ? shiftIso(new Date(`${draft.returnDate}T00:00:00.000Z`).toISOString(), dateDelta)?.slice(0, 10) : null,
              departureTime: shiftIso(payload.departureTime, dateDelta),
              arrivalTime: shiftIso(payload.arrivalTime, dateDelta),
              itinerary: (payload.itinerary as { visitDate: string | null; arrivalTime: string | null; departureTime: string | null }[]).map((stop) => ({
                ...stop,
                visitDate: shiftIso(stop.visitDate, dateDelta),
                arrivalTime: shiftIso(stop.arrivalTime, dateDelta),
                departureTime: shiftIso(stop.departureTime, dateDelta),
              })),
            }));
          } catch (cause) {
            failedOccurrences.push({ date: occurrence.date, reason: cause instanceof Error ? cause.message : "Unable to create this occurrence." });
          }
        }
        const firstCreated = createdTrips[0];
        if (!firstCreated) throw new Error(failedOccurrences.map((item) => `${item.date}: ${item.reason}`).join(" · ") || "No tour packages were created.");
        if (draftId) await completeTripDraft(draftId, firstCreated.id);
        if (onSaved) { onSaved(firstCreated); return; }
        setCreated({
          type: "TOUR",
          tripId: firstCreated.id,
          tripCode: firstCreated.tripCode,
          count: createdTrips.length,
          skipped: failedOccurrences,
          travelDate: draft.travelDate,
          returnDate: draft.returnDate,
          durationDays: draft.durationDays,
          capacity: draft.capacity,
          stops: stops.map((stop) => ({ ...stop, dayNumber: stop.dayNumber ? Number(stop.dayNumber) : null })),
          prices: prices.map((price) => ({ ...price, amount: Number(price.amount) })),
        });
        return;
      }
      const saved = tripId
        ? await updateTrip(tripId, payload)
        : await createTrip(payload);
      if (onSaved) {
        onSaved(saved);
      } else if (tripId) {
        router.push(`/dashboard/trips/${saved.id}`);
        router.refresh();
      } else {
        if (draftId) await completeTripDraft(draftId, saved.id);
        const successUrl = new URL(window.location.href);
        if (draft.type === "TOUR") successUrl.searchParams.set("tourCreated", "success");
        window.history.replaceState(null, "", successUrl.pathname + successUrl.search);
        setCreated({
          type: draft.type,
          tripId: saved.id,
          tripCode: saved.tripCode,
          count: 1,
          skipped: [],
          travelDate: draft.travelDate,
          returnDate: draft.returnDate,
          durationDays: draft.durationDays,
          capacity: draft.capacity,
          stops: stops.map(s=>({...s, dayNumber:s.dayNumber ? Number(s.dayNumber) : null})),
          prices: prices.map(p=>({...p, amount:Number(p.amount)})),
        });
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Unable to save trip";
      if (draft.type === "TRANSPORT" && /boarding|drop-off|route.*stops/i.test(message)) {
        setFieldErrors((current) => ({ ...current, routeStops: message }));
        setStep(2);
        updateUrl(draft.type, 2);
      }
      setError(message);
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  }
  async function saveDraftAndExit() {
    setSaving(true);
    try {
      const saved = await saveTripDraft({ id:draftId, agencyId, tripCode:draft.tripCode, data:{ draft, stops, transportStops, prices, pricingBusTypes: selectedBusTypes, pricingSeatTypes: selectedSeatTypes, step, wizardVersion: 2, tourRepeatMode, weekly, tourDates, customDateTimings } });
      router.push(`/dashboard/trips?draftSaved=${encodeURIComponent(saved.tripCode)}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save draft"); }
    finally { setSaving(false); }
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
        departure={created.departure || draft.departureTime || draft.travelDate}
        agencyName={user?.agencyName ?? "Travel Agency"}
        contact={user?.email ?? ""}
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
        steps={stepLabels}
        current={displayedStep - 1}
        label="Trip setup steps"
        busy={saving}
        onStepChange={(index) => {
          const targetStep = draft.type === "TRANSPORT" && !showTransportTypeStep ? index + 1 : index;
          setStep(targetStep);
          updateUrl(draft.type, targetStep);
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
                    const targetStep = key === "routeStops" ? 2 : [
                      "agencyId",
                      "branchId",
                      "routeId",
                      "routeName",
                      "routeCode",
                      "source",
                      "destination",
                    ].includes(key)
                      ? 1
                      : key === "capacity" && draft.type === "TOUR"
                        ? 5
                      : (key === "categories" || key.startsWith("price-")) && draft.type === "TOUR"
                        ? 3
                      : key.startsWith("stop-")
                        ? 3
                        : draft.type === "TRANSPORT" ? 1 : 2;
                    setStep(targetStep);
                    updateUrl(draft.type, targetStep);
                    requestAnimationFrame(() =>
                      formRef.current
                        ?.querySelector<HTMLElement>(
                          key === "routeStops"
                            ? "[data-route-stops-error]"
                            : key.startsWith("stop-")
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
          STEP {displayedStep} OF {stepLabels.length}
        </div>
        <form
          ref={formRef}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (step < finalStep) next();
            else void save();
          }}
        >
          {step === 0 && (draft.type === "TOUR" || showTransportTypeStep) && (
            <>
              <h2>What kind of trip is this?</h2>
              <p className="trip-section-description">
                Choose how travellers will book. Use Normal trip for a bus service
                with seat bookings, or Tour package for a complete journey with a
                shared itinerary and traveller capacity.
              </p>
              <div className="trip-type-grid">
                <button
                  type="button"
                  className={transportStyle}
                  aria-pressed={draft.type === "TRANSPORT"}
                  disabled={Boolean(tripId && bookingCount)}
                  onClick={() => {
                    set("type", "TRANSPORT");
                    if (step === 0 && !showTransportTypeStep) {
                      setStep(1);
                      updateUrl("TRANSPORT", 1);
                    }
                  }}
                >
                  <BusFront size={30} aria-hidden="true" />{" "}
                  <strong>Normal trip</strong>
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
                  <strong>Tour package</strong>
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
              <div className="trip-route-layout">
              <div className="record-form-grid">
                {user?.role === "SUPER_ADMIN" && (
                  <label className="trip-agency-field">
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
                <BranchMultiSelect
                  branches={availableBranches}
                  selectedIds={selectedBranchIds}
                  onChange={setSelectedBranches}
                  currentBranchId={currentBranch?.id}
                  required
                  describedBy={fieldErrors.branchId ? "trip-error-branchId" : undefined}
                />
                {fieldError("branchId")}
                <label className="trip-code-field">
                    <span className="field-caption">Trip code <LockKeyhole size={13} aria-hidden="true" /></span>
                    <input readOnly value={draft.tripCode} aria-describedby="trip-code-help" />
                    <span id="trip-code-help" className="trip-field-help">Generated automatically. This code cannot be edited.</span>
                  </label>
              </div>
              {draft.routeMode === "existing" ? (
                <div className="record-form-grid trip-route-resource-grid">
                  <label className="trip-route-select-field">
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
                      onChange={(e) => {
                        if (e.target.value === "__add_route__") { setQuickResource("route"); return; }
                        set("routeId", e.target.value);
                      }}
                    >
                      <option value="">Select route</option>
                      {visibleRoutes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} · {r.source} →{" "}
                          {r.destination || "Multiple locations"}
                        </option>
                      ))}
                      {(user?.role === "SUPER_ADMIN" || user?.permissions.includes("route:create")) && <QuickAddOption resource="route" />}
                    </select>
                    {fieldError("routeId")}
                  </label>
                  <div className="trip-resource-field">
                    <label>
                      <span className="field-caption">Bus <small>Optional</small></span>
                      <select name="busId" aria-invalid={Boolean(fieldErrors.busId)} aria-describedby={fieldErrors.busId ? "trip-error-busId" : undefined} value={draft.busId} onChange={(e) => { if (e.target.value === "__add_bus__") { setQuickResource("bus"); return; } set("busId", e.target.value); }}>
                        <option value="">Assign a bus later</option>
                        {buses.filter((bus) => !draft.branchId || (bus.branch?.id ?? bus.branchId) === draft.branchId || bus.branchIds?.includes(draft.branchId)).map((bus) => <option key={bus.id} value={bus.id}>{bus.busNumber}</option>)}
                        {(user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:create")) && <QuickAddOption resource="bus" />}
                      </select>
                      {fieldError("busId")}
                    </label>
                  </div>
                  <div className="trip-resource-field">
                    <label>
                      <span className="field-caption">Driver <small>Optional</small></span>
                      <select name="driverId" aria-invalid={Boolean(fieldErrors.driverId)} aria-describedby={fieldErrors.driverId ? "trip-error-driverId" : undefined} value={draft.driverId} onChange={(e) => { if (e.target.value === "__add_driver__") { setQuickResource("driver"); return; } set("driverId", e.target.value); }}>
                        <option value="">Assign a driver later</option>
                        {drivers.filter((driver) => !draft.branchId || driver.branch.id === draft.branchId || driver.branchIds?.includes(draft.branchId)).map((driver) => <option key={driver.id} value={driver.id}>{driver.firstName} {driver.lastName}</option>)}
                        {(user?.role === "SUPER_ADMIN" || user?.permissions.includes("driver:create")) && <QuickAddOption resource="driver" />}
                      </select>
                      {fieldError("driverId")}
                    </label>
                  </div>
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
                      Tour packages without a destination use the start and TOUR.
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
              {draft.type === "TRANSPORT" && (
                <div className="record-form-grid trip-normal-schedule-fields">
                  <label>
                    <span className="field-caption">Travel date <RequiredMark required /></span>
                    <input
                      required
                      type="date"
                      name="travelDate"
                      aria-invalid={Boolean(fieldErrors.travelDate)}
                      aria-describedby={fieldErrors.travelDate ? "trip-error-travelDate" : undefined}
                      value={draft.travelDate}
                      onChange={(e) => set("travelDate", e.target.value)}
                    />
                    {fieldError("travelDate")}
                  </label>
                  <label>
                    <span className="field-caption">Departure time <small>Optional</small></span>
                    <input
                      type="time"
                      name="departureTime"
                      aria-invalid={Boolean(fieldErrors.departureTime)}
                      aria-describedby={fieldErrors.departureTime ? "trip-error-departureTime" : undefined}
                      value={draft.departureTime.slice(11, 16)}
                      disabled={!draft.travelDate}
                      onChange={(e) => set("departureTime", e.target.value && draft.travelDate ? `${draft.travelDate}T${e.target.value}` : "")}
                    />
                    {fieldError("departureTime")}
                    <span className="trip-field-help">Uses the travel date above as the departure date.</span>
                  </label>
                </div>
              )}
              {tripId && draft.type === "TRANSPORT" && (
                <label>
                  <span className="field-caption">Status</span>
                  <select value={draft.status} onChange={(e) => set("status", e.target.value)}>
                    {["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"].map((status) => <option key={status}>{status}</option>)}
                  </select>
                </label>
              )}
              </div>
              {draft.type === "TRANSPORT" && (draft.busId || draft.driverId) && !draft.arrivalTime && (
                <p className="trip-warning">An assigned bus or driver stays reserved until an arrival time is added or the trip is completed. Add arrival times to reuse the same assignment across weekly trips.</p>
              )}
            </>
          )}
          {step === 1 && draft.type === "TOUR" && (
            <>
              <div className={cn("record-form-grid", draft.type === "TOUR" && "trip-tour-schedule-grid")}>
                {draft.type === "TOUR" && (
                  <label>
                    <span className="field-caption">
                      Travel date <RequiredMark required />
                    </span>
                    <input
                      required
                      type="date"
                      name="travelDate"
                      min={!tripId ? new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : undefined}
                      aria-invalid={Boolean(fieldErrors.travelDate)}
                      aria-describedby={
                        fieldErrors.travelDate ? "trip-error-travelDate" : undefined
                      }
                      value={draft.travelDate}
                      onChange={(e) => set("travelDate", e.target.value)}
                    />
                    {fieldError("travelDate")}
                  </label>
                )}
                {draft.type === "TOUR" && (
                  <label>
                    <span className="field-caption">
                      Return date <small>Optional</small>
                    </span>
                    <input
                      type="date"
                      name="returnDate"
                      min={draft.travelDate}
                      aria-invalid={Boolean(fieldErrors.returnDate)}
                      aria-describedby={
                        fieldErrors.returnDate ? "trip-error-returnDate" : undefined
                      }
                      value={draft.returnDate}
                      onChange={(e) => set("returnDate", e.target.value)}
                    />
                    {fieldError("returnDate")}
                  </label>
                )}
                {draft.type === "TOUR" && (
                  <label>
                    <span className="field-caption">
                      Total days <small>Calculated from dates</small>
                    </span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={draft.durationDays}
                      placeholder="Select both dates"
                      readOnly
                      aria-label="Total days, calculated from travel and return dates"
                    />
                    {fieldError("durationDays")}
                  </label>
                )}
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
          {step === 2 && (
            <>
              {draft.type === "TRANSPORT" && <h2>Route stops</h2>}
              {draft.type === "TOUR" ? (
                <>
                  <div className="trip-daily-schedule-header">
                    <div>
                      <h2>Daily schedule</h2>
                      <p className="muted">Add tour package stops in sequence. City, place, activity, dates, and times are optional.</p>
                    </div>
                    <Button type="button" onClick={addStop}>
                      <Plus size={16} aria-hidden="true" /> Add daily schedule
                    </Button>
                  </div>

                  <div className="trip-tour-schedule-layout">
                    <div className="trip-tour-schedule-form">
                      {stops.length === 0 ? (
                        <div className="trip-stops-empty-card">
                          <div className="trip-stops-empty-icon">
                            <Compass size={30} aria-hidden="true" />
                          </div>
                          <h3>No schedule items yet</h3>
                          <p>Add stops to your tour package such as travel stops, hotels, meals, or sightseeing activities.</p>
                          <Button type="button" onClick={addStop}>
                            <Plus size={16} aria-hidden="true" /> Add first schedule stop
                          </Button>
                        </div>
                      ) : (
                        <>
                          {stops.map((stop, index) => (
                            <div className="trip-stop-card" key={index}>
                              <div tabIndex={-1} data-stop-error={index}>
                                {fieldError(`stop-${index}`)}
                              </div>
                              <div className="trip-stop-heading">
                                <div className="trip-stop-heading-title">
                                  <span className="trip-stop-seq">#{index + 1}</span>
                                  <strong>Schedule item {index + 1}</strong>
                                </div>
                                <button
                                  type="button"
                                  className="trip-stop-remove-btn"
                                  onClick={() => removeStop(index)}
                                >
                                  Remove
                                </button>
                              </div>
                              <div className="record-form-grid trip-tour-stop-fields">
                                <label className="trip-tour-stop-half">
                                  <span className="field-caption">Type</span>
                                  <select value={stop.kind} onChange={e=>updateStop(index,"kind",e.target.value)}>
                                    {[["STOP","Travel stop"],["HOTEL","Hotel / stay"],["ACTIVITY","Activity"],["MEAL","Meal"],["OTHER","Other"]].map(([v,l])=><option key={v} value={v}>{l}</option>)}
                                  </select>
                                </label>
                                <label className="trip-tour-stop-half">
                                  <span className="field-caption">City</span>
                                  <LocationInput kind="city" value={stop.city ?? ""} maxLength={160} onValueChange={value=>updateStop(index,"city",value)} placeholder="Search city, state, or pincode" />
                                </label>
                                <label className="trip-tour-stop-half">
                                  <span className="field-caption">Place</span>
                                  <input value={stop.place} onChange={e=>updateStop(index,"place",e.target.value)} placeholder="Hotel or meeting point" />
                                </label>
                                <label className="trip-tour-stop-half">
                                  <span className="field-caption">Activity</span>
                                  <input value={stop.title} onChange={e=>updateStop(index,"title",e.target.value)} placeholder="e.g. Amber Fort visit" />
                                </label>
                                <label>
                                  <span className="field-caption">
                                    Day number
                                    {draft.durationDays && <small>(1 to {draft.durationDays})</small>}
                                  </span>
                                  <input
                                    type="number"
                                    min="1"
                                    max={draft.durationDays || undefined}
                                    value={stop.dayNumber}
                                    onChange={(e) => updateStop(index, "dayNumber", e.target.value)}
                                    aria-invalid={Boolean(fieldErrors[`stop-${index}-dayNumber`])}
                                    aria-describedby={fieldErrors[`stop-${index}-dayNumber`] ? `trip-error-stop-${index}-dayNumber` : undefined}
                                    placeholder={draft.durationDays ? `1 - ${draft.durationDays}` : "1"}
                                  />
                                  {fieldError(`stop-${index}-dayNumber`)}
                                </label>
                                <label>
                                  <span className="field-caption">
                                    Date
                                    {draft.travelDate && <small>({draft.travelDate} to {draft.returnDate || draft.travelDate})</small>}
                                  </span>
                                  <input
                                    type="date"
                                    min={draft.travelDate || undefined}
                                    max={draft.returnDate || draft.travelDate || undefined}
                                    value={stop.visitDate}
                                    onChange={(e) => updateStop(index, "visitDate", e.target.value)}
                                    aria-invalid={Boolean(fieldErrors[`stop-${index}-visitDate`])}
                                    aria-describedby={fieldErrors[`stop-${index}-visitDate`] ? `trip-error-stop-${index}-visitDate` : undefined}
                                  />
                                  {fieldError(`stop-${index}-visitDate`)}
                                </label>
                                <label>
                                  <span className="field-caption">Arrival time</span>
                                  <input
                                    type="datetime-local"
                                    min={draft.travelDate ? `${draft.travelDate}T00:00` : undefined}
                                    max={draft.returnDate ? `${draft.returnDate}T23:59` : undefined}
                                    value={stop.arrivalTime}
                                    onChange={(e) => updateStop(index, "arrivalTime", e.target.value)}
                                    aria-invalid={Boolean(fieldErrors[`stop-${index}-arrivalTime`])}
                                    aria-describedby={fieldErrors[`stop-${index}-arrivalTime`] ? `trip-error-stop-${index}-arrivalTime` : undefined}
                                  />
                                  {fieldError(`stop-${index}-arrivalTime`)}
                                </label>
                                <label>
                                  <span className="field-caption">Departure time</span>
                                  <input
                                    type="datetime-local"
                                    min={stop.arrivalTime || (draft.travelDate ? `${draft.travelDate}T00:00` : undefined)}
                                    max={draft.returnDate ? `${draft.returnDate}T23:59` : undefined}
                                    value={stop.departureTime}
                                    onChange={(e) => updateStop(index, "departureTime", e.target.value)}
                                    aria-invalid={Boolean(fieldErrors[`stop-${index}-departureTime`])}
                                    aria-describedby={fieldErrors[`stop-${index}-departureTime`] ? `trip-error-stop-${index}-departureTime` : undefined}
                                  />
                                  {fieldError(`stop-${index}-departureTime`)}
                                </label>
                              </div>
                            </div>
                          ))}
                          <button
                            type="button"
                            className="trip-add-stop-bottom-btn"
                            onClick={addStop}
                          >
                            <Plus size={15} aria-hidden="true" /> Add another schedule stop
                          </button>
                        </>
                      )}
                    </div>
                    <aside className="trip-tour-schedule-sidebar">
                      <ItinerarySidebarPreview
                        departure={draft.travelDate}
                        arrival={draft.returnDate}
                        stops={stops}
                        onEnlarge={() => setPreviewModalOpen(true)}
                      />
                    </aside>
                  </div>
                  {previewModalOpen && (
                    <ItineraryPreviewModal
                      departure={draft.travelDate}
                      arrival={draft.returnDate}
                      stops={stops}
                      durationDays={draft.durationDays ? Number(draft.durationDays) : undefined}
                      onClose={() => setPreviewModalOpen(false)}
                    />
                  )}
                </>
              ) : (
                <div className="trip-route-stops" data-route-stops-error tabIndex={-1}>
                  <p className="trip-section-description">
                    Stops are shared by every trip using this route. Add boarding and drop-off points in travel order.
                    {draft.routeMode === "new" && " The start and destination points are added automatically."}
                  </p>
                  {fieldError("routeStops")}
                  {draft.routeMode === "existing" ? (
                    !draft.routeId ? <p className="trip-stop-notice">Choose a route in Route & locations before adding stops.</p>
                    : loadedRouteId !== draft.routeId ? <p className="trip-stop-notice">Loading stops for this route…</p>
                    : <>
                        {routeStopIssue && <p className="trip-stop-notice trip-stop-notice-error" role="alert">{routeStopIssue}</p>}
                        <RouteStopsManager
                          key={`${draft.routeId}-${routeStops.length}`}
                          routeId={draft.routeId}
                          initialStops={routeStops}
                          canAdd={false}
                          canUpdate={owner}
                          canDelete={false}
                          onChange={(rows) => {
                            setRouteStops(rows);
                            setRouteStopsError("");
                            setFieldErrors((current) => { const next = { ...current }; delete next.routeStops; return next; });
                            setError("");
                          }}
                        />
                      </>
                  ) : <>
                    <div className="trip-route-stop-endpoint"><strong>1 · Boarding</strong><span>{draft.source || "Start location"}</span></div>
                    {transportStops.map((stop, index) => (
                      <div className="trip-route-stop-item" key={stop.id}>
                        <div><strong>{index + 2} · {stop.name}</strong><span>{stop.city || "No city set"} · {stop.pointType === "BOTH" ? "Boarding & drop-off" : stop.pointType === "DROP_OFF" ? "Drop-off" : "Boarding"}</span></div>
                        <div className="trip-route-stop-controls">
                          <button type="button" aria-label={`Move ${stop.name} up`} disabled={index === 0} onClick={() => setTransportStops((rows) => { const next = [...rows]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; })}><ArrowUp size={15} /></button>
                          <button type="button" aria-label={`Move ${stop.name} down`} disabled={index === transportStops.length - 1} onClick={() => setTransportStops((rows) => { const next = [...rows]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; return next; })}><ArrowDown size={15} /></button>
                          <button type="button" onClick={() => setTransportStops((rows) => rows.filter((item) => item.id !== stop.id))}>Remove</button>
                        </div>
                      </div>
                    ))}
                    <div className="trip-route-stop-endpoint"><strong>{transportStops.length + 2} · Drop-off</strong><span>{draft.destination || "Destination"}</span></div>
                  </>}
                  {owner && (draft.routeMode === "new" || draft.routeId) && (
                    <div className="trip-route-stop-add">
                      <h3>Add a route stop</h3>
                      <div className="record-form-grid">
                        <label>City * <LocationInput kind="city" value={stopCity} maxLength={160} onValueChange={(value) => { setStopCity(value); setRouteStopsError(""); }} placeholder="Search city, state, or pincode" /></label>
                        <label>Stop name * <input value={stopName} maxLength={160} onChange={(event) => { setStopName(event.target.value); setRouteStopsError(""); }} placeholder="e.g. Central bus stand" /></label>
                        <label>Stop use <select value={stopPointType} onChange={(event) => setStopPointType(event.target.value as TransportStopDraft["pointType"])}><option value="BOTH">Boarding and drop-off</option><option value="BOARDING">Boarding only</option><option value="DROP_OFF">Drop-off only</option></select></label>
                      </div>
                      <Button type="button" disabled={stopBusy || !stopCity.trim() || !stopName.trim() || (draft.routeMode === "existing" && loadedRouteId !== draft.routeId)} loading={stopBusy} onClick={() => void addTransportStop()}><Plus size={16} /> Add stop</Button>
                    </div>
                  )}
                  {!owner && draft.routeMode === "existing" && <p className="trip-stop-notice">Only an agency owner can change shared route stops. Ask an owner to add or reorder them.</p>}
                </div>
              )}
            </>
          )}
          {step === 3 && (
            <>
              <h2>{draft.type === "TOUR" ? "Tour package pricing" : "Normal trip fares"}</h2>
              <TourPricingEditor mode={draft.type === "TOUR" ? "tour" : "transport"} prices={prices} setPrices={setPrices} selectedBusTypes={selectedBusTypes} setSelectedBusTypes={setSelectedBusTypes} selectedSeatTypes={selectedSeatTypes} setSelectedSeatTypes={setSelectedSeatTypes} errors={fieldErrors} setErrors={setFieldErrors} />
            </>
          )}
          {step === 4 && draft.type === "TOUR" && <TourRepeatStep
            mode={tourRepeatMode}
            onModeChange={(mode) => { setTourRepeatMode(mode); setRecurrencePreview([]); setError(""); }}
            startDate={draft.travelDate}
            weekdays={weekdays}
            onWeekdaysChange={(days) => { setWeekly(current => ({ ...current, weekdays: days })); setRecurrencePreview([]); }}
            endDate={repeatEndDate}
            onEndDateChange={(date) => { setWeekly(current => ({ ...current, endDate: date })); setRecurrencePreview([]); }}
            dates={tourDates}
            onDatesChange={changeRepeatDates}
            previewDates={recurrencePreview.map(item => item.date)}
          />}
          {step === 4 && draft.type === "TRANSPORT" && !tripId && <>
            <TourRepeatStep
              itemLabel="normal trip"
              mode={tourRepeatMode}
              onModeChange={(mode) => { setTourRepeatMode(mode); setRecurrencePreview([]); setError(""); }}
              startDate={draft.travelDate}
              weekdays={weekdays}
              onWeekdaysChange={(days) => { setWeekly(current => ({ ...current, weekdays: days })); setRecurrencePreview([]); }}
              endDate={repeatEndDate}
              onEndDateChange={(date) => { setWeekly(current => ({ ...current, endDate: date })); setRecurrencePreview([]); }}
              dates={tourDates}
              onDatesChange={changeRepeatDates}
              previewDates={recurrencePreview.map(item => item.date)}
              onEditDayTimings={() => setWeeklyOpen(true)}
            />
            {fieldError("weekly")}
          </>}
          {step === finalStep && (
            <>
              {draft.type === "TOUR" && <label className="trip-tour-capacity-field">
                <span className="field-caption">Traveller capacity <small>Optional</small></span>
                <input type="number" min="1" step="1" name="capacity" aria-invalid={Boolean(fieldErrors.capacity)} aria-describedby={fieldErrors.capacity ? "trip-error-capacity" : "trip-capacity-help"} value={draft.capacity} onChange={e=>set("capacity",e.target.value)} />
                {fieldError("capacity")}
                <span id="trip-capacity-help" className="trip-field-help">Leave blank for no fixed traveller limit. Set a number to limit bookings.</span>
              </label>}
              <TripReview
                busy={saving}
                onEdit={(index) => {
                  setStep(draft.type === "TRANSPORT" ? index === 0 && showTransportTypeStep ? 0 : Math.max(1, index === 2 ? 1 : index > 2 ? index - 1 : index) : index);
                  setError("");
                  setFieldErrors({});
                }}
              onRepeatDateChange={changeRepeatDate}
              onRepeatTimeChange={changeRepeatTime}
              onRepeatDateRemove={removeRepeatDate}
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
                    branches.filter((branch) => selectedBranchIds.includes(branch.id))
                      .map((branch) => branch.name).join(", ") || "Not selected",
                  departure: draft.type === "TOUR" ? draft.travelDate : draft.departureTime || draft.travelDate,
                  arrival: draft.type === "TOUR" ? draft.returnDate : draft.arrivalTime,
                  fare: prices.find((price) => price.kind === "PRICE" && price.isDefault)?.amount ?? draft.fare,
                  capacity: draft.capacity,
                  durationDays: draft.durationDays,
                  prices: prices.map(p=>({...p})),
                  repeatDates: (repeatingTour || repeatingTransport) ? recurrencePreview.map(item => item.date) : [],
                  repeatDateRows: repeatingTransport && tourRepeatMode === "DATES" ? repeatDateRows : undefined,
                  repeatDateMin: draft.travelDate,
                  repeatDateMax: maxRepeatDate,
                  bus:
                    buses.find((bus) => bus.id === draft.busId)?.busNumber ??
                    "",
                  driver:
                    (() => {
                      const driver = drivers.find((item) => item.id === draft.driverId);
                      return driver ? `${driver.firstName} ${driver.lastName}`.trim() : "";
                    })(),
                  status: draft.status,
                  stops,
                  weekly: (repeatingTransport || (repeatingTour && tourRepeatMode === "WEEKLY"))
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
                  This tour package has {bookingCount} booking(s). Travellers may be
                  affected by schedule or itinerary changes.
                </p>
              )}
            </>
          )}
          {step === finalStep && repeatingTour && recurrencePreview.length > 0 && (
            <div className="trip-recurrence">
              <strong>{recurrencePreview.filter((x) => x.create).length} {draft.type === "TOUR" ? "tour packages" : "normal trips"} scheduled to be created{!repeatingTour ? "; " + recurrencePreview.filter((x) => !x.create).length + " skipped" : ""}</strong>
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
            {tripId ? <Link className="button button-secondary" href={`/dashboard/trips/${tripId}`}>Cancel</Link> : <Button type="button" variant="secondary" onClick={() => setCancelOpen(true)}>Cancel</Button>}
            {step > (draft.type === "TRANSPORT" && !showTransportTypeStep ? 1 : 0) && (
              <Button
                type="button"
                variant="secondary"
                disabled={saving}
                onClick={() => {
                  setError("");
                  const prevStep = Math.max(draft.type === "TRANSPORT" && !showTransportTypeStep ? 1 : 0, step - 1);
                  setStep(prevStep);
                  updateUrl(draft.type, prevStep);
                }}
              >
                Back
              </Button>
            )}
            {step < finalStep ? (
              <Button type="submit">
                {step === 2 && draft.type === "TOUR" && !stops.length ? "Skip" : "Continue"} <ChevronRight size={16} aria-hidden="true" />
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
                    : repeatingTransport || repeatingTour
                      ? recurrencePreview.length
                        ? repeatingTour ? "Create tour packages" : "Create valid normal trips"
                        : "Preview schedule"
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
            setWeeklyOpen(false);
            setRecurrencePreview([]);
            setError("");
            setFieldErrors({});
          }}
        />
      )}
      {cancelOpen && <div className="trip-modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setCancelOpen(false)}}>
        <section className="trip-modal" role="dialog" aria-modal="true" aria-labelledby="trip-cancel-title">
          <button type="button" className="trip-modal-close" aria-label="Close" onClick={()=>setCancelOpen(false)}>×</button>
          <h2 id="trip-cancel-title">Keep this trip?</h2><p>Save your progress as a draft to continue later, or remove everything you entered.</p>
          {error && <p role="alert" className="state-error">{error}</p>}
          <div className="trip-modal-actions"><Button type="button" variant="secondary" onClick={()=>setCancelOpen(false)}>Keep editing</Button><Button type="button" variant="secondary" onClick={async()=>{if(draftId) await deleteTripDraft(draftId); if (onCancel) onCancel(); else router.push("/dashboard/trips")}}>Remove everything</Button><Button type="button" loading={saving} onClick={()=>void saveDraftAndExit()}>Save as draft</Button></div>
        </section>
      </div>}
      {quickResource && <QuickTripResourceModal resource={quickResource} agencyId={agencyId} branchId={draft.branchId || user?.branchId || branches[0]?.id || ""} tripType={draft.type} routeCodes={visibleRoutes.map(route=>route.code)} onClose={()=>setQuickResource(null)} onCreated={record=>{
        if(quickResource==="route"){const route=record as Route;setRoutes(rows=>[route,...rows]);set("routeId",route.id);set("routeMode","existing");}
        if(quickResource==="bus"){const bus=record as Bus;setBuses(rows=>[bus,...rows]);set("busId",bus.id);}
        if(quickResource==="driver"){const driver=record as Driver;setDrivers(rows=>[driver,...rows]);set("driverId",driver.id);}
        setQuickResource(null);
      }} />}
    </div>
  );
}
