"use client";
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
const dateTime = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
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
    if (!hold || !idempotencyKey) return;
    if (new Date(hold.expiresAt) <= new Date()) {
      setError("Your place hold expired. Start again.");
      setStep(0);
      setHold(null);
      void getTourAvailability(selected.id).then(setAvailability);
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
    <div className="tour-booking-flow">
      <PageHeader
        eyebrow="BOOKING DESK"
        title="Book whole tour"
        description={`${selected.route.source} → ${selected.route.destination} · ${dateTime(selected.departureTime)}`}
      />
      {error && (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      )}
      <nav className="booking-steps" aria-label="Tour booking steps">
        {["Tour & places", "Travellers", "Payment"].map((name, i) => (
          <div
            className={
              i === step
                ? "booking-step current"
                : i < step
                  ? "booking-step complete"
                  : "booking-step"
            }
            key={name}
          >
            <span>{i + 1}</span>
            <strong>{name}</strong>
          </div>
        ))}
      </nav>
      {step === 0 && (
        <Card className="management-card">
          <h2>{selected.route.name}</h2>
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
                    <strong>{stop.place}</strong> · {dateTime(stop.arrivalTime)}{" "}
                    to {dateTime(stop.departureTime)}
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
            <Button variant="secondary" onClick={() => void cancel()}>
              Back to search
            </Button>
            <Button
              disabled={
                !availability ||
                busy ||
                !Number.isInteger(quantity) ||
                quantity < 1 ||
                quantity > availability.availablePlaces
              }
              onClick={() => void reserve()}
            >
              Reserve places
            </Button>
          </div>
        </Card>
      )}
      {step === 1 && (
        <Card className="management-card">
          <h2>Traveller details</h2>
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
                      updatePassenger(index, "age", Number(e.target.value))
                    }
                  />
                </label>
                <label>
                  Gender
                  <select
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
                    required
                    value={p.phone}
                    onChange={(e) =>
                      updatePassenger(index, "phone", e.target.value)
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
              onClick={() => {
                setStep(0);
                if (hold) void releaseTourHold(hold.holdToken);
                setHold(null);
                void getTourAvailability(selected.id).then(setAvailability);
              }}
            >
              Change places
            </Button>
            <Button
              onClick={(event) => {
                const fields = event.currentTarget
                  .closest(".management-card")
                  ?.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
                    "input, select",
                  );
                if (
                  fields &&
                  !Array.from(fields).every((field) => field.reportValidity())
                )
                  return;
                if (
                  passengers.some(
                    (p) =>
                      !p.firstName.trim() ||
                      !p.lastName.trim() ||
                      !Number.isInteger(p.age) ||
                      p.age < 0 ||
                      p.age > 120 ||
                      !p.gender ||
                      p.phone.replace(/\D/g, "").length < 7,
                  )
                ) {
                  setError("Enter valid required details for every traveller.");
                  return;
                }
                setError("");
                setStep(2);
              }}
            >
              Continue
            </Button>
          </div>
        </Card>
      )}
      {step === 2 && (
        <Card className="management-card">
          <h2>Payment & confirmation</h2>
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
                        setPaymentMethod(e.target.value as typeof paymentMethod)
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
            <Button variant="secondary" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button
              disabled={
                busy ||
                (paymentMode === "PARTIAL" &&
                  (!Number.isFinite(Number(paymentAmount)) ||
                    Number(paymentAmount) <= 0 ||
                    Number(paymentAmount) > total))
              }
              onClick={() => void confirm()}
            >
              {busy ? "Confirming…" : "Confirm booking"}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
