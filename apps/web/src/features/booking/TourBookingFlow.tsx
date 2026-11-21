"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Clock,
  MapPin,
  Users,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  Banknote,
  Building2,
  ArrowRight,
  ArrowLeft,
  Upload,
  Plus,
  Minus,
  Snowflake,
  Sun,
  BedDouble,
  Armchair,
  ArrowUp,
  ArrowDown,
  ShieldCheck,
  Ticket,
  Compass,
  Sparkles,
  Check,
  X,
  ReceiptText,
  Percent,
} from "lucide-react";
import { StepProgress } from "../../ui/StepProgress";
import { FormError } from "../../ui/FormError";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { useStepFocus } from "../../ui/useStepFocus";
import { RequiredMark } from "../../ui/RequiredMark";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { PageHeader } from "../../ui/PageHeader";
import { useAuth } from "../auth/components/AuthProvider";
import {
  confirmTourBooking,
  createTourHold,
  getTourAvailability,
  releaseTourHold,
  type BookingPassengerInput,
  type BookingRecord,
  type BookingTrip,
} from "../auth/services/api-client";
import { TicketView } from "./TicketView";
import { TicketExportMenu } from "./TicketExportMenu";
import { cn } from "../../lib/utils";
import "../../styles/trip-wizard.css";
import "../../styles/tour-booking.css";
import "../../styles/tour-category-selection.css";
import "../../styles/tour-payment-breakdown.css";

type Availability = Awaited<ReturnType<typeof getTourAvailability>>;

const formatDateTime = (value: string | null | undefined) =>
  value
    ? new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }).format(new Date(value))
    : "Not set";
const formatTourDate = (value:string) => new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(`${value.slice(0,10)}T00:00:00Z`));

function tourDay(start: string, visit: string) {
  if (!visit) return 1;
  const day = (value: string) => {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(value));
    const number = (type: string) =>
      Number(parts.find((part) => part.type === type)?.value ?? 0);
    return Date.UTC(number("year"), number("month") - 1, number("day"));
  };
  return Math.max(1, Math.round((day(visit) - day(start)) / 86400000) + 1);
}

function getTourDuration(
  start: string,
  end: string | null,
  itinerary?: { arrivalTime?: string | null; departureTime?: string | null }[],
) {
  if (!start) return "Tour Package";
  const d1 = new Date(start);
  let d2 = end ? new Date(end) : null;
  if (!d2 && itinerary?.length) {
    const lastStop = itinerary[itinerary.length - 1];
    { const date = lastStop.departureTime || lastStop.arrivalTime; if (date) d2 = new Date(date); }
  }
  if (!d2) return "1 Day Tour";
  const diffDays = Math.max(
    1,
    Math.ceil((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24)),
  );
  return `${diffDays} Day${diffDays > 1 ? "s" : ""} / ${Math.max(0, diffDays - 1)} Night${diffDays - 1 !== 1 ? "s" : ""}`;
}

const emptyPassenger = (): BookingPassengerInput => ({
  firstName: "",
  lastName: "",
  age: NaN,
  gender: "",
  phone: "",
  email: "",
  documentType: "",
  documentReference: "",
});

