"use client";
import { StepProgress } from "../../ui/StepProgress";
import { FormError } from "../../ui/FormError";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { useStepFocus } from "../../ui/useStepFocus";
import { RequiredMark } from "../../ui/RequiredMark";
import { useEffect, useState } from "react";
import Link from "next/link";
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
import "../../styles/trip-wizard.css";

type Availability = Awaited<ReturnType<typeof getTourAvailability>>;
const dateTime = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "Not set";
function tourDay(start: string, visit: string) {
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
const emptyPassenger = (): BookingPassengerInput => ({
  firstName: "",
  lastName: "",
  age: NaN,
  gender: "",
  phone: "",
  email: "",
});

export function TourBookingFlow({
  selected,
  onBack,
}: {
  selected: BookingTrip;
  onBack: () => void;
}) {
  const { user } = useAuth();
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [passengers, setPassengers] = useState<BookingPassengerInput[]>([
    emptyPassenger(),
  ]);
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
  useEffect(() => {
    let active = true;
    void getTourAvailability(selected.id)
      .then((data) => {
        if (active) setAvailability(data);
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
        setStep(0);
        setError("Your place hold expired. Reserve places again to continue.");
        void getTourAvailability(selected.id)
          .then(setAvailability)
          .catch(() =>
            setError("Unable to refresh tour availability. Please try again."),
          );
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [hold, selected.id]);
  function submitStep(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 0) void reserve();
    else if (step === 1) continueToPayment();
    else void confirm();
  }
  function continueToPayment() {
    if (!hold || Date.parse(hold.expiresAt) <= Date.now()) {
      setError("Your place hold expired. Reserve places again to continue.");
      setStep(0);
      return;
    }
    setError("");
    setStep(2);
  }
  const updatePassenger = (
    index: number,
    key: keyof BookingPassengerInput,
    value: string | number,
  ) =>
    setPassengers((rows) =>
      rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)),
    );
  const base = Number(availability?.trip.fare ?? selected.fare) * quantity;
  const tax = Math.round(base * (availability?.pricing.taxRate ?? 0)) / 100;
  const total = Math.round((base + tax) * 100) / 100;
  const canPay =
    user?.role === "SUPER_ADMIN" ||
    user?.permissions.includes("finance:payment");
  async function reserve() {
    if (busy) return;
    if (
      !availability ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > availability.availablePlaces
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
      setStep(1);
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
    onBack();
  }
  async function confirm() {
    if (!hold || !idempotencyKey || busy) return;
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
      setStep(0);
      setHold(null);
      void getTourAvailability(selected.id)
        .then(setAvailability)
        .catch(() =>
          setError("Unable to refresh tour availability. Please try again."),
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
        passengers: passengers.map((p) => ({
          firstName: p.firstName,
          lastName: p.lastName,
          age: p.age,
          gender: p.gender,
          phone: p.phone,
          email: p.email,
          documentType: p.documentType,
          documentReference: p.documentReference,
        })),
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
          : "Unable to confirm tour booking",
      );
    } finally {
      setBusy(false);
    }
  }
  if (booking)
    return (
      <>
        <PageHeader
          eyebrow="BOOKING DESK"
          title="Tour booking confirmed"
          description="Review the travellers and itinerary."
          action={<TicketExportMenu booking={booking} />}
        />
        <TicketView booking={booking} confirmed />
        <Link className="button button-secondary" href="/dashboard/bookings">
          Back to bookings
        </Link>
      </>
    );
  return (
    <div ref={panelRef} className="tour-booking-flow step-form-panel">
      <PageHeader
        eyebrow="BOOKING DESK"
        title="Book whole tour"
        description={`${selected.route.source} → ${selected.route.destination} · ${dateTime(selected.departureTime)}`}
      />
      <StepProgress
        steps={["Tour & places", "Travellers", "Review & payment"]}
        current={step}
        label="Tour booking steps"
        busy={busy}
      />
      <FormError message={error} />
      {hold && (
        <div className="booking-hold-bar">
          <strong>Places reserved</strong>
          <span
            role="timer"
            aria-live="off"
            aria-label="Time remaining to complete the booking"
          >
            {Math.floor(secondsLeft / 60)}:
            {String(secondsLeft % 60).padStart(2, "0")} remaining to complete
            the booking
          </span>
        </div>
      )}
      {step === 0 && (
        <Card className="management-card">
          <ValidatedForm key={step} onSubmit={submitStep}>
            <div className="form-step-intro">
              <h2 data-step-heading>{selected.route.name}</h2>
              <p>
                Review the itinerary and choose how many travellers to book.
              </p>
            </div>
            <p>
              <strong>
                {selected.route.source} → {selected.route.destination}
              </strong>
            </p>
            <p>
              Departure: {dateTime(selected.departureTime)}
              <br />
              Arrival: {dateTime(selected.arrivalTime)}
            </p>
            {(selected.itinerary ?? []).length > 0 && (
              <>
                <h3>Itinerary</h3>
                <ol>
                  {selected.itinerary?.map((stop) => (
                    <li key={stop.id ?? stop.sequence}>
                      Day {tourDay(selected.departureTime, stop.arrivalTime)} ·{" "}
                      <strong>{stop.place}</strong> ·{" "}
                      {dateTime(stop.arrivalTime)} to{" "}
                      {dateTime(stop.departureTime)}
                      {stop.notes && <p>{stop.notes}</p>}
                    </li>
                  ))}
                </ol>
              </>
            )}
            <p>Fare: ₹{Number(selected.fare).toFixed(2)} per person</p>
            <p>
              {availability
                ? `${availability.availablePlaces} places available`
                : "Loading availability…"}
            </p>
            <label>
              <span className="field-caption">
                Number of travellers <RequiredMark required />
              </span>
              <input
                required
                type="number"
                min="1"
                max={availability?.availablePlaces ?? 1}
                value={quantity}
                onChange={(event) => setQuantity(Number(event.target.value))}
              />
            </label>
            <p>
              Estimated total: ₹{total.toFixed(2)}
              {tax > 0 && " including tax"}
            </p>
            <div className="trip-wizard-actions">
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void cancel()}
              >
                Back to search
              </Button>
              <Button
                disabled={
                  !availability || busy || availability.availablePlaces < 1
                }
                type="submit"
                loading={busy}
                loadingLabel="Reserving places…"
              >
                Reserve places
              </Button>
            </div>
          </ValidatedForm>
        </Card>
      )}
      {step === 1 && (
        <Card className="management-card">
          <ValidatedForm key={step} onSubmit={submitStep}>
            <div className="form-step-intro">
              <h2 data-step-heading>Traveller details</h2>
              <p>
                Enter the details for everyone joining the tour. Required fields
                are marked with an asterisk.
              </p>
            </div>
            <p>
              Your {quantity} place(s) are held until{" "}
              {hold ? dateTime(hold.expiresAt) : "—"}.
            </p>
            {passengers.map((p, index) => (
              <fieldset key={index} className="trip-stop-card">
                <legend>Traveller {index + 1}</legend>
                <div className="record-form-grid">
                  <label>
                    <span className="field-caption">
                      First name
                      <RequiredMark required />
                    </span>
                    <input
                      required
                      minLength={1}
                      pattern={".*\\S.*"}
                      autoComplete="given-name"
                      value={p.firstName}
                      onChange={(e) =>
                        updatePassenger(index, "firstName", e.target.value)
                      }
                    />
                  </label>
                  <label>
                    <span className="field-caption">
                      Last name
                      <RequiredMark required />
                    </span>
                    <input
                      required
                      minLength={1}
                      pattern={".*\\S.*"}
                      autoComplete="family-name"
                      value={p.lastName}
                      onChange={(e) =>
                        updatePassenger(index, "lastName", e.target.value)
                      }
                    />
                  </label>
                  <label>
                    <span className="field-caption">
                      Age
                      <RequiredMark required />
                    </span>
                    <input
                      type="number"
                      min="0"
                      max="120"
                      required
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
                      Gender <RequiredMark required />
                    </span>
                    <select
                      required
                      value={p.gender}
                      onChange={(e) =>
                        updatePassenger(index, "gender", e.target.value)
                      }
                    >
                      <option value="">Select</option>
                      <option>Female</option>
                      <option>Male</option>
                      <option>Other</option>
                    </select>
                  </label>
                  <label>
                    <span className="field-caption">
                      Phone
                      <RequiredMark required />
                    </span>
                    <input
                      type="tel"
                      pattern={"\\+?[0-9]{7,15}"}
                      required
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
                    Email (optional)
                    <input
                      type="email"
                      value={p.email ?? ""}
                      onChange={(e) =>
                        updatePassenger(index, "email", e.target.value)
                      }
                    />
                  </label>
                </div>
              </fieldset>
            ))}
            <div className="trip-wizard-actions">
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setStep(0);
                  if (hold) void releaseTourHold(hold.holdToken);
                  setHold(null);
                  void getTourAvailability(selected.id)
                    .then(setAvailability)
                    .catch(() =>
                      setError(
                        "Unable to refresh tour availability. Please try again.",
                      ),
                    );
                }}
              >
                Change places
              </Button>
              <Button type="submit">Continue to payment</Button>
            </div>
          </ValidatedForm>
        </Card>
      )}
      {step === 2 && (
        <Card className="management-card">
          <ValidatedForm key={step} onSubmit={submitStep}>
            <div className="form-step-intro">
              <h2 data-step-heading>Payment & confirmation</h2>
              <p>
                Check your travellers and fare, then record any payment already
                received.
              </p>
            </div>
            <div className="tour-traveller-review">
              {passengers.map((p, i) => (
                <p key={i}>
                  <strong>Traveller {i + 1}</strong> {p.firstName} {p.lastName}{" "}
                  · {p.age} · {p.gender} · {p.phone}
                </p>
              ))}
            </div>
            <p>
              {quantity} traveller(s) · Base ₹{base.toFixed(2)} · Tax ₹
              {tax.toFixed(2)}
            </p>
            <p>
              <strong>Booking total: ₹{total.toFixed(2)}</strong>
            </p>
            {canPay && (
              <div className="record-form-grid">
                <label>
                  Payment
                  <select
                    value={paymentMode}
                    onChange={(e) =>
                      setPaymentMode(e.target.value as typeof paymentMode)
                    }
                  >
                    <option value="LATER">Collect later</option>
                    <option value="FULL">Full payment</option>
                    <option value="PARTIAL">Partial payment</option>
                  </select>
                </label>
                {paymentMode !== "LATER" && (
                  <>
                    <label>
                      Method
                      <select
                        value={paymentMethod}
                        onChange={(e) =>
                          setPaymentMethod(
                            e.target.value as typeof paymentMethod,
                          )
                        }
                      >
                        {["CASH", "BANK_TRANSFER", "CARD", "UPI", "OTHER"].map(
                          (m) => (
                            <option key={m}>{m}</option>
                          ),
                        )}
                      </select>
                    </label>
                    {paymentMode === "PARTIAL" && (
                      <label>
                        <span className="field-caption">
                          Amount <RequiredMark required />
                        </span>
                        <input
                          required
                          type="number"
                          min="0.01"
                          max={total}
                          step="0.01"
                          value={paymentAmount}
                          onChange={(e) => setPaymentAmount(e.target.value)}
                        />
                      </label>
                    )}
                    <label>
                      Reference (optional)
                      <input
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                      />
                    </label>
                  </>
                )}
              </div>
            )}
            <div className="trip-wizard-actions">
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setStep(1);
                }}
              >
                Back
              </Button>
              <Button
                type="submit"
                loading={busy}
                loadingLabel="Confirming booking…"
              >
                {busy ? "Confirming…" : "Confirm booking"}
              </Button>
            </div>
          </ValidatedForm>
        </Card>
      )}
    </div>
  );
}
