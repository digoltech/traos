"use client";
import { SeatMap } from "../transport/SeatMap";
import { LocationInput } from "../../ui/LocationInput";
import { RequiredMark } from "../../ui/RequiredMark";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { LocalizedValue } from "../../i18n/LocalizedValue";
import { localizeText } from "../../i18n/errors";
import {
  formatDecimal,
  getFormattingLocale,
  useFormatDecimal,
  useFormattingLocale,
} from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";

import "../../styles/booking.css";

import { cn } from "../../lib/utils";
import Link from "next/link";
import { StepProgress } from "../../ui/StepProgress";
import { FormError } from "../../ui/FormError";
import { useRouter } from "next/navigation";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bus,
  CalendarDays,
  Clock3,
  Lock,
  MapPin,
  Percent,
  ReceiptText,
  Search,
  Ticket,
  X,
} from "lucide-react";
import { useConfirmation } from "../../ui/ConfirmationModal";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { PageHeader } from "../../ui/PageHeader";
import { SectionHeader } from "../../ui/SectionHeader";
import { UpcomingTrips } from "../management/UpcomingTrips";
import {
  BookingPassengerInput,
  BookingRecord,
  BookingTrip,
  SeatAvailability,
  type Trip,
  confirmBooking,
  createSeatHold,
  getSeatAvailability,
  getBookingByPnr,
  getTourAvailability,
  releaseSeatHold,
  searchBookingTrips,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { useTranslations } from "../../i18n/LocaleProvider";
import "../../styles/booking-flow.css";
import { TicketView } from "./TicketView";
import { TicketExportMenu } from "./TicketExportMenu";
import { TourBookingFlow } from "./TourBookingFlow";
import { BookingHistory } from "./BookingHistory";
import { BookingTypePicker } from "./BookingTypePicker";
import { TourCatalog } from "./TourCatalog";
import "../../styles/booking-entry.css";

type Passenger = BookingPassengerInput;
type Hold = { holdToken: string; expiresAt: string };
const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const emptyPassenger = (seatName: string): Passenger => ({
  seatName,
  firstName: "",
  lastName: "",
  age: NaN,
  gender: "",
  phone: "",
  email: "",
  documentType: "",
  documentReference: "",
});

export function BookingWorkspace({
  hideHistory = false,
  initialType = null,
  tourId,
  pnr,
}: {
  hideHistory?: boolean;
  initialType?: "TRANSPORT" | "TOUR" | null;
  tourId?: string;
  pnr?: string;
}) {
  const router = useRouter();
  const t = useTranslations();
  const { user } = useAuth();
  const canPay =
    user?.role === "SUPER_ADMIN" ||
    user?.permissions.includes("finance:payment");
  const [step, setStep] = useState(0);
  const [bookingType, setBookingType] = useState<"TRANSPORT" | "TOUR" | null>(initialType);

  function handleChooseType(type: "TRANSPORT" | "TOUR" | null) {
    setBookingType(type);
    setHasManualSearch(false);
    setTrips([]);
    setSearched(false);
    setLoading(false);
    setError("");
    setStep(0);
    const nextUrl = new URL(window.location.href);
    if (type === "TOUR") {
      nextUrl.searchParams.set("type", "tour-packages");
    } else if (type === "TRANSPORT") {
      nextUrl.searchParams.set("type", "standard");
    } else {
      nextUrl.searchParams.delete("type");
    }
    window.history.pushState(null, "", nextUrl.pathname + nextUrl.search);
  }
  const searchInFlight = useRef(false);
  const bookingDialogRef = useRef<HTMLDialogElement>(null);
  const [paymentMode, setPaymentMode] = useState<"LATER" | "FULL" | "PARTIAL">(
    "LATER",
  );
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<
    "CASH" | "BANK_TRANSFER" | "CARD" | "UPI" | "OTHER"
  >("CASH");
  const [paymentReference, setPaymentReference] = useState("");
  const [searched, setSearched] = useState(false);
  const [hasManualSearch, setHasManualSearch] = useState(false);
  const panelTitle = "Find a normal trip";
  const panelDescription = "Browse upcoming departures below, or narrow them by city and travel date.";
  function goToStep(next: number) {
    setStep(next);
    setError("");
    if (next < 2) window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const confirm = useConfirmation();
  const [source, setSource] = useState("");
  const [destination, setDestination] = useState("");
  const [date, setDate] = useState("");
  const [trips, setTrips] = useState<BookingTrip[]>([]);
  const [tourTrip, setTourTrip] = useState<BookingTrip | null>(null);
  const [tourPrefillLoading, setTourPrefillLoading] = useState(Boolean(tourId));
  const [availability, setAvailability] = useState<SeatAvailability | null>(
    null,
  );
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [hold, setHold] = useState<Hold | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [passengers, setPassengers] = useState<Passenger[]>([]);
  const [boardingStopId, setBoardingStopId] = useState("");
  const [dropOffStopId, setDropOffStopId] = useState("");
  const [discountMode, setDiscountMode] = useState<"NONE" | "FIXED" | "PERCENTAGE" | "FINAL_PRICE">("NONE");
  const [discountValue, setDiscountValue] = useState(0);
  const [applyGst, setApplyGst] = useState(false);
  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const availabilityTripId = availability?.trip.id;
  const availableTrips = trips.filter((trip) => trip.availableSeats == null || trip.availableSeats > 0);

  useEffect(() => {
    const dialog = bookingDialogRef.current;
    if (!dialog) return;
    if (step >= 2) {
      if (!dialog.open) dialog.showModal();
      dialog.querySelector<HTMLElement>("#booking-flow-dialog-title")?.focus({ preventScroll: true });
      dialog.querySelector<HTMLElement>(".booking-flow-dialog-body")?.scrollTo({ top: 0 });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [step]);

  useEffect(() => {
    const onPop = () => {
      const params = new URLSearchParams(window.location.search);
      const typeParam = params.get("type");
      setHasManualSearch(false);
      setTrips([]);
      setSearched(false);
      if (params.has("tourId") || typeParam === "tour" || typeParam === "tour-packages" || typeParam === "packages") {
        setBookingType("TOUR");
      } else if (typeParam === "standard" || typeParam === "transport" || typeParam === "trip" || typeParam === "bus") {
        setBookingType("TRANSPORT");
      } else {
        setBookingType(null);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (bookingType !== "TRANSPORT" || pnr || hasManualSearch) return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setLoading(true);
      setError("");
      try {
        const results = await searchBookingTrips({ type: "TRANSPORT" });
        if (active) {
          setTrips(results.filter((trip) => trip.type === "TRANSPORT"));
          setSearched(true);
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : localizeText("Unable to find trips"));
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => { active = false; };
  }, [bookingType, pnr, hasManualSearch]);

  useEffect(() => {
    if (!pnr) return;
    void getBookingByPnr(pnr)
      .then(setBooking)
      .catch((cause) =>
        setError(
          cause instanceof Error
            ? cause.message
            : localizeText("Unable to load booking"),
        ),
      );
  }, [pnr]);

  useEffect(() => {
    if (!tourId) return;

    let active = true;
    void getTourAvailability(tourId)
      .then(({ trip, availablePlaces }) => {
        if (!active) return;
        if (trip.type !== "TOUR") {
          setError("Choose a tour package to continue.");
          return;
        }
        setTourTrip({ ...trip, availableSeats: availablePlaces });
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : localizeText("Unable to load tour package"),
          );
        }
      })
      .finally(() => {
        if (active) setTourPrefillLoading(false);
      });

    return () => {
      active = false;
    };
  }, [tourId]);

  const loadAvailability = useCallback(async (tripId: string) => {
    try {
      setAvailability(await getSeatAvailability(tripId));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to refresh seat availability"),
      );
    }
  }, []);
  useEffect(() => {
    if (!availabilityTripId) return;
    const timer = window.setInterval(
      () => void loadAvailability(availabilityTripId),
      4000,
    );
    return () => window.clearInterval(timer);
  }, [availabilityTripId, loadAvailability]);
  useEffect(() => {
    if (!hold) return;
    const tick = () => {
      const left = Math.max(
        0,
        Math.ceil((new Date(hold.expiresAt).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(left);
      if (!left) {
        setHold(null);
        setStep(2);
        setSelectedSeats([]);
        setPassengers([]);
        setError(
          localizeText("Your seat hold expired. Select the seats again."),
        );
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [hold]);
  async function search(criteria?: { source?: string; destination?: string; date?: string }) {
    if (searchInFlight.current) return;
    const searchSource = criteria?.source ?? source.trim();
    const searchDestination = criteria?.destination ?? destination.trim();
    const searchDate = criteria?.date ?? date;
    if (
      searchSource &&
      searchDestination &&
      searchSource.toLocaleLowerCase() === searchDestination.toLocaleLowerCase()
    ) {
      setError("Choose different departure and destination cities.");
      return;
    }
    setError("");
    searchInFlight.current = true;
    setHasManualSearch(true);
    setLoading(true);
    setTrips([]);
    setSearched(false);
    if (hold) await releaseSeatHold(hold.holdToken).catch(() => undefined);
    setAvailability(null);
    setHold(null);
    setBooking(null);
    setSelectedSeats([]);
    try {
      const results = await searchBookingTrips({
        ...(searchSource ? { source: searchSource } : {}),
        ...(searchDestination ? { destination: searchDestination } : {}),
        ...(searchDate ? { date: searchDate } : {}),
        type: "TRANSPORT",
      });
      setTrips(results.filter((trip) => trip.type === "TRANSPORT"));
      setSearched(true);
      goToStep(1);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to find trips"),
      );
    } finally {
      searchInFlight.current = false;
      setLoading(false);
    }
  }
  async function chooseTrip(trip: BookingTrip) {
    setError("");
    if (trip.type === "TOUR") {
      setTourTrip(trip);
      return;
    }
    if (!source.trim()) setSource(trip.route.source);
    if (!destination.trim()) setDestination(trip.route.destination);
    setDate(trip.travelDate.slice(0, 10));
    setSelectedSeats([]);
    setHold(null);
    setBooking(null);
    setSaving(true);
    try {
      const data = await getSeatAvailability(trip.id);
      setAvailability(data);
      setDiscountMode("NONE");
      setDiscountValue(0);
      setApplyGst(false);
      goToStep(2);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to load trip"),
      );
    } finally {
      setSaving(false);
    }
  }
  async function cancelBookingFlow() {
    if (saving) return;
    const token = hold?.holdToken;
    setStep(0);
    setAvailability(null);
    setHold(null);
    setSelectedSeats([]);
    setPassengers([]);
    setBoardingStopId("");
    setDropOffStopId("");
    setPaymentMode("LATER");
    setPaymentAmount("");
    setPaymentReference("");
    setError("");
    if (token) await releaseSeatHold(token).catch(() => undefined);
  }
  function toggleSeat(name: string) {
    if (hold) return;
    setSelectedSeats((current) =>
      current.includes(name)
        ? current.filter((seat) => seat !== name)
        : [...current, name],
    );
  }
  async function lockSeats() {
    if (!availability || !selectedSeats.length) return;
    setSaving(true);
    setError("");
    try {
      const result = await createSeatHold(availability.trip.id, selectedSeats);
      setHold(result);
      goToStep(3);
      setPassengers(selectedSeats.map(emptyPassenger));
      setIdempotencyKey(crypto.randomUUID());
      const stops = availability.trip.route.stops;
      const matchesCity = (stop: (typeof stops)[number], city: string) =>
        [stop.city, stop.name].some((value) =>
          value?.toLocaleLowerCase().includes(city.trim().toLocaleLowerCase()),
        );
      setBoardingStopId(
        (
          stops.find(
            (stop) =>
              matchesCity(stop, source) &&
              stop.points.some(
                (p) => p.pointType === "BOARDING" || p.pointType === "BOTH",
              ),
          ) ??
          stops.find((stop) =>
            stop.points.some(
              (p) => p.pointType === "BOARDING" || p.pointType === "BOTH",
            ),
          )
        )?.id ?? "",
      );
      setDropOffStopId(
        (
          stops.find(
            (stop) =>
              matchesCity(stop, destination) &&
              stop.points.some(
                (p) => p.pointType === "DROP_OFF" || p.pointType === "BOTH",
              ),
          ) ??
          [...stops]
            .reverse()
            .find((stop) =>
              stop.points.some(
                (p) => p.pointType === "DROP_OFF" || p.pointType === "BOTH",
              ),
            )
        )?.id ?? "",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to lock seats"),
      );
      await loadAvailability(availability.trip.id);
    } finally {
      setSaving(false);
    }
  }
  async function cancelHold() {
    if (
      !(await confirm({
        title: "Release held seats?",
        description:
          "Release the selected seats and clear the passenger information entered for this hold.",
        confirmLabel: "Release seats",
      }))
    )
      return;
    if (hold) await releaseSeatHold(hold.holdToken).catch(() => undefined);
    setHold(null);
    setSelectedSeats([]);
    setPassengers([]);
    goToStep(2);
    if (availability) await loadAvailability(availability.trip.id);
  }
  async function submit() {
    if (!availability || !hold || saving) return;
    if (
      paymentMode === "PARTIAL" &&
      (!Number.isFinite(Number(paymentAmount)) ||
        Number(paymentAmount) <= 0 ||
        Number(paymentAmount) > totalFare)
    ) {
      setError("Advance payment must be greater than zero and cannot exceed the ticket total.");
      return;
    }
    if (
      !Number.isFinite(discountValue) || discountValue < 0 ||
      requestedDiscount < -0.001 || requestedDiscount > manualDiscountBase ||
      normalizedDiscountValue > (cap?.value ?? 0) + 0.000001
    ) {
      setError(
        "Enter a discount within the allowed limit and no more than the base fare.",
      );
      return;
    }
    if (
      !(await confirm({
        title: "Confirm booking?",
        description: `${availability.trip.route.source} → ${availability.trip.route.destination} · ${date} · Seats ${selectedSeats.join(", ")} · ${passengers.map((p) => `${p.firstName} ${p.lastName}`).join(", ")}. Confirm to reserve these seats and issue the ticket. Payment: ${paymentMode === "LATER" ? "record later" : paymentMode === "FULL" ? "full amount received" : `₹${paymentAmount} received`} ${paymentMode !== "LATER" ? paymentMethod : ""}.`,
        confirmLabel: "Confirm booking",
        destructive: false,
      }))
    )
      return;
    if (secondsLeft <= 0) {
      setError(localizeText("Your seat hold expired. Select the seats again."));
      return;
    }
    setSaving(true);
    setError("");
    try {
      const result = await confirmBooking({
        tripId: availability.trip.id,
        holdToken: hold.holdToken,
        idempotencyKey,
        boardingStopId,
        dropOffStopId,
        ...(discount > 0 ? { discountType: cap?.type, discountValue: normalizedDiscountValue } : {}),
        applyGst,
        passengers: passengers.map((passenger, index) => {
          const primary = passengers[0];
          const seatObj = availability.seats.find((s) => s.name === passenger.seatName);
          const defaultGender = seatObj?.restriction === "FEMALE" ? "Female" : seatObj?.restriction === "MALE" ? "Male" : "Other";
          const defaultAge = seatObj?.restriction === "SENIOR" ? 62 : 28;
          return {
            ...passenger,
            firstName: passenger.firstName?.trim() || (index === 0 ? "Primary Traveller" : `Passenger ${passenger.seatName}`),
            lastName: passenger.lastName?.trim() || (index === 0 ? "Guest" : primary?.lastName?.trim() || "Guest"),
            age: Number.isInteger(passenger.age) && passenger.age >= 0 && passenger.age <= 120 ? passenger.age : defaultAge,
            gender: passenger.gender || defaultGender,
            phone: (passenger.phone?.trim() ? passenger.phone : primary?.phone)?.replace(/[ ()-]/g, "") || "",
            email: passenger.email?.trim() || undefined,
            documentType: passenger.documentType || undefined,
            documentReference: passenger.documentReference?.trim() || undefined,
          };
        }),
        ...(paymentMode !== "LATER"
          ? {
              initialPayment: {
                mode: paymentMode,
                ...(paymentMode === "PARTIAL"
                  ? { amount: Number(paymentAmount) }
                  : {}),
                method: paymentMethod,
                reference: paymentReference.trim(),
              },
            }
          : {}),
      });
      setBooking(result);
      router.push(
        `/dashboard/bookings/${encodeURIComponent(result.pnr)}?confirmed=1`,
      );
      setHold(null);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to confirm booking"),
      );
    } finally {
      setSaving(false);
    }
  }
  const points = availability?.trip.route.stops ?? [];
  const boardingSequence = points.find(
    (stop) => stop.id === boardingStopId,
  )?.sequence;
  const dropOffSequence = points.find(
    (stop) => stop.id === dropOffStopId,
  )?.sequence;
  const cap = availability?.discountCap;
  const priceForSeat = (seatName: string) => {
    if (!availability) return 0;
    const categories = availability.trip.prices?.filter((price) => price.kind === "PRICE" && price.busType && price.seatType) ?? [];
    if (!categories.length) return Number(availability.trip.fare ?? 0);
    const seat = availability.seats.find((item) => item.name === seatName);
    const type = (seat?.type ?? "SINGLE").toUpperCase();
    const seatType = type.includes("SLEEPER") ? "SLEEPER" : "SEATER";
    const berthType = type.includes("UPPER") ? "UPPER" : type.includes("LOWER") ? "LOWER" : null;
    const matches = categories.filter((price) => price.busType === availability.trip.bus.climate && price.seatType === seatType);
    const category = matches.find((price) => price.berthType === berthType) ?? matches.find((price) => !price.berthType) ?? categories.find((price) => price.isDefault);
    return Number(category?.amount ?? availability.trip.fare ?? 0);
  };
  const baseFare = Math.round(selectedSeats.reduce((sum, seatName) => sum + priceForSeat(seatName), 0) * 100) / 100;
  const startingSeatFare = availability?.seats.length
    ? Math.min(...availability.seats.map((seat) => priceForSeat(seat.name)))
    : Number(availability?.trip.fare ?? 0);
  const configuredDiscount = Math.round((availability?.trip.prices ?? []).filter((price) => price.kind === "DISCOUNT").reduce((sum, price) => {
    const applicablePassengers = price.audience === "COUPLE"
      ? passengers.length === 2 ? [passengers[0]] : []
      : price.audience === "CHILD" ? passengers.filter((passenger) => passenger.age <= 12) : [];
    return sum + applicablePassengers.reduce((subtotal, passenger) => {
      const unitFare = priceForSeat(passenger.seatName ?? "");
      return subtotal + (price.amountType === "PERCENTAGE" ? unitFare * Number(price.amount) / 100 : Number(price.amount));
    }, 0);
  }, 0) * 100) / 100;
  const manualDiscountBase = Math.max(0, baseFare - configuredDiscount);
  const manualDiscountCap = Math.min(
    manualDiscountBase,
    cap?.type === "PERCENTAGE"
      ? (manualDiscountBase * Math.max(0, cap.value)) / 100
      : Math.max(0, cap?.value ?? 0),
  );
  const gstConfigured = (availability?.pricing?.taxRate ?? 0) > 0;
  const gstRate = applyGst ? (availability?.pricing?.taxRate ?? 0) : 0;
  const gstAfterDiscount = availability?.pricing?.gstAfterDiscount !== false;
  const afterConfiguredDiscountTotal = gstAfterDiscount
    ? manualDiscountBase * (1 + gstRate / 100)
    : baseFare * (1 + gstRate / 100) - configuredDiscount;
  const undiscountedTotal = Math.round(afterConfiguredDiscountTotal * 100) / 100;
  const requestedDiscount = discountMode === "NONE" ? 0
    : discountMode === "PERCENTAGE" ? manualDiscountBase * discountValue / 100
    : discountMode === "FIXED" ? discountValue
    : gstAfterDiscount
      ? manualDiscountBase - discountValue / (1 + gstRate / 100)
      : undiscountedTotal - discountValue;
  const normalizedDiscountValue = cap?.type === "PERCENTAGE"
    ? manualDiscountBase > 0 ? requestedDiscount * 100 / manualDiscountBase : 0
    : Math.round(requestedDiscount * 100) / 100;
  const calculatedDiscount = cap?.type === "PERCENTAGE"
    ? Math.round(manualDiscountBase * normalizedDiscountValue) / 100
    : normalizedDiscountValue;
  const discount = Math.max(0, Math.min(manualDiscountBase, calculatedDiscount));
  const totalDiscount = Math.min(baseFare, configuredDiscount + discount);
  const tax = Math.round(Math.max(0, gstAfterDiscount ? baseFare - totalDiscount : baseFare) * gstRate) / 100;
  const totalFare =
    Math.round((Math.max(0, baseFare - totalDiscount) + tax) * 100) / 100;
  const journeyDate = date ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${date}T00:00:00`)) : "";
  if (tourTrip)
    return (
      <TourBookingFlow key={tourTrip.id} selected={tourTrip} onBack={() => setTourTrip(null)} />
    );
  if (booking)
    return (
      <>
        <PageHeader
          eyebrow="BOOKING DESK"
          title="Ticket details"
          description="Review the journey, passengers and current booking status."
          action={<TicketExportMenu booking={booking} />}
        />
        <TicketView booking={booking} />
        <Link className="button button-secondary" href="/dashboard/bookings">
          Back to bookings
        </Link>
      </>
    );

  if (!bookingType)
    return (
      <>
        <PageHeader
          eyebrow="BOOKING DESK"
          title="New booking"
          description="Choose the kind of journey to book."
        />
        <BookingTypePicker
          onChoose={(type) => {
            handleChooseType(type);
          }}
        />
      </>
    );
  if (bookingType === "TOUR")
    return (
      <>
        <PageHeader
          eyebrow="BOOKING DESK"
          title="Tour packages"
          description="Browse upcoming tour packages and book travellers."
        />
        <FormError message={error} />
        {tourPrefillLoading ? (
          <Card className="booking-flow step-form-panel">Loading selected tour package…</Card>
        ) : (
          <TourCatalog
            onBook={(trip) => setTourTrip(trip)}
            onChangeType={() => handleChooseType(null)}
          />
        )}
      </>
    );

  return (
    <>
      {step < 2 && <FormError message={error} />}
      <div className="booking-flow step-form-panel">
        {step === 0 && (
          <div className="booking-entry-header-actions">
            <Button variant="secondary" onClick={() => handleChooseType(null)} disabled={loading || saving}>
              Change booking type
            </Button>
            <Link href="/dashboard/bookings" className="button button-secondary">{t("Back to bookings")}</Link>
          </div>
        )}
        <div>
        {(
          <Card className={cn("management-form", "booking-search-panel")}>
            <div className="form-step-intro">
              <span className="booking-search-eyebrow">PLAN YOUR JOURNEY</span>
              <h2 data-step-heading>{panelTitle}</h2>
              <p>{panelDescription}</p>
            </div>
            <ValidatedForm
              key={step}
              onSubmit={(event) => {
                event.preventDefault();
                void search();
              }}
            >
              <div className="booking-search-row">
                <label className="booking-search-field">
                  <span className="field-caption">
                    <Translate text={"From"} /> <span className="record-optional" style={{ fontSize: "11px", color: "var(--muted)" }}>(Optional)</span>
                  </span>
                  <span className="booking-search-control">
                    <MapPin size={18} aria-hidden="true" />
                    <LocationInput
                      name="source"
                      placeholder="Any departure city"
                      value={source}
                      onValueChange={setSource}
                    />
                  </span>
                </label>
                <label className="booking-search-field">
                  <span className="field-caption">
                    <Translate text={"To"} /> <span className="record-optional" style={{ fontSize: "11px", color: "var(--muted)" }}>(Optional)</span>
                  </span>
                  <span className="booking-search-control">
                    <MapPin size={18} aria-hidden="true" />
                    <LocationInput
                      name="destination"
                      placeholder="Any destination city"
                      value={destination}
                      onValueChange={setDestination}
                    />
                  </span>
                </label>
                <label className="booking-search-field">
                  <span className="field-caption">
                    <Translate text={"Travel date"} />
                    <span className="record-optional" style={{ fontSize: "11px", color: "var(--muted)" }}>(Optional)</span>
                  </span>
                  <span className="booking-search-control">
                    <CalendarDays size={18} aria-hidden="true" />
                    <input
                      name="travelDate"
                      type="date"
                      min={today}
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                  </span>
                </label>
                <Button
                  className="booking-search-submit"
                  type="submit"
                  loading={loading}
                  loadingLabel="Searching trips…"
                >
                  <Search size={16} />{" "}
                  <LocalizedValue
                    value={loading ? "Searching..." : "Find trips"}
                  />
                </Button>
              </div>
            </ValidatedForm>
          </Card>
        )}
        {searched && availableTrips.length === 0 && (
          <Card className={cn("management-card")}>
            <div style={{ textAlign: "center", padding: "36px 20px" }}>
              <Bus size={36} style={{ margin: "0 auto 12px", color: "var(--muted)" }} />
              <h3 style={{ margin: "0 0 8px" }}>No available normal trips found</h3>
              <p style={{ color: "var(--muted)", maxWidth: "480px", margin: "0 auto 16px", fontSize: "14px" }}>
                {source || destination
                  ? `No scheduled departures match these cities${date ? ` on ${date}` : ""}. Try changing a filter or browse all upcoming trips.`
                  : date ? `No normal trips with available seats depart on ${date}. Try another date or browse all upcoming normal trips.` : "No upcoming normal trips with available seats are scheduled yet."}
              </p>
              {(source || destination || date) && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSource("");
                    setDestination("");
                    setDate("");
                    void search({ source: "", destination: "", date: "" });
                  }}
                >
                  Browse all upcoming trips
                </Button>
              )}
            </div>
          </Card>
        )}
        {loading && !searched && availableTrips.length === 0 && (
          <Card className={cn("management-card", "booking-results-loading")}>
            <Bus size={22} aria-hidden="true" />
            <span role="status">Loading available normal trips…</span>
          </Card>
        )}
        {availableTrips.length > 0 && (
            <Card className={cn("management-card", "booking-results-panel")}>
              <div className="booking-results-heading">
                <div><span className="booking-search-eyebrow">READY TO BOOK</span><h2>Available normal trips</h2><p>Choose a departure, or use the fields above to narrow the list.</p></div>
                <span className="booking-results-count">{availableTrips.length} {availableTrips.length === 1 ? "trip" : "trips"}</span>
              </div>
              {availableTrips.map((trip) => (
                  <div className="booking-bus-result" key={trip.id}>
                    <Bus size={19} />
                    <div>
                      <p className="eyebrow">
                        {trip.type === "TOUR"
                          ? "Tour package"
                          : trip.bus?.operatorName || trip.bus?.busNumber}
                      </p>
                      <strong>
                        {trip.route.source} → {trip.route.destination} ·{" "}
                        {trip.type === "TOUR"
                          ? trip.route.name
                          : trip.bus?.busNumber}
                      </strong>
                      <span>
                        {new Date(trip.travelDate).toLocaleDateString(getFormattingLocale(), {
                          day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
                        })} ·{" "}
                        {trip.departureTime ? new Date(trip.departureTime).toLocaleTimeString(
                          getFormattingLocale(),
                          {
                            hour: "2-digit",
                            minute: "2-digit",
                            timeZone: "Asia/Kolkata",
                          },
                        ) : new Date(trip.travelDate).toLocaleDateString(getFormattingLocale(),{timeZone:"UTC"})}{" "}
                        {trip.departureTime ? "→ " : ""}
                        {trip.arrivalTime
                          ? new Date(trip.arrivalTime).toLocaleTimeString(
                              getFormattingLocale(),
                              {
                                hour: "2-digit",
                                minute: "2-digit",
                                timeZone: "Asia/Kolkata",
                              },
                            )
                          : "Arrival not set"}
                        ·{" "}
                        {trip.type === "TOUR"
                          ? "Tour package"
                          : trip.bus?.busType.replaceAll("_", " ")}{" "}
                        ·{" "}
                        {trip.availableSeats == null ? (
                          "No fixed traveller limit · ₹"
                        ) : (
                          <>
                            {trip.availableSeats}{" "}
                            <Translate
                              text={
                                trip.type === "TOUR"
                                  ? "places · ₹"
                                  : "seats · ₹"
                              }
                            />
                          </>
                        )}
                        {formatDecimal(Number(trip.fare))}{" "}
                        <Translate
                          text={trip.type === "TOUR" ? "/ person" : "/ seat"}
                        />
                      </span>
                    </div>
                    <Button
                      variant="secondary"
                      disabled={saving || trip.availableSeats === 0}
                      onClick={() => void chooseTrip(trip)}
                    >
                      <Translate
                        text={trip.type === "TOUR" ? "Book tour package" : "Select seats"}
                      />{" "}
                      <ArrowRight size={15} />
                    </Button>
                  </div>
                ))}
            </Card>
          )}
        </div>
        <dialog
          ref={bookingDialogRef}
          className="booking-flow-dialog"
          aria-labelledby="booking-flow-dialog-title"
          onCancel={(event) => { event.preventDefault(); void cancelBookingFlow(); }}
        >
          <div className="booking-flow-dialog-content">
            <header className="booking-flow-dialog-header">
              <div>
                <span className="booking-search-eyebrow">STANDARD TRIP BOOKING</span>
                <h2 id="booking-flow-dialog-title" tabIndex={-1}>
                  {step === 2 ? "Choose your seats" : step === 3 ? "Passenger details" : "Price & payment"}
                </h2>
                {availability && <p>Step {step - 1} of 3 · {availability.trip.route.source} → {availability.trip.route.destination} · {journeyDate} · {availability.trip.bus.busNumber}</p>}
              </div>
              <button type="button" className="booking-flow-cancel" disabled={saving} onClick={() => void cancelBookingFlow()}>
                <X size={18} aria-hidden="true" /> Cancel booking
              </button>
            </header>
            <div className="booking-flow-dialog-body">
              <FormError message={error} />
              <StepProgress steps={["Seats", "Passengers", "Price & payment"]} current={step - 2} label="Booking progress" busy={saving} />
              {hold && <div className="booking-hold-bar"><Clock3 size={16} /><span>{t("Seat hold active")} · {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}</span><Button variant="secondary" disabled={saving} onClick={() => void cancelHold()}>{t("Change seats")}</Button></div>}
              {step === 4 && <Button variant="secondary" onClick={() => goToStep(3)} disabled={saving}><ArrowLeft size={16} /> Passenger details</Button>}
        {step === 2 && availability && (
          <Card className={cn("seat-layout-card")}>
            <SectionHeader
              eyebrow={availability.trip.tripCode}
              title={<Translate text={"Select seats"} />}
              action={<Badge>{availability.trip.bus.busType.replaceAll("_", " ")}</Badge>}
            />
            <div className="booking-seat-summary-banner" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "12px", padding: "14px 18px", background: "var(--surface-subtle, #f7f9fa)", borderRadius: "12px", border: "1px solid var(--line, #e2e8f0)", margin: "16px 0 20px" }}>
              <div>
                <span style={{ fontSize: "11px", color: "var(--muted, #64748b)", textTransform: "uppercase", fontWeight: 700 }}>Bus service</span>
                <div style={{ fontWeight: 700, fontSize: "14px" }}>{availability.trip.bus.busNumber} {availability.trip.bus.operatorName ? `· ${availability.trip.bus.operatorName}` : ""}</div>
              </div>
              <div>
                <span style={{ fontSize: "11px", color: "var(--muted, #64748b)", textTransform: "uppercase", fontWeight: 700 }}>Coach layout</span>
                <div style={{ fontWeight: 700, fontSize: "14px" }}>{availability.seats.length} total seats ({availability.rows} rows · {availability.columns} cols)</div>
              </div>
              <div>
                <span style={{ fontSize: "11px", color: "var(--muted, #64748b)", textTransform: "uppercase", fontWeight: 700 }}>Available now</span>
                <div style={{ fontWeight: 700, fontSize: "14px", color: "#16a34a" }}>{availability.seats.filter((s) => s.status === "AVAILABLE").length} seats available</div>
              </div>
              <div>
                <span style={{ fontSize: "11px", color: "var(--muted, #64748b)", textTransform: "uppercase", fontWeight: 700 }}>Starting fare / seat</span>
                <div style={{ fontWeight: 700, fontSize: "14px", color: "var(--brand, #c62828)" }}>₹{formatDecimal(startingSeatFare)}</div>
              </div>
            </div>
            <p className={cn("muted booking-seat-help")}>
              <Translate
                text={
                  "Seat labels show the berth type (U = Upper berth, B = Lower berth) and any passenger eligibility. Check these before assigning passengers."
                }
              />
            </p>
            <div className="seat-map-scroll" role="region" aria-label={t("Seat layout")} tabIndex={0}>
            <SeatMap columns={availability.columns} mapData={availability.mapData} seats={availability.mapSeats ?? availability.seats} renderSeat={(mapSeat) => { const seat = (availability.mapSeats ?? availability.seats).find((entry) => entry.name === mapSeat.name)!;
                const unavailable =
                  seat.status !== "AVAILABLE" &&
                  !selectedSeats.includes(seat.name);
                const selected = selectedSeats.includes(seat.name);
                const isUpper = seat.type === "SLEEPER_UPPER";
                const isLower = seat.type === "SLEEPER_LOWER";
                return (
                  <button
                    key={seat.name}
                    type="button"
                    disabled={unavailable || !!hold}
                    aria-pressed={selected}
                    aria-label={
                      "Seat " +
                      seat.name +
                      (isUpper ? " (Upper berth U)" : isLower ? " (Lower berth B)" : "") +
                      ", " +
                      (unavailable
                        ? "unavailable"
                        : selected
                          ? "selected"
                          : "available")
                    }
                    className={cn(
                      `seat-button seat-${seat.type.toLowerCase().replaceAll("_", "-")} ${unavailable ? "seat-unavailable" : ""} ${selected ? "seat-selected is-selected" : ""}`,
                    )}
                    onClick={() => toggleSeat(seat.name)}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "4px" }}>
                      <b>{unavailable ? "×" : selected ? "✓" : seat.name}</b>
                      {isUpper && (
                        <span className="seat-berth-badge berth-upper" title="Upper berth (U)">U</span>
                      )}
                      {isLower && (
                        <span className="seat-berth-badge berth-lower" title="Lower berth (B)">B</span>
                      )}
                    </div>
                    <small>
                      {isUpper
                        ? "Upper (U)"
                        : isLower
                          ? "Lower (B)"
                          : seat.type === "DOUBLE"
                            ? "Double"
                            : "Seat"}
                    </small>
                    {seat.restriction !== "ALL" && (
                      <small className={cn("booking-seat-restriction")}>
                        <LocalizedValue
                          value={
                            seat.restriction === "SENIOR"
                              ? "Senior only"
                              : `${seat.restriction.toLowerCase()} only`
                          }
                        />
                      </small>
                    )}
                  </button>
                );
            }} />
            </div>
            <div className={cn("seat-legend")}>
              <span>
                <i style={{ width: "14px", height: "14px", display: "inline-block", borderRadius: "3px", border: "1px solid #91bda2", background: "#e9f6ee" }} /> <Translate text={"Available seat"} />
              </span>
              <span>
                <i style={{ width: "14px", height: "14px", display: "inline-block", borderRadius: "3px", background: "var(--brand, #c62828)" }} /> <Translate text={"Selected seat"} />
              </span>
              <span>
                <i className={cn("seat-legend-unavailable")} />{" "}
                <Translate text={"Held or booked"} />
              </span>
              <span>
                <span className="seat-berth-badge berth-upper" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "18px", height: "18px", borderRadius: "4px", background: "#6366f1", color: "#fff", fontSize: "10px", fontWeight: 800 }}>U</span>{" "}
                <Translate text={"Upper berth (U)"} />
              </span>
              <span>
                <span className="seat-berth-badge berth-lower" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "18px", height: "18px", borderRadius: "4px", background: "#0284c7", color: "#fff", fontSize: "10px", fontWeight: 800 }}>B</span>{" "}
                <Translate text={"Lower berth (B)"} />
              </span>
              <span className={cn("booking-seat-restriction")}>
                <Translate text={"Female only"} />
              </span>
              <span className={cn("booking-seat-restriction booking-senior")}>
                <Translate text={"Senior only"} />
              </span>
              <span style={{ marginLeft: "auto", fontWeight: 600 }}>
                <Translate text={"Selected:"} />{" "}
                {selectedSeats.length ? `${selectedSeats.length} seat(s) (${selectedSeats.join(", ")})` : "none"}
              </span>
            </div>
            {!hold && (
              <Button
                onClick={() => void lockSeats()}
                disabled={!selectedSeats.length || saving}
              >
                <Lock size={15} />{" "}
                <LocalizedValue
                  value={
                    saving
                      ? "Locking seats..."
                      : "Lock selected seats for 10 minutes"
                  }
                />
              </Button>
            )}
          </Card>
        )}
        {step === 3 && hold && availability && (
          <Card className={cn("management-form")}>
            <div className="form-step-intro">
              <h2 data-step-heading>Passenger & boarding details</h2>
              <p>Enter each passenger’s details and confirm their boarding and drop-off points.</p>
            </div>
            <ValidatedForm
              key={step}
              onSubmit={(event) => {
                event.preventDefault();
                const primary = passengers[0];
                const primaryCleanPhone = primary?.phone?.replace(/[ ()-]/g, "") ?? "";
                if (!primaryCleanPhone || !/^\+?\d{7,15}$/.test(primaryCleanPhone)) {
                  setError(
                    t("A valid phone number (7-15 digits) is required for the primary traveller."),
                  );
                  return;
                }
                const invalidCoPhone = passengers.slice(1).some((p) => {
                  const clean = p.phone ? p.phone.replace(/[ ()-]/g, "") : "";
                  return clean && !/^\+?\d{7,15}$/.test(clean);
                });
                if (invalidCoPhone) {
                  setError(
                    t("Enter a valid phone number for co-passengers or leave blank to use the primary phone."),
                  );
                  return;
                }
                const restricted = passengers.some((passenger) => {
                  const seat = availability.seats.find(
                    (seat) => seat.name === passenger.seatName,
                  );
                  const gender = passenger.gender || "Other";
                  const age = Number.isFinite(passenger.age) ? passenger.age : 28;
                  return (
                    (seat?.restriction === "FEMALE" &&
                      gender !== "Female") ||
                    (seat?.restriction === "MALE" &&
                      gender !== "Male") ||
                    (seat?.restriction === "SENIOR" && age < 60)
                  );
                });
                if (restricted) {
                  setError(
                    t(
                      "Passenger details must match the selected seat eligibility.",
                    ),
                  );
                  return;
                }
                goToStep(4);
              }}
            >
              <div className={cn("form-grid")}>
                <label>
                  <span className="field-caption">
                    <Translate text={"Boarding point"} />
                    <RequiredMark required />
                  </span>
                  <select
                    required
                    value={boardingStopId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      const nextSequence = points.find(
                        (stop) => stop.id === nextId,
                      )?.sequence;
                      if (
                        nextSequence !== undefined &&
                        dropOffSequence !== undefined &&
                        nextSequence >= dropOffSequence
                      )
                        setDropOffStopId("");
                      setBoardingStopId(nextId);
                    }}
                  >
                    <option value="">
                      <Translate text={"Select boarding"} />
                    </option>
                    {points
                      .filter(
                        (s) =>
                          s.points.some(
                            (p) =>
                              p.pointType === "BOARDING" ||
                              p.pointType === "BOTH",
                          ) &&
                          (dropOffSequence === undefined ||
                            s.sequence < dropOffSequence),
                      )
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  <span className="field-caption">
                    <Translate text={"Drop-off point"} />
                    <RequiredMark required />
                  </span>
                  <select
                    required
                    value={dropOffStopId}
                    onChange={(e) => setDropOffStopId(e.target.value)}
                  >
                    <option value="">
                      <Translate text={"Select drop-off"} />
                    </option>
                    {points
                      .filter(
                        (s) =>
                          s.points.some(
                            (p) =>
                              p.pointType === "DROP_OFF" ||
                              p.pointType === "BOTH",
                          ) &&
                          (boardingSequence === undefined ||
                            s.sequence > boardingSequence),
                      )
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
              <h3>
                <Translate text={"Passenger details"} />
              </h3>
              <p className="muted" style={{ fontSize: "13px", margin: "4px 0 16px" }}>
                Only one phone number is required for the primary traveller. Other travellers' phone numbers and details are optional. You can also upload customer identity documents (Aadhaar, PAN, etc. — all optional).
              </p>
              {passengers.map((passenger, index) => (
                <div
                  className={cn("form-grid passenger-form")}
                  data-form-group={`Seat ${passenger.seatName}`}
                  key={passenger.seatName}
                  style={{
                    background: index === 0 ? "var(--surface-subtle, #f8fafc)" : "transparent",
                    padding: "16px",
                    borderRadius: "12px",
                    border: "1px solid var(--line, #e2e8f0)",
                    marginBottom: "16px",
                  }}
                >
                  <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                    <strong>
                      <Translate text={"Seat"} /> {passenger.seatName}{" "}
                      <span style={{ fontSize: "12px", color: index === 0 ? "var(--brand, #c62828)" : "var(--muted)", fontWeight: 600 }}>
                        {index === 0 ? "· Primary traveller (Contact)" : "· Co-traveller (Optional details)"}
                      </span>
                    </strong>
                  </div>
                  {(
                    [
                      "firstName",
                      "lastName",
                      "phone",
                      "age",
                      "gender",
                      "email",
                      "documentType",
                      "documentReference",
                    ] as const
                  ).map((field) => (
                    <label key={field}>
                      <span className="field-caption">
                        <LocalizedValue
                          value={
                            field === "documentReference"
                              ? "Document number (Optional)"
                              : field === "documentType"
                                ? "Document type (Optional)"
                                : field === "firstName"
                                  ? index === 0
                                    ? "First name (Optional)"
                                    : "First name (Optional)"
                                  : field === "lastName"
                                    ? "Last name (Optional)"
                                    : field === "phone"
                                      ? index === 0
                                        ? "Phone number"
                                        : "Phone (Optional)"
                                      : field === "age"
                                        ? "Age (Optional)"
                                        : field === "gender"
                                          ? "Gender (Optional)"
                                          : field[0].toUpperCase() + field.slice(1)
                          }
                        />
                        {index === 0 && field === "phone" && (
                          <span className="record-required"> *</span>
                        )}
                      </span>
                      {field === "gender" ? (
                        <select
                          value={passenger.gender}
                          onChange={(e) =>
                            setPassengers((current) =>
                              current.map((item, i) =>
                                i === index
                                  ? { ...item, gender: e.target.value }
                                  : item,
                              ),
                            )
                          }
                        >
                          <option value="">
                            <Translate text={"Select gender (Optional)"} />
                          </option>
                          <option value="Female">
                            <Translate text={"Female"} />
                          </option>
                          <option value="Male">
                            <Translate text={"Male"} />
                          </option>
                          <option value="Other">
                            <Translate text={"Other"} />
                          </option>
                        </select>
                      ) : field === "documentType" ? (
                        <select
                          value={passenger.documentType ?? ""}
                          onChange={(e) =>
                            setPassengers((current) =>
                              current.map((item, i) =>
                                i === index
                                  ? { ...item, documentType: e.target.value }
                                  : item,
                              ),
                            )
                          }
                        >
                          <option value="">
                            <Translate text={"No document"} />
                          </option>
                          <option value="Aadhaar Card">
                            <Translate text={"Aadhaar Card"} />
                          </option>
                          <option value="PAN Card">
                            <Translate text={"PAN Card"} />
                          </option>
                          <option value="Passport">
                            <Translate text={"Passport"} />
                          </option>
                          <option value="Voter ID">
                            <Translate text={"Voter ID"} />
                          </option>
                          <option value="Driving Licence">
                            <Translate text={"Driving Licence"} />
                          </option>
                          <option value="Other">
                            <Translate text={"Other"} />
                          </option>
                        </select>
                      ) : (
                        <input
                          type={
                            field === "age"
                              ? "number"
                              : field === "email"
                                ? "email"
                                : field === "phone"
                                  ? "tel"
                                  : "text"
                          }
                          placeholder={
                            field === "phone" && index > 0
                              ? `Uses primary (${passengers[0]?.phone || "phone"})`
                              : field === "documentReference"
                                ? "e.g. 12-digit Aadhaar / 10-char PAN"
                                : undefined
                          }
                          step={field === "age" ? 1 : undefined}
                          min={field === "age" ? 0 : undefined}
                          max={field === "age" ? 120 : undefined}
                          pattern={
                            field === "phone"
                              ? index === 0
                                ? "\\+?[0-9]{7,15}"
                                : undefined
                              : undefined
                          }
                          required={index === 0 && field === "phone"}
                          autoComplete={
                            field === "firstName" ||
                            field === "lastName" ||
                            field === "email" ||
                            field === "phone"
                              ? field
                              : undefined
                          }
                          value={
                            field === "age" && Number.isNaN(passenger.age)
                              ? ""
                              : (passenger[field] ?? "")
                          }
                          onChange={(e) =>
                            setPassengers((current) =>
                              current.map((item, i) =>
                                i === index
                                  ? {
                                      ...item,
                                      [field]:
                                        field === "age"
                                          ? e.target.value === ""
                                            ? NaN
                                            : Number(e.target.value)
                                          : field === "phone"
                                            ? e.target.value.replace(
                                                /[ ()-]/g,
                                                "",
                                              )
                                            : e.target.value,
                                    }
                                  : item,
                              ),
                            )
                          }
                        />
                      )}
                    </label>
                  ))}
                  <label style={{ gridColumn: "1 / -1" }}>
                    <span className="field-caption">
                      <Translate text={"Upload ID / document (Aadhaar, PAN, etc. — Optional)"} />
                    </span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setPassengers((current) =>
                            current.map((item, i) =>
                              i === index
                                ? {
                                    ...item,
                                    documentReference: item.documentReference || file.name,
                                    documentType: item.documentType || "Aadhaar Card",
                                  }
                                : item,
                            ),
                          );
                        }
                      }}
                    />
                  </label>
                </div>
              ))}
              <Button type="submit">
                {t("Continue to payment")} <ArrowRight size={16} />
              </Button>
            </ValidatedForm>
          </Card>
        )}
        {step === 4 && hold && availability && (
          <Card className="management-form">
            <div className="form-step-intro">
              <h2 data-step-heading>{t("Review & payment")}</h2>
              <p>
                Check the passengers, fare, and payment details before
                confirming the booking.
              </p>
            </div>
            <ValidatedForm
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <section className="booking-pricing-controls" aria-labelledby="booking-pricing-title">
                <div className="booking-payment-breakdown-header">
                  <span className="booking-payment-breakdown-icon"><ReceiptText size={19} aria-hidden="true" /></span>
                  <div className="booking-payment-breakdown-copy">
                    <h3 id="booking-pricing-title">Payment breakdown</h3>
                    <p>Review the fare and choose any billing adjustments.</p>
                  </div>
                  <span className="booking-traveller-count">{selectedSeats.length} {selectedSeats.length === 1 ? "traveller" : "travellers"}</span>
                </div>

                <div className="booking-pricing-content">
                  <div className="booking-billing-section-heading"><strong>Billing options</strong><small>Optional</small></div>
                  <div className="booking-billing-options">
                    <label className={cn("booking-billing-option", applyGst && "selected", !gstConfigured && "unavailable")}>
                      <input type="checkbox" checked={applyGst} disabled={!gstConfigured} onChange={(event) => setApplyGst(event.target.checked)} />
                      <span className="booking-billing-option-icon"><ReceiptText size={18} aria-hidden="true" /></span>
                      <span className="booking-billing-option-copy"><strong>Apply GST</strong><small>{gstConfigured ? `${formatDecimal(availability.pricing.taxRate)}% GST on this booking` : "GST rate is 0%. Configure a rate in Finance policy."}</small></span>
                    </label>
                    <label className={cn("booking-billing-option", discountMode !== "NONE" && "selected", manualDiscountCap <= 0 && "unavailable")}>
                      <input
                        type="checkbox"
                        checked={discountMode !== "NONE"}
                        disabled={manualDiscountCap <= 0}
                        onChange={(event) => {
                          setDiscountMode(event.target.checked ? "FIXED" : "NONE");
                          setDiscountValue(0);
                        }}
                      />
                      <span className="booking-billing-option-icon"><Percent size={18} aria-hidden="true" /></span>
                      <span className="booking-billing-option-copy"><strong>Apply discount</strong><small>{manualDiscountCap > 0 ? `Enter an amount up to ₹${formatDecimal(manualDiscountCap)}` : "Agency discount limit is ₹0. Ask an agency administrator to set a limit."}</small></span>
                    </label>
                    {discountMode !== "NONE" && manualDiscountCap > 0 && (
                      <div className="booking-discount-panel">
                        <label htmlFor="booking-discount-value">Discount amount</label>
                        <div className="booking-discount-input"><span aria-hidden="true">₹</span><input id="booking-discount-value" type="number" min="0" max={manualDiscountCap} step="0.01" value={discountValue || ""} placeholder="0.00" onChange={(event) => setDiscountValue(Number(event.target.value))} /></div>
                        <small>{discount > 0 ? `You save ₹${formatDecimal(discount)}` : `Maximum discount ₹${formatDecimal(manualDiscountCap)}`}</small>
                      </div>
                    )}
                  </div>
                  {(!gstConfigured || manualDiscountCap <= 0) && (
                    <p className="booking-pricing-hint">
                      {!gstConfigured && <>GST is not configured. <Link href="/dashboard/finance?tab=policy">Open Finance policy</Link>. </>}
                      {manualDiscountCap <= 0 && "Discounts are unavailable because the agency discount limit is zero; an agency administrator must set the limit."}
                    </p>
                  )}
                  {discountMode !== "NONE" && (requestedDiscount < 0 || requestedDiscount > baseFare || normalizedDiscountValue > (cap?.value ?? 0) + 0.000001) && (
                    <p className="booking-field-error" role="alert">{requestedDiscount < 0 ? "Final price cannot exceed the original total." : requestedDiscount > baseFare ? "Discount cannot exceed the fare." : "This price exceeds the agency discount limit. Adjust the discount amount."}</p>
                  )}

                  <div className="booking-billing-section-heading booking-fare-heading"><strong>Fare details</strong><small>Amounts in INR</small></div>
                  <div className="booking-invoice-rows">
                    <div><span>Base fare ({selectedSeats.length} {selectedSeats.length === 1 ? "traveller" : "travellers"})</span><strong>₹{formatDecimal(baseFare)}</strong></div>
                    {configuredDiscount > 0 && <div><span>Configured couple / child discounts</span><strong>−₹{formatDecimal(configuredDiscount)}</strong></div>}
                    {discount > 0 && <div><span>Additional discount</span><strong>−₹{formatDecimal(discount)}</strong></div>}
                    {applyGst && <div><span>GST ({formatDecimal(gstRate)}%)</span><strong>₹{formatDecimal(tax)}</strong></div>}
                  </div>
                  <div className="booking-pricing-total"><span><strong>Total payable</strong><small>For {selectedSeats.length} {selectedSeats.length === 1 ? "traveller" : "travellers"} · GST {applyGst ? "applied" : "not applied"}{discount > 0 ? " · Discount applied" : ""}</small></span><strong>₹{formatDecimal(totalFare)}</strong></div>
                  <p className="booking-invoice-note">{availability.trip.route.source} → {availability.trip.route.destination} · {journeyDate} · {availability.trip.bus.busNumber} · Seats {selectedSeats.join(", ")}</p>
                </div>
              </section>
              <div className="booking-payment-entry">
                <div className="booking-section-heading"><div><h3>Payment</h3><p>Record money received now, or collect it later</p></div></div>
                <label>
                  Payment status
                  <select
                    value={paymentMode}
                    disabled={!canPay}
                    onChange={(event) =>
                      setPaymentMode(event.target.value as typeof paymentMode)
                    }
                  >
                    <option value="LATER">{t("Payment pending")}</option>
                    {canPay && (
                      <>
                        <option value="FULL">
                          {t("Full payment received")}
                        </option>
                        <option value="PARTIAL">
                          {t("Partial payment received")}
                        </option>
                      </>
                    )}
                  </select>
                </label>
                {!canPay && <p className="record-help">A staff member with payment access can record money received later.</p>}
                {paymentMode !== "LATER" && (
                  <div className="form-grid">
                    {paymentMode === "PARTIAL" && (
                      <label>
                        {t("Amount received")} *
                        <input
                          type="number"
                          required
                          min="0.01"
                          max={totalFare}
                          step="0.01"
                          value={paymentAmount}
                          aria-invalid={Number(paymentAmount) > totalFare}
                          onChange={(event) =>
                            setPaymentAmount(event.target.value)
                          }
                        />
                        {Number(paymentAmount) > totalFare && (
                          <small role="alert" className="booking-field-error">
                            Advance payment cannot exceed the ticket total of ₹{formatDecimal(totalFare)}.
                          </small>
                        )}
                      </label>
                    )}
                    <label>
                      {t("Method")} *
                      <select
                        value={paymentMethod}
                        onChange={(event) =>
                          setPaymentMethod(
                            event.target.value as typeof paymentMethod,
                          )
                        }
                      >
                        {["CASH", "BANK_TRANSFER", "CARD", "UPI", "OTHER"].map(
                          (method) => (
                            <option key={method} value={method}>
                              {t(method.replaceAll("_", " "))}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                    <label>
                      {t("Reference")}
                      <input
                        value={paymentReference}
                        maxLength={200}
                        onChange={(event) =>
                          setPaymentReference(event.target.value)
                        }
                      />
                    </label>
                  </div>
                )}
                <div className="booking-invoice-rows booking-payment-totals">
                  <div><span>Amount received</span><strong>₹{formatDecimal(paymentMode === "FULL" ? totalFare : paymentMode === "PARTIAL" ? Math.min(totalFare, Math.max(0, Number(paymentAmount) || 0)) : 0)}</strong></div>
                  <div className="booking-invoice-total"><span>Balance to collect</span><strong>₹{formatDecimal(paymentMode === "FULL" ? 0 : paymentMode === "PARTIAL" ? Math.max(0, totalFare - (Number(paymentAmount) || 0)) : totalFare)}</strong></div>
                </div>
                <p className="record-help">This records a payment made to your team. It does not charge the customer online.</p>
              </div>
              <section className="booking-passenger-review" aria-labelledby="booking-passengers-title">
                <div className="booking-section-heading"><div><h3 id="booking-passengers-title">Passengers</h3><p>{selectedSeats.length} {selectedSeats.length === 1 ? "traveller" : "travellers"} · seats {selectedSeats.join(", ")}</p></div></div>
                {passengers.map((passenger) => (
                  <div className="booking-passenger-row" key={passenger.seatName}>
                    <strong className="booking-seat-label">{passenger.seatName}</strong>
                    <div><strong>{[passenger.firstName, passenger.lastName].filter(Boolean).join(" ") || "Name pending"}</strong><span>{[Number.isFinite(passenger.age) ? `${passenger.age} years` : "", passenger.gender ? t(passenger.gender) : "", passenger.phone || passengers[0]?.phone || ""].filter(Boolean).join(" · ") || "Details pending"}</span></div>
                  </div>
                ))}
              </section>
              <Button
                type="submit"
                loading={saving}
                loadingLabel="Confirming booking…"
              >
                <LocalizedValue
                  value={
                    saving ? (
                      "Confirming..."
                    ) : (
                      <>
                        <Ticket size={15} />{" "}
                        <Translate text={"Confirm booking and issue ticket"} />
                      </>
                    )
                  }
                />
              </Button>
            </ValidatedForm>
          </Card>
        )}
            </div>
          </div>
        </dialog>
      </div>
      {!hideHistory && <BookingHistory />}
    </>
  );
}

export function AgentBookingsDashboard({
  summary,
  summaryError,
  trips,
  tripsError,
}: {
  summary: {
    todayBookings: number;
    todaySales: number;
    upcomingTrips: number;
  } | null;
  summaryError?: string;
  trips: Trip[];
  tripsError?: string;
}) {
  const formatDecimal = useFormatDecimal();
  const formattingLocale = useFormattingLocale();
  return (
    <>
      <PageHeader
        eyebrow="BOOKING DESK"
        title="Employee dashboard"
        description="Find a scheduled trip and create a confirmed passenger booking."
      />
      {summaryError && (
        <div className={cn("state-message state-error")} role="alert">
          {summaryError}
        </div>
      )}
      <div className={cn("metric-grid metric-grid-three")}>
        <Card className={cn("metric-card")}>
          <p>
            <Translate text={"Bookings today"} />
          </p>
          <strong>
            {summary?.todayBookings.toLocaleString(formattingLocale) ?? "—"}
          </strong>
          <span>
            <Translate text={"Confirmed passenger bookings"} />
          </span>
        </Card>
        <Card className={cn("metric-card")}>
          <p>
            <Translate text={"Sales today"} />
          </p>
          <strong>
            {summary ? `₹${formatDecimal(summary.todaySales)}` : "—"}
          </strong>
          <span>
            <Translate text={"Confirmed booking value"} />
          </span>
        </Card>
        <Card className={cn("metric-card")}>
          <p>
            <Translate text={"Upcoming normal trips & tour packages"} />
          </p>
          <strong>
            {summary?.upcomingTrips.toLocaleString(formattingLocale) ?? "—"}
          </strong>
          <span>
            <Translate text={"Scheduled departures ahead"} />
          </span>
        </Card>
      </div>
      <UpcomingTrips initialTrips={trips} initialError={tripsError} />
      <div className={cn("dashboard-grid")}>
        <Card className={cn("setup-card")}>
          <SectionHeader
            eyebrow={<Translate text={"Booking desk"} />}
            title={<Translate text={"Ready to book a trip?"} />}
            description={
              <Translate
                text={
                  "Search live scheduled trips, lock seats while you enter passenger details, and print the ticket with its PNR."
                }
              />
            }
            action={
              <Link
                className={cn("button button-primary")}
                href="/dashboard/bookings/new"
              >
                <Translate text={"Start booking"} /> <ArrowRight size={16} />
              </Link>
            }
          />
        </Card>
      </div>
      <BookingHistory compact />
    </>
  );
}