function TravellerReviewTable({
  passengers,
  categoryLabels,
  primaryOnly = false,
}: {
  passengers: BookingPassengerInput[];
  categoryLabels?: string[];
  primaryOnly?: boolean;
}) {
  return (
    <div className="data-table-scroll" role="region" aria-label="Travellers" tabIndex={0}>
      <table className="tour-review-attendees-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Name</th>
            <th>Category</th>
            <th>Contact</th>
            <th>Age / Gender</th>
            <th>Document</th>
          </tr>
        </thead>
        <tbody>
          {(primaryOnly ? passengers.slice(0, 1) : passengers).map((p, i) => (
            <tr key={i}>
              <td><strong>{i + 1}</strong></td>
              <td>
                <strong>{p.firstName || `Traveller ${i + 1}`} {p.lastName || ""}</strong>
                {i === 0 && <span className="tour-review-lead-badge">Lead</span>}
              </td>
              <td>{categoryLabels?.[i] ?? "Standard fare"}</td>
              <td>
                {p.phone || passengers[0]?.phone || "—"}
                {p.email && <span className="tour-review-email">{p.email}</span>}
              </td>
              <td>{Number.isInteger(p.age) ? `${p.age} yrs` : "—"} · {p.gender || "Other"}</td>
              <td>
                {p.documentType ? (
                  <span className="tour-review-document">
                    {p.documentType} {p.documentReference ? `(${p.documentReference})` : ""}
                  </span>
                ) : (
                  <span className="tour-review-empty">Not provided</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TourBookingFlow({
  selected,
  onBack,
}: {
  selected: BookingTrip;
  onBack: () => void;
}) {
  const { user } = useAuth();
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  const [applyGst, setApplyGst] = useState(false);
  const [applyDiscount, setApplyDiscount] = useState(false);
  const [discountValue, setDiscountValue] = useState("");
  const [passengers, setPassengers] = useState<BookingPassengerInput[]>([
    emptyPassenger(),
  ]);
  const [deferPrimaryDetails, setDeferPrimaryDetails] = useState(false);
  const [showPrimaryPrompt, setShowPrimaryPrompt] = useState(false);
  const [primaryPromptError, setPrimaryPromptError] = useState("");
  const primaryPromptDialog = useRef<HTMLDialogElement>(null);
  const primaryPromptTitle = useId();
  const [showAllTravellers, setShowAllTravellers] = useState(false);
  const travellerDialog = useRef<HTMLDialogElement>(null);
  const travellerDialogTitle = useId();
  const [visibleCoTravellerCount, setVisibleCoTravellerCount] = useState(0);
  const [docFiles, setDocFiles] = useState<Record<number, string>>({});
  const [hold, setHold] = useState<{
    holdToken: string;
    expiresAt: string;
  } | null>(null);
  const [step, setStep] = useState(0);
  const panelRef = useStepFocus(step);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [paymentMode, setPaymentMode] = useState<"LATER" | "FULL" | "PARTIAL">(
    "LATER",
  );
  const [paymentMethod, setPaymentMethod] = useState<
    "CASH" | "BANK_TRANSFER" | "CARD" | "UPI" | "OTHER"
  >("CASH");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const goToStep = useCallback((next: 0 | 1 | 2) => {
    setStep(next);
    const url = new URL(window.location.href);
    url.searchParams.set("step", String(next + 1));
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("type", "tour-packages");
    url.searchParams.set("tourId", selected.id);
    url.searchParams.set("step", "1");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, [selected.id]);

  useEffect(() => {
    if (!showAllTravellers) return;
    const dialog = travellerDialog.current;
    const previousFocus = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [showAllTravellers]);

  useEffect(() => {
    if (!showPrimaryPrompt) return;
    const dialog = primaryPromptDialog.current;
    const previousFocus = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [showPrimaryPrompt]);

  useEffect(() => {
    let active = true;
    void getTourAvailability(selected.id)
      .then((data) => {
        if (active) {
          setAvailability(data);
          const prices = data.trip.prices?.filter(price => price.kind === "PRICE" && price.busType && price.seatType) ?? [];
          const first = prices.find(price => price.isDefault) ?? prices[0];
          setCategoryCounts((current) => Object.keys(current).length ? current : { [first?.id ?? "standard"]: 1 });
        }
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error ? cause.message : "Unable to load tour",
          );
      });
    return () => {
      active = false;
    };
  }, [selected.id]);

  useEffect(() => {
    if (!hold) return;
    const tick = () => {
      const remaining = Math.max(
        0,
        Math.ceil((Date.parse(hold.expiresAt) - Date.now()) / 1000),
      );
      setSecondsLeft(remaining);
      if (!remaining) {
        setHold(null);
        goToStep(0);
        setError("Your place hold expired. Reserve places again to continue.");
        void getTourAvailability(selected.id)
          .then(setAvailability)
          .catch(() =>
            setError("Unable to refresh tour package availability. Please try again."),
          );
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [hold, selected.id, goToStep]);

  function submitStep(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 0) void reserve();
    else if (step === 1) continueToPayment();
    else if (deferPrimaryDetails) {
      setPrimaryPromptError("");
      setShowPrimaryPrompt(true);
    } else void confirm();
  }

  function submitDeferredPrimary(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const phone = passengers[0]?.phone?.replace(/[ ()-]/g, "") ?? "";
    if (!/^\+?\d{7,15}$/.test(phone)) {
      setPrimaryPromptError("Enter a valid phone number (7-15 digits) for the primary contact.");
      return;
    }
    setPrimaryPromptError("");
    setDeferPrimaryDetails(false);
    setShowPrimaryPrompt(false);
    void confirm();
  }

  function continueToPayment() {
    if (!hold || new Date(hold.expiresAt) <= new Date()) {
      setError("Your place hold expired. Reserve places again to continue.");
      goToStep(0);
      return;
    }
    const primaryPhone = passengers[0]?.phone?.replace(/[ ()-]/g, "") ?? "";
    if (!deferPrimaryDetails && (!primaryPhone || !/^\+?\d{7,15}$/.test(primaryPhone))) {
      setError(
        "A valid phone number (7-15 digits) is required for Traveller 1 (Primary contact).",
      );
      return;
    }
    const invalidCoPhone = passengers.slice(1).some((p) => {
      const clean = p.phone ? p.phone.replace(/[ ()-]/g, "") : "";
      return clean && !/^\+?\d{7,15}$/.test(clean);
    });
    if (invalidCoPhone) {
      setError(
        "Enter a valid phone number for co-travellers or leave blank to use the primary phone.",
      );
      return;
    }
    setError("");
    goToStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const updatePassenger = (
    index: number,
    key: keyof BookingPassengerInput,
    value: string | number,
  ) =>
    setPassengers((rows) =>
      rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)),
    );

  // Financial & Tax Calculations
  const categories = availability?.trip.prices?.filter(price => price.kind === "PRICE" && price.busType && price.seatType) ?? [];
  const pricingRows = (categories.length ? categories : [{ id: "standard", label: "Standard fare", amount: Number(availability?.trip.fare ?? selected.fare ?? 0), busType: null, seatType: null, berthType: null }]).map((category) => ({ ...category, id: category.id ?? "standard" }));
  const quantity = pricingRows.reduce((sum, category) => sum + (categoryCounts[category.id] ?? 0), 0);
  const assignedCategories = pricingRows.flatMap((category) => Array.from({ length: categoryCounts[category.id] ?? 0 }, () => category));
  const passengerFares = assignedCategories.map((category) => Number(category.amount));
  const base = passengerFares.reduce((sum, fare) => sum + fare, 0);
  const configuredDiscount = Math.round((availability?.trip.prices?.filter(price => price.kind === "DISCOUNT").reduce((sum, price) => {
    const eligibleFares = price.audience === "COUPLE"
      ? quantity === 2 ? [Math.min(...passengerFares)] : []
      : price.audience === "CHILD" ? passengerFares.filter((_, index) => passengers[index]?.age <= 12)
      : price.audience === "CUSTOM" ? passengerFares : [];
    return sum + eligibleFares.reduce((discount, fare) => discount + (price.amountType === "PERCENTAGE" ? fare * Number(price.amount) / 100 : Number(price.amount)), 0);
  }, 0) ?? 0) * 100) / 100;
  const discountType = availability?.discountCap.type ?? "FIXED";
  const remainingFareForManualDiscount = Math.max(0, base - configuredDiscount);
  const agencyDiscountCap = availability?.discountCap.enabled
    ? Number(availability.discountCap.value)
    : 0;
  const discountCap = !availability?.discountCap.enabled
    ? 0
    : Math.min(
        remainingFareForManualDiscount,
        discountType === "PERCENTAGE"
          ? remainingFareForManualDiscount * agencyDiscountCap / 100
          : agencyDiscountCap,
      );
  const discountNumber = Number(discountValue);
  const discountInputCap = discountType === "PERCENTAGE" ? agencyDiscountCap : discountCap;
  const discountValid = !applyDiscount || discountValue.trim() === "" || (
    Number.isFinite(discountNumber) &&
    discountNumber > 0 && discountNumber <= discountInputCap &&
    (discountType !== "PERCENTAGE" || discountNumber <= 100)
  );
  const discount = applyDiscount && discountValue.trim() !== "" && discountValid
    ? Math.round((discountType === "PERCENTAGE" ? remainingFareForManualDiscount * discountNumber / 100 : discountNumber) * 100) / 100
    : 0;
  const totalDiscount = configuredDiscount + discount;
  const configuredTaxRate = Number(availability?.pricing.taxRate ?? 0);
  const taxRate = applyGst ? configuredTaxRate : 0;
  const taxableFare = availability?.pricing.gstAfterDiscount === false ? base : base - totalDiscount;
  const tax = Math.round(taxableFare * taxRate) / 100;
  const cgst = Math.round((tax / 2) * 100) / 100;
  const sgst = Math.round((tax - cgst) * 100) / 100;
  const total = Math.round((base - totalDiscount + tax) * 100) / 100;

  const partialNumber = Number(paymentAmount) || 0;
  const partialPaymentExceedsTotal =
    paymentMode === "PARTIAL" && partialNumber > total;
  const remainingBalance = Math.max(0, total - partialNumber);

  const availablePlaces = availability
    ? availability.availablePlaces
    : selected.availableSeats;
  const totalCapacity =
    availability?.trip.capacity ?? selected.capacity ?? null;

  function changeCategoryCount(id: string, delta: number) {
    setCategoryCounts((current) => {
      const next = Math.max(0, (current[id] ?? 0) + delta);
      const currentTotal = Object.values(current).reduce((sum, count) => sum + count, 0);
      if (delta > 0 && availablePlaces != null && currentTotal >= availablePlaces) return current;
      return { ...current, [id]: next };
    });
  }

  const canPay =
    user?.role === "SUPER_ADMIN" ||
    user?.permissions.includes("finance:payment");

  async function reserve() {
    if (busy) return;
    if (
      !availability ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      (availablePlaces != null && quantity > availablePlaces)
    ) {
      setError("Choose a valid traveller count.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await createTourHold(selected.id, quantity);
      setHold(result);
      setIdempotencyKey(crypto.randomUUID());
      setPassengers(Array.from({ length: quantity }, emptyPassenger));
      setDeferPrimaryDetails(false);
      setShowPrimaryPrompt(false);
      setVisibleCoTravellerCount(0);
      goToStep(1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to reserve places",
      );
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (hold) await releaseTourHold(hold.holdToken).catch(() => undefined);
    const url = new URL(window.location.href);
    url.searchParams.delete("step");
    url.searchParams.delete("tourId");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    onBack();
  }

  async function confirm() {
    if (!hold || !idempotencyKey || busy) return;
    const primaryPhone = passengers[0]?.phone?.replace(/[ ()-]/g, "") ?? "";
    if (!/^\+?\d{7,15}$/.test(primaryPhone)) {
      setError("A valid phone number (7-15 digits) is required for Traveller 1 (Primary contact).");
      return;
    }
    if (!discountValid) {
      setError(discountType === "PERCENTAGE"
        ? `Enter a discount above zero and no more than ${agencyDiscountCap}%.`
        : `Enter a discount greater than zero and no more than ₹${discountCap.toFixed(2)}.`);
      return;
    }
    if (
      paymentMode === "PARTIAL" &&
      (!Number.isFinite(Number(paymentAmount)) ||
        Number(paymentAmount) <= 0 ||
        Number(paymentAmount) > total)
    ) {
      setError(
        "Enter a payment amount greater than zero and no more than the booking total.",
      );
      return;
    }
    if (new Date(hold.expiresAt) <= new Date()) {
      setError("Your place hold expired. Start again.");
      goToStep(0);
      setHold(null);
      void getTourAvailability(selected.id)
        .then(setAvailability)
        .catch(() =>
          setError("Unable to refresh tour package availability. Please try again."),
        );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await confirmTourBooking({
        tripId: selected.id,
        holdToken: hold.holdToken,
        idempotencyKey,
        applyGst,
        ...(applyDiscount && discountValue.trim() !== "" ? { discountType, discountValue: discountNumber } : {}),
        passengers: passengers.map((p, index) => {
          const lead = passengers[0];
          return {
            firstName:
              p.firstName?.trim() ||
              (index === 0 ? "Primary Traveller" : `Traveller ${index + 1}`),
            lastName:
              p.lastName?.trim() ||
              (index === 0
                ? "Guest"
                : lead?.lastName?.trim() || "Guest"),
            age:
              Number.isInteger(p.age) && p.age >= 0 && p.age <= 120 ? p.age : 28,
            gender: p.gender || "Other",
            phone:
              (p.phone?.trim() ? p.phone : lead?.phone)?.replace(
                /[ ()-]/g,
                "",
              ) || "",
            email: p.email?.trim() || undefined,
            documentType: p.documentType || undefined,
            documentReference: p.documentReference?.trim() || undefined,
            categoryPriceId: categories.length ? assignedCategories[index]?.id : undefined,
          };
        }),
        initialPayment:
          paymentMode === "LATER"
            ? undefined
            : {
                mode: paymentMode,
                amount:
                  paymentMode === "PARTIAL" ? Number(paymentAmount) : undefined,
                method: paymentMethod,
                reference: paymentReference.trim() || undefined,
              },
      });
      setBooking(result);
      setHold(null);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to confirm tour package booking",
      );
    } finally {
      setBusy(false);
    }
  }

  const renderTravellerFields = (p: BookingPassengerInput, index: number, isPrimary: boolean) => (
                  <div className="record-form-grid">
                    <label>
                      <span className="field-caption">
                        First name <span className="record-optional">(Optional)</span>
                      </span>
                      <input
                        minLength={1}
                        autoComplete="given-name"
                        placeholder="e.g. Ramesh"
                        value={p.firstName}
                        onChange={(e) =>
                          updatePassenger(index, "firstName", e.target.value)
                        }
                      />
                    </label>

                    <label>
                      <span className="field-caption">
                        Last name <span className="record-optional">(Optional)</span>
                      </span>
                      <input
                        minLength={1}
                        autoComplete="family-name"
                        placeholder="e.g. Kumar"
                        value={p.lastName}
                        onChange={(e) =>
                          updatePassenger(index, "lastName", e.target.value)
                        }
                      />
                    </label>

                    <label>
                      <span className="field-caption">
                        Phone number
                        {isPrimary ? (
                          <RequiredMark required />
                        ) : (
                          <span className="record-optional"> (Optional)</span>
                        )}
                      </span>
                      <input
                        type="tel"
                        pattern={isPrimary ? "\\+?[0-9]{7,15}" : undefined}
                        required={isPrimary}
                        placeholder={
                          isPrimary
                            ? "+91 98765 43210"
                            : `Uses primary (${passengers[0]?.phone || "phone"})`
                        }
                        value={p.phone}
                        onChange={(e) =>
                          updatePassenger(
                            index,
                            "phone",
                            e.target.value.replace(/[ ()-]/g, ""),
                          )
                        }
                      />
                    </label>

                    <label>
                      <span className="field-caption">
                        Email <span className="record-optional">(Optional)</span>
                      </span>
                      <input
                        type="email"
                        placeholder="contact@example.com"
                        value={p.email ?? ""}
                        onChange={(e) =>
                          updatePassenger(index, "email", e.target.value)
                        }
                      />
                    </label>

                    <label>
                      <span className="field-caption">
                        Age <span className="record-optional">(Optional)</span>
                      </span>
                      <input
                        type="number"
                        min="0"
                        max="120"
                        placeholder="e.g. 28"
                        value={Number.isNaN(p.age) ? "" : p.age}
                        onChange={(e) =>
                          updatePassenger(
                            index,
                            "age",
                            e.target.value === "" ? NaN : Number(e.target.value),
                          )
                        }
                      />
                    </label>

                    <label>
                      <span className="field-caption">
                        Gender <span className="record-optional">(Optional)</span>
                      </span>
                      <select
                        value={p.gender}
                        onChange={(e) =>
                          updatePassenger(index, "gender", e.target.value)
                        }
                      >
                        <option value="">Select gender (Optional)</option>
                        <option>Female</option>
                        <option>Male</option>
                        <option>Other</option>
                      </select>
                    </label>

                    <label>
                      <span className="field-caption">
                        Document type <span className="record-optional">(Optional)</span>
                      </span>
                      <select
                        value={p.documentType ?? ""}
                        onChange={(e) =>
                          updatePassenger(index, "documentType", e.target.value)
                        }
                      >
                        <option value="">No document</option>
                        <option value="Aadhaar Card">Aadhaar Card</option>
                        <option value="PAN Card">PAN Card</option>
                        <option value="Passport">Passport</option>
                        <option value="Voter ID">Voter ID</option>
                        <option value="Driving Licence">Driving Licence</option>
                        <option value="Other">Other</option>
                      </select>
                    </label>

                    <label>
                      <span className="field-caption">
                        Document number <span className="record-optional">(Optional)</span>
                      </span>
                      <input
                        type="text"
                        placeholder="e.g. 12-digit Aadhaar / 10-char PAN"
                        value={p.documentReference ?? ""}
                        onChange={(e) =>
                          updatePassenger(
                            index,
                            "documentReference",
                            e.target.value,
                          )
                        }
                      />
                    </label>

                    {/* Document Upload Area */}
                    <div style={{ gridColumn: "1 / -1" }}>
                      <span className="field-caption">
                        Upload ID / Photo (Aadhaar, PAN, Passport — Optional)
                      </span>
                      <label className="tour-doc-upload-box">
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                          <Upload size={18} style={{ color: "var(--brand)" }} />
                          <div>
                            <span style={{ fontSize: "13px", fontWeight: 600 }}>
                              Choose document file (JPG, PNG or PDF)
                            </span>
                            <span style={{ display: "block", fontSize: "11px", color: "var(--muted)" }}>
                              Stored securely with the booking record
                            </span>
                          </div>
                        </div>
                        {docFiles[index] ? (
                          <span className="tour-doc-selected-pill">
                            <Check size={14} /> {docFiles[index]}
                          </span>
                        ) : (
                          <span className="tour-chip-btn">Browse file</span>
                        )}
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          style={{ display: "none" }}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              setDocFiles((prev) => ({
                                ...prev,
                                [index]: file.name,
                              }));
                              updatePassenger(
                                index,
                                "documentReference",
                                p.documentReference || file.name,
                              );
                              if (!p.documentType) {
                                updatePassenger(
                                  index,
                                  "documentType",
                                  "Aadhaar Card",
                                );
                              }
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>
  );

  if (booking)
    return (
      <>
        <PageHeader
          eyebrow="BOOKING DESK"
          title="Tour package booking confirmed"
          description="Review the travellers and itinerary."
          action={<TicketExportMenu booking={booking} autoOpenOnConfirm />}
        />
        <TicketView booking={booking} confirmed />
        <Link className="button button-secondary" href="/dashboard/bookings">
          Back to bookings
        </Link>
      </>
    );

  const durationStr = selected.durationDays ? `${selected.durationDays} Day${selected.durationDays===1?"":"s"}` : getTourDuration(
    selected.departureTime ?? selected.travelDate,
    selected.returnDate ?? selected.arrivalTime,
    selected.itinerary,
  );

  return (
    <div ref={panelRef} className="tour-booking-flow step-form-panel">
      <PageHeader
        eyebrow="BOOKING DESK"
        title="Book Tour Package"
        description={`${selected.route.name} · ${selected.route.source} → ${selected.route.destination}`}
      />
      <StepProgress
        steps={["Tour package & places", "Traveller details", "Review & payment"]}
        current={step}
        label="Tour package booking steps"
        busy={busy}
      />
      <FormError message={error} />

      {hold && (
        <div className="booking-hold-bar" style={{ borderRadius: "14px", padding: "12px 20px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <Clock size={18} className="text-brand" />
            <strong>Places held for your booking</strong>
          </div>
          <span
            role="timer"
            aria-live="off"
            style={{ fontWeight: 600, fontSize: "14px" }}
          >
            {Math.floor(secondsLeft / 60)}:
            {String(secondsLeft % 60).padStart(2, "0")} remaining to complete
          </span>
        </div>
      )}

      {/* STEP 1 OF 3: Tour & places */}
      {step === 0 && (
        <ValidatedForm key={step} onSubmit={submitStep}>
          {/* Main Tour Showcase Card */}
          <div className="tour-hero-card">
            <div className="tour-hero-top">
              <div className="tour-hero-title-area">
                <div className="tour-hero-badges">
                  <span className="tour-badge-code">
                    <Compass size={13} /> {selected.tripCode || "TOUR"}
                  </span>
                  {selected.branch?.name && (
                    <span className="tour-badge-code">
                      <Building2 size={13} /> {selected.branch.name}
                    </span>
                  )}
                  <span className="tour-duration-tag">{durationStr}</span>
                </div>
                <h2>{selected.route.name}</h2>
              </div>

              {/* Highlight Number of Seats Available */}
              <div>
                {availability ? (
                  availablePlaces == null ? (
                    <div className="tour-availability-pill available-open">
                      <Sparkles size={16} /> Open Capacity (No Limit)
                    </div>
                  ) : availablePlaces <= 0 ? (
                    <div className="tour-availability-pill available-soldout">
                      <AlertCircle size={16} /> Sold Out (0 Seats Left)
                    </div>
                  ) : availablePlaces <= 5 ? (
                    <div className="tour-availability-pill available-urgent">
                      <AlertCircle size={16} /> Only {availablePlaces} Seat
                      {availablePlaces > 1 ? "s" : ""} Left!
                    </div>
                  ) : (
                    <div className="tour-availability-pill available-abundant">
                      <CheckCircle2 size={16} /> {availablePlaces} Seats Available
                    </div>
                  )
                ) : (
                  <div className="tour-availability-pill available-open">
                    <Clock size={16} /> Checking availability…
                  </div>
                )}
              </div>
            </div>

            {/* Total Capacity Meter (if capacity is defined) */}
            {totalCapacity != null && totalCapacity > 0 && availablePlaces != null && (
              <div className="tour-capacity-indicator">
                <Users size={16} />
                <span>
                  <strong>{availablePlaces}</strong> of {totalCapacity} seats
                  available
                </span>
                <div className="tour-capacity-bar-wrap">
                  <div
                    className={cn(
                      "tour-capacity-bar-fill",
                      availablePlaces <= 5 && "urgent",
                    )}
                    style={{
                      width: `${Math.min(100, Math.round((availablePlaces / totalCapacity) * 100))}%`,
                    }}
                  />
                </div>
                <span style={{ fontSize: "11px", color: "var(--muted)" }}>
                  ({totalCapacity - availablePlaces} already booked)
                </span>
              </div>
            )}

            {/* Route & Timing Grid */}
            <div className="tour-route-box">
              <div className="tour-route-point">
                  <span className="label">Travel date</span>
                <strong className="city">{selected.route.source}</strong>
                <span className="time">
                  <CalendarDays size={13} style={{ display: "inline", marginRight: "4px" }} />
                  {selected.departureTime ? formatDateTime(selected.departureTime) : formatTourDate(selected.travelDate)}
                </span>
              </div>

              <div className="tour-route-arrow-center">
                <span className="tour-duration-tag">{durationStr}</span>
                <ArrowRight size={20} style={{ color: "var(--brand)" }} />
              </div>

              <div className="tour-route-point" style={{ textAlign: "right" }}>
                <span className="label">Destination</span>
                <strong className="city">{selected.route.destination}</strong>
                <span className="time">
                  <CalendarDays size={13} style={{ display: "inline", marginRight: "4px" }} />
                  {formatDateTime(selected.arrivalTime)}
                </span>
              </div>
            </div>

            {/* Visual Itinerary Timeline */}
            {(selected.itinerary ?? []).length > 0 && (
              <div className="tour-itinerary-box">
                <div className="tour-itinerary-header">
                  <h3>
                    Tour package itinerary ({selected.itinerary?.length} Destinations & Stops)
                  </h3>
                </div>
                <div className="tour-timeline">
                  {selected.itinerary?.map((stop) => (
                    <div
                      key={stop.id ?? stop.sequence}
                      className="tour-timeline-node"
                    >
                      <span className="tour-timeline-dot" />
                      <div className="tour-timeline-header-row">
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span className="tour-day-pill">
                            Day {stop.dayNumber ?? tourDay(selected.departureTime ?? selected.travelDate, stop.visitDate ?? stop.arrivalTime ?? "")}
                          </span>
                          <strong className="tour-node-place">
                            <MapPin size={14} style={{ display: "inline", marginRight: "4px", color: "var(--brand)" }} />
                            {stop.title || stop.place || stop.kind || "Schedule item"}
                          </strong>
                        </div>
                        <div className="tour-node-times">
                          <Clock size={13} />
                          <span>
                            {formatDateTime(stop.arrivalTime)} → {formatDateTime(stop.departureTime)}
                          </span>
                        </div>
                      </div>
                      {stop.notes && (
                        <p className="tour-node-notes">{stop.notes}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <section className="tour-category-selection" aria-labelledby="tour-category-selection-title">
            <div className="tour-category-selection-heading"><div><h3 id="tour-category-selection-title">Choose travellers by category</h3><p>Add travellers to the fare categories available for this tour.</p></div><span>{quantity} {quantity === 1 ? "traveller" : "travellers"}</span></div>
            <div className="tour-category-rows">
              {pricingRows.map((category) => {
                const count = categoryCounts[category.id] ?? 0;
                const fare = Number(category.amount);
                return <div className="tour-category-row" key={category.id}>
                  <div className="tour-category-name">
                    <strong>{category.label}</strong>
                    {(category.busType || category.seatType || category.berthType) && <div className="tour-category-attributes" aria-label={`Features: ${category.label}`}>
                      {category.busType === "AC" && <span className="tour-category-attribute tour-category-attribute-ac"><Snowflake size={14} aria-hidden="true" /> AC</span>}
                      {category.busType === "NON_AC" && <span className="tour-category-attribute tour-category-attribute-nonac"><Sun size={14} aria-hidden="true" /> Non AC</span>}
                      {category.seatType === "SLEEPER" && <span className="tour-category-attribute tour-category-attribute-sleeper"><BedDouble size={14} aria-hidden="true" /> Sleeper</span>}
                      {category.seatType === "SEATER" && <span className="tour-category-attribute tour-category-attribute-seater"><Armchair size={14} aria-hidden="true" /> Seater</span>}
                      {category.berthType === "UPPER" && <span className="tour-category-attribute tour-category-attribute-upper"><ArrowUp size={14} aria-hidden="true" /> Upper</span>}
                      {category.berthType === "LOWER" && <span className="tour-category-attribute tour-category-attribute-lower"><ArrowDown size={14} aria-hidden="true" /> Lower</span>}
                    </div>}
                    <span className="tour-category-unit-fare">₹{fare.toLocaleString("en-IN")} per traveller</span>
                  </div>
                  <div className="tour-category-counter" aria-label={`${category.label} travellers`}><button type="button" disabled={count === 0 || busy} onClick={() => changeCategoryCount(category.id, -1)} aria-label={`Remove one ${category.label} traveller`}><Minus size={16} /></button><output aria-live="polite">{count}</output><button type="button" disabled={busy || (availablePlaces != null && quantity >= availablePlaces)} onClick={() => changeCategoryCount(category.id, 1)} aria-label={`Add one ${category.label} traveller`}><Plus size={16} /></button></div>
                  <div className="tour-category-line-fare"><small>Fare</small><strong>₹{(fare * count).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>
                </div>;
              })}
            </div>
            <div className="tour-category-total"><div><span>Fare subtotal</span><small>{quantity} {quantity === 1 ? "traveller" : "travellers"} · GST and discounts are finalized in Review & Payment</small></div><strong>₹{base.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>
            {availablePlaces != null && <p className="tour-category-capacity">Maximum booking for this departure: {availablePlaces} {availablePlaces === 1 ? "seat" : "seats"}.</p>}
          </section>

          {/* Action Buttons */}
          <div className="trip-wizard-actions" style={{ marginTop: "24px" }}>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void cancel()}
            >
              <ArrowLeft size={16} /> Back to catalog
            </Button>
            <Button
              disabled={
                !availability ||
                busy ||
                quantity < 1 ||
                (availablePlaces != null && availablePlaces < 1)
              }
              type="submit"
              loading={busy}
              loadingLabel="Reserving places…"
            >
              Reserve {quantity} Place{quantity > 1 ? "s" : ""} & Continue{" "}
              <ArrowRight size={16} />
            </Button>
          </div>
        </ValidatedForm>
      )}

      {/* STEP 2 OF 3: Traveller details */}
      {step === 1 && (
        <Card className="management-card">
          <ValidatedForm key={step} onSubmit={submitStep}>
            <div className="form-step-intro" style={{ marginBottom: "20px" }}>
              <h2 data-step-heading>Traveller Details</h2>
              <p>
                Add traveller information now or finish the primary contact details before issuing tickets.
              </p>
            </div>

            <label className="tour-defer-primary-option">
              <input
                type="checkbox"
                checked={deferPrimaryDetails}
                onChange={(event) => setDeferPrimaryDetails(event.target.checked)}
              />
              <span>
                <strong>Add primary traveller details later</strong>
                <small>The primary contact form will appear before tickets are issued. A valid phone number is required then.</small>
              </span>
            </label>

            {passengers.slice(0, visibleCoTravellerCount + 1).map((p, index) => {
              const isPrimary = index === 0;
              if (isPrimary && deferPrimaryDetails) return null;
              return (
                <div
                  key={index}
                  className={cn(
                    "tour-traveller-card",
                    isPrimary && "primary-lead",
                  )}
                >
                  <div className="tour-traveller-card-header">
                    <div className="tour-traveller-card-title">
                      {isPrimary ? (
                        <ShieldCheck size={20} style={{ color: "var(--brand)" }} />
                      ) : (
                        <Users size={18} style={{ color: "var(--muted)" }} />
                      )}
                      <span>Traveller {index + 1}</span>
                      <span className="tour-traveller-category-badge">{assignedCategories[index]?.label ?? "Standard fare"}</span>
                      {isPrimary ? (
                        <span className="tour-primary-badge">
                          ★ Primary Contact (Compulsory Phone)
                        </span>
                      ) : (
                        <span className="tour-optional-badge">
                          Co-Traveller (Optional Details)
                        </span>
                      )}
                    </div>
                    {!isPrimary && passengers[0]?.lastName && !p.lastName && (
                      <button
                        type="button"
                        className="tour-chip-btn"
                        onClick={() =>
                          updatePassenger(
                            index,
                            "lastName",
                            passengers[0].lastName,
                          )
                        }
                      >
                        Same last name as {passengers[0].lastName}
                      </button>
                    )}
                  </div>

                  {renderTravellerFields(p, index, isPrimary)}
                </div>
              );
            })}

            {visibleCoTravellerCount < passengers.length - 1 && (
              <button
                type="button"
                className="tour-add-traveller-button"
                onClick={() => setVisibleCoTravellerCount((count) => count + 1)}
              >
                <Plus size={18} aria-hidden="true" />
                Add another traveller
                <span className="tour-add-traveller-number">
                  Traveller {visibleCoTravellerCount + 2}
                </span>
              </button>
            )}

            <div className="trip-wizard-actions">
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setError("");
                  goToStep(0);
                  if (hold) void releaseTourHold(hold.holdToken);
                  setHold(null);
                  void getTourAvailability(selected.id)
                    .then(setAvailability)
                    .catch(() =>
                      setError(
                        "Unable to refresh tour package availability. Please try again.",
                      ),
                    );
                }}
              >
                <ArrowLeft size={16} /> Change places
              </Button>
              <Button type="submit">
                Continue to review & payment <ArrowRight size={16} />
              </Button>
            </div>
          </ValidatedForm>
        </Card>
      )}

      {/* STEP 3 OF 3: Review & payment */}
      {step === 2 && (
        <Card className="management-card">
          <ValidatedForm key={step} onSubmit={submitStep}>
            <div className="form-step-intro" style={{ marginBottom: "20px" }}>
              <h2 data-step-heading>Review & Payment</h2>
              <p>
                Confirm your itinerary and attendee details, then record any
                payment received.
              </p>
            </div>

            <div className="tour-review-grid">
              {/* Tour & Attendees Summary Card */}
              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid var(--line)",
                  borderRadius: "14px",
                  padding: "20px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                  <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>
                    {selected.route.name}
                  </h3>
                  <span className="tour-badge-code">
                    {passengers.length} Traveller{passengers.length > 1 ? "s" : ""}
                  </span>
                </div>
                <p style={{ margin: "0 0 16px", fontSize: "13px", color: "var(--muted)" }}>
                  {selected.route.source} → {selected.route.destination} · Travel date: {selected.departureTime ? formatDateTime(selected.departureTime) : formatTourDate(selected.travelDate)}
                </p>

                <TravellerReviewTable passengers={passengers} categoryLabels={assignedCategories.map((category) => category.label)} primaryOnly />
                {deferPrimaryDetails && (
                  <p className="tour-primary-pending-note">
                    Primary contact details will be requested before tickets are issued.
                  </p>
                )}
                {passengers.length > 1 && (
                  <button
                    type="button"
                    className="tour-review-view-all"
                    onClick={() => setShowAllTravellers(true)}
                  >
                    View all traveller details <ArrowRight size={16} aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Payment breakdown */}
              <div className="tour-price-card">
                <div className="tour-price-header">
                  <div className="tour-price-heading">
                    <span className="tour-price-heading-icon"><ReceiptText size={20} aria-hidden="true" /></span>
                    <div>
                      <h3>Payment breakdown</h3>
                      <p>Review the fare and choose any billing adjustments.</p>
                    </div>
                  </div>
                  <span className="tour-price-traveller-count">{quantity} {quantity === 1 ? "traveller" : "travellers"}</span>
                </div>

                <div className="tour-price-section-heading">
                  <span>Billing options</span>
                  <small>Optional</small>
                </div>
                <div className="tour-fare-options">
                  <label className={cn("tour-billing-option", applyGst && "selected", configuredTaxRate <= 0 && "unavailable")}>
                    <input
                      type="checkbox"
                      checked={applyGst}
                      disabled={configuredTaxRate <= 0}
                      onChange={(event) => setApplyGst(event.target.checked)}
                    />
                    <span className="tour-billing-option-icon"><ReceiptText size={18} aria-hidden="true" /></span>
                    <span className="tour-billing-option-copy">
                      <strong>Apply GST</strong>
                      <small>{configuredTaxRate > 0 ? `${configuredTaxRate}% GST on this booking` : "GST rate is not configured"}</small>
                    </span>
                  </label>
                  <label className={cn("tour-billing-option", applyDiscount && "selected", discountCap <= 0 && "unavailable")}>
                    <input
                      type="checkbox"
                      checked={applyDiscount}
                      disabled={discountCap <= 0}
                      onChange={(event) => {
                        setApplyDiscount(event.target.checked);
                        if (!event.target.checked) setDiscountValue("");
                      }}
                    />
                    <span className="tour-billing-option-icon"><Percent size={18} aria-hidden="true" /></span>
                    <span className="tour-billing-option-copy">
                      <strong>Apply discount</strong>
                      <small>
                        {discountCap > 0
                          ? discountType === "PERCENTAGE"
                            ? `Up to ${agencyDiscountCap}% of the remaining fare`
                            : `Enter an amount up to ₹${discountCap.toFixed(2)}`
                          : !availability?.discountCap.enabled
                            ? "Discounts are disabled by your agency administrator."
                            : "No fare remains to discount"}
                      </small>
                    </span>
                  </label>
                  {discountCap > 0 && applyDiscount && (
                    <div className="tour-discount-panel">
                      <label className="tour-discount-field">
                        <span>Discount amount</span>
                        <span className="tour-discount-input">
                          <span>{discountType === "PERCENTAGE" ? "%" : "₹"}</span>
                          <input
                            type="number"
                            min="0.01"
                            max={discountInputCap}
                            step="0.01"
                            value={discountValue}
                            onChange={(event) => { setDiscountValue(event.target.value); setApplyDiscount(event.target.value !== ""); }}
                            placeholder="0.00"
                            aria-invalid={!discountValid}
                          />
                        </span>
                      </label>
                      <span className="tour-discount-preview" aria-live="polite">
                        {discountValue.trim() === ""
                          ? "The payable total updates as you enter an amount."
                          : discountValid
                            ? `You save ₹${discount.toFixed(2)}`
                            : "Enter an amount within the remaining fare"}
                      </span>
                    </div>
                  )}
                  {applyDiscount && discountValue.trim() !== "" && !discountValid && <span className="tour-discount-error" role="alert">Enter a discount above zero and within the remaining fare.</span>}
                </div>

                <div className="tour-price-section-heading tour-price-receipt-heading">
                  <span>Fare details</span>
                  <small>Amounts in INR</small>
                </div>
                <div className="tour-price-table">
                  {pricingRows.filter((category) => (categoryCounts[category.id] ?? 0) > 0).map((category) => <div className="tour-price-row" key={category.id}><span>{category.label} · ₹{Number(category.amount).toFixed(2)} × {categoryCounts[category.id]}</span><strong>₹{(Number(category.amount) * categoryCounts[category.id]).toFixed(2)}</strong></div>)}
                  <div className="tour-price-row tour-price-subtotal">
                    <span>Base fare ({quantity} {quantity === 1 ? "traveller" : "travellers"})</span>
                    <strong>₹{base.toFixed(2)}</strong>
                  </div>
                  {configuredDiscount > 0 && <div className="tour-price-row tour-price-saving"><span>Tour package discounts</span><strong>−₹{configuredDiscount.toFixed(2)}</strong></div>}
                  {discount > 0 && (
                    <div className="tour-price-row tour-price-saving">
                      <span>Fare discount</span>
                      <strong>−₹{discount.toFixed(2)}</strong>
                    </div>
                  )}
                  {applyGst && <div className="tour-price-row tour-price-tax-total">
                    <span>
                      GST total ({taxRate}%)
                    </span>
                    <strong>₹{tax.toFixed(2)}</strong>
                  </div>}
                  {applyGst && taxRate > 0 && (
                    <>
                      <div className="tour-price-row tax-row">
                        <span>Includes CGST ({(taxRate / 2).toFixed(1)}%)</span>
                        <span>₹{cgst.toFixed(2)}</span>
                      </div>
                      <div className="tour-price-row tax-row">
                        <span>Includes SGST ({(taxRate / 2).toFixed(1)}%)</span>
                        <span>₹{sgst.toFixed(2)}</span>
                      </div>
                    </>
                  )}
                </div>

                <div className="tour-total-highlight">
                  <div>
                    <span className="total-label">Total payable</span>
                    <span className="total-note">
                      For {quantity} {quantity === 1 ? "traveller" : "travellers"} · {applyGst ? "GST included" : "GST not applied"}{discount > 0 ? " · Discount applied" : ""}
                    </span>
                  </div>
                  <strong className="total-amount">₹{total.toFixed(2)}</strong>
                </div>
              </div>

              {/* Payment Collection Options */}
              {canPay && (
                <div
                  style={{
                    background: "#ffffff",
                    border: "1px solid var(--line)",
                    borderRadius: "16px",
                    padding: "20px",
                  }}
                >
                  <h3 style={{ margin: "0 0 6px", fontSize: "16px", fontWeight: 700 }}>
                    Payment Collection
                  </h3>
                  <p style={{ margin: "0 0 14px", fontSize: "13px", color: "var(--muted)" }}>
                    Select how the payment is being handled for this booking.
                  </p>

                  {/* 3 Payment Mode Tiles */}
                  <div className="tour-payment-modes-grid">
                    <button
                      type="button"
                      className={cn(
                        "tour-payment-mode-tile",
                        paymentMode === "LATER" && "selected",
                      )}
                      onClick={() => setPaymentMode("LATER")}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <Clock size={18} style={{ color: paymentMode === "LATER" ? "var(--brand)" : "var(--muted)" }} />
                        <strong>Collect Later</strong>
                      </div>
                      <span>
                        Payment pending. Issue ticket now and collect before travel.
                      </span>
                    </button>

                    <button
                      type="button"
                      className={cn(
                        "tour-payment-mode-tile",
                        paymentMode === "FULL" && "selected",
                      )}
                      onClick={() => setPaymentMode("FULL")}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <CreditCard size={18} style={{ color: paymentMode === "FULL" ? "var(--brand)" : "var(--muted)" }} />
                        <strong>Full Payment</strong>
                      </div>
                      <span>
                        Full amount (₹{total.toFixed(2)}) received upfront.
                      </span>
                    </button>

                    <button
                      type="button"
                      className={cn(
                        "tour-payment-mode-tile",
                        paymentMode === "PARTIAL" && "selected",
                      )}
                      onClick={() => setPaymentMode("PARTIAL")}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <Banknote size={18} style={{ color: paymentMode === "PARTIAL" ? "var(--brand)" : "var(--muted)" }} />
                        <strong>Partial / Advance</strong>
                      </div>
                      <span>
                        Record advance payment; remaining balance due later.
                      </span>
                    </button>
                  </div>

                  {paymentMode !== "LATER" && (
                    <div style={{ marginTop: "16px", paddingTop: "16px", borderTop: "1px solid var(--line)" }}>
                      {/* Payment Method Selector */}
                      <div style={{ display: "block", marginBottom: "8px" }}>
                        <span className="field-caption">Payment Method</span>
                        <div className="tour-method-chips">
                          {[
                            { id: "CASH", label: "Cash", iconSrc: null },
                            { id: "UPI", label: "UPI / QR", iconSrc: "/icons/payment/upi.svg" },
                            { id: "CARD", label: "Card", iconSrc: "/icons/payment/card.svg" },
                            { id: "BANK_TRANSFER", label: "Bank Transfer", iconSrc: "/icons/payment/bank.svg" },
                            { id: "OTHER", label: "Other", iconSrc: "/icons/payment/other.svg" },
                          ].map((m) => {
                            return (
                              <button
                                key={m.id}
                                type="button"
                                className={cn(
                                  "tour-method-chip",
                                  paymentMethod === m.id && "selected",
                                )}
                                aria-pressed={paymentMethod === m.id}
                                onClick={() =>
                                  setPaymentMethod(
                                    m.id as typeof paymentMethod,
                                  )
                                }
                              >
                                <span className={cn("tour-method-icon", `tour-method-icon-${m.id.toLowerCase()}`)} aria-hidden="true">{m.iconSrc ? <img src={m.iconSrc} alt="" width={24} height={24} /> : <Banknote size={18} />}</span>
                                {m.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* If Partial Payment */}
                      {paymentMode === "PARTIAL" && (
                        <div>
                          <label>
                            <span className="field-caption">
                              Advance Amount Received <RequiredMark required />
                            </span>
                            <input
                              required
                              type="number"
                              min="1"
                              max={total}
                              step="0.01"
                              placeholder={`e.g. ${Math.round(total / 2)}`}
                              value={paymentAmount}
                              onChange={(e) => setPaymentAmount(e.target.value)}
                            />
                          </label>
                          {partialPaymentExceedsTotal && (
                            <p role="alert" className="booking-field-error">
                              Advance payment cannot exceed the ticket total of ₹{total.toFixed(2)}.
                            </p>
                          )}

                          <div className="tour-balance-banner">
                            <span>
                              Advance Collected:{" "}
                              <strong>₹{partialNumber.toFixed(2)}</strong>
                            </span>
                            <span>
                              Remaining Balance Due:{" "}
                              <strong>₹{remainingBalance.toFixed(2)}</strong>
                            </span>
                          </div>
                        </div>
                      )}

                      <label style={{ marginTop: "12px", display: "block" }}>
                        <span className="field-caption">
                          Transaction Reference / Receipt # (Optional)
                        </span>
                        <input
                          placeholder="e.g. UPI Ref / Cheque No / Bank UTR"
                          value={paymentReference}
                          onChange={(e) => setPaymentReference(e.target.value)}
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="trip-wizard-actions" style={{ marginTop: "24px" }}>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setError("");
                  goToStep(1);
                }}
              >
                <ArrowLeft size={16} /> Back to travellers
              </Button>
              <Button
                type="submit"
                loading={busy}
                loadingLabel="Confirming booking…"
                disabled={!discountValid || partialPaymentExceedsTotal}
              >
                <Ticket size={16} />
                {busy ? "Confirming…" : "Confirm Booking & Issue Tickets"}
              </Button>
            </div>
          </ValidatedForm>
          {showAllTravellers && (
            <dialog
              ref={travellerDialog}
              className="tour-travellers-dialog"
              aria-labelledby={travellerDialogTitle}
              onCancel={(event) => {
                event.preventDefault();
                setShowAllTravellers(false);
              }}
              onClick={(event) => {
                if (event.target === event.currentTarget) setShowAllTravellers(false);
              }}
            >
              <div className="tour-travellers-dialog-header">
                <div>
                  <h2 id={travellerDialogTitle}>All traveller details</h2>
                  <p>{passengers.length} Traveller{passengers.length > 1 ? "s" : ""}</p>
                </div>
                <button
                  type="button"
                  className="tour-travellers-dialog-close"
                  aria-label="Close traveller details"
                  onClick={() => setShowAllTravellers(false)}
                >
                  <X size={20} aria-hidden="true" />
                </button>
              </div>
              <TravellerReviewTable passengers={passengers} categoryLabels={assignedCategories.map((category) => category.label)} />
            </dialog>
          )}
          {showPrimaryPrompt && (
            <dialog
              ref={primaryPromptDialog}
              className="tour-primary-details-dialog"
              aria-labelledby={primaryPromptTitle}
              onCancel={(event) => {
                event.preventDefault();
                setShowPrimaryPrompt(false);
              }}
            >
              <div className="tour-travellers-dialog-header">
                <div>
                  <h2 id={primaryPromptTitle}>Complete primary traveller details</h2>
                  <p>Enter the primary contact phone number before issuing tickets. Other fields are optional.</p>
                </div>
                <button
                  type="button"
                  className="tour-travellers-dialog-close"
                  aria-label="Close primary traveller details"
                  onClick={() => setShowPrimaryPrompt(false)}
                >
                  <X size={20} aria-hidden="true" />
                </button>
              </div>
              <form onSubmit={submitDeferredPrimary}>
                {renderTravellerFields(passengers[0], 0, true)}
                {primaryPromptError && <p className="tour-discount-error" role="alert">{primaryPromptError}</p>}
                <div className="trip-wizard-actions">
                  <Button variant="secondary" type="button" onClick={() => setShowPrimaryPrompt(false)}>
                    Back to review
                  </Button>
                  <Button type="submit" disabled={busy}>
                    Save details & issue tickets <ArrowRight size={16} />
                  </Button>
                </div>
              </form>
            </dialog>
          )}
        </Card>
      )}
    </div>
  );
}
