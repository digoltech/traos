"use client";
import { ValidatedForm } from "../../ui/ValidatedForm";
import {
  useConfirmation,
  type ConfirmationOptions,
} from "../../ui/ConfirmationModal";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Save, X } from "lucide-react";
import type { FinanceMethod } from "@traos/shared";
import { useAuth } from "../auth/components/AuthProvider";
import {
  getBookingByPnr,
  requestBookingCancellation,
  cancelBookingFinance,
  getCancellationQuote,
  recordBookingPayment,
  recordBookingRefund,
  type BookingRecord,
  type CancellationQuote,
} from "../auth/services/api-client";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { RecordSkeleton } from "../../ui/Skeleton";
import { TicketView } from "./TicketView";
import { TicketExportMenu } from "./TicketExportMenu";
import {
  EditRecordLink,
  RecordFields,
  RecordPage,
  RecordSection,
} from "../../ui/RecordPage";
import { useTranslations } from "../../i18n/LocaleProvider";
import { useFormattingLocale } from "../../i18n/format-client";
import "../../styles/booking-cancellation.css";

export function BookingRecordPage({
  pnr,
  mode = "detail",
  confirmed = false,
}: {
  pnr: string;
  confirmed?: boolean;
  mode?: "detail" | "edit";
}) {
  const t = useTranslations();
  const confirm = useConfirmation();
  const locale = useFormattingLocale();
  const router = useRouter();
  const { user } = useAuth();
  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<FinanceMethod>("CASH");
  const [reference, setReference] = useState("");
  const [cancelStep, setCancelStep] = useState<0 | 1 | 2>(0);
  const [cancelQuote, setCancelQuote] = useState<CancellationQuote | null>(null);
  const [cancelLoading, setCancelLoading] = useState(false);
  const cancelDialog = useRef<HTMLDialogElement>(null);
  const can = (permission: string) =>
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes(permission));
  const refundableRemaining =
    booking?.status === "CANCELLED"
      ? Math.max(
          0,
          (booking.payments ?? []).reduce(
            (sum, payment) => sum + Number(payment.amount),
            0,
          ) -
            Number(booking.cancellationFee ?? 0) -
            (booking.refunds ?? []).reduce(
              (sum, refund) => sum + Number(refund.amount),
              0,
            ),
        )
      : 0;
  const href = `/dashboard/bookings/${encodeURIComponent(pnr)}`;
  const departureAt = booking
    ? booking.trip.departureTime ?? new Date(new Date(booking.trip.travelDate).getTime() + 24 * 60 * 60 * 1000).toISOString()
    : undefined;
  const departurePassed = departureAt ? new Date(departureAt).getTime() <= Date.now() : true;
  const currencyAmount = (value: number) => `${booking?.currency ?? "INR"} ${value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  useEffect(() => {
    let active = true;
    void getBookingByPnr(pnr)
      .then((value) => {
        if (active) setBooking(value);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error ? cause.message : "Unable to load booking",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [pnr]);
  useEffect(() => {
    const dialog = cancelDialog.current;
    if (!dialog) return;
    if (cancelStep && !dialog.open) dialog.showModal();
    if (!cancelStep && dialog.open) dialog.close();
  }, [cancelStep]);
  async function openCancellation() {
    if (!booking || departurePassed || !can("finance:cancel")) return;
    setCancelLoading(true);
    setMethod("BANK_TRANSFER");
    setError("");
    try {
      const quote = await getCancellationQuote(booking.id);
      setCancelQuote(quote);
      setCancelStep(1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to calculate cancellation details");
    } finally {
      setCancelLoading(false);
    }
  }
  async function finishCancellation() {
    if (!booking || !cancelQuote || saving) return;
    setSaving(true);
    setError("");
    try {
      await cancelBookingFinance(booking.id, undefined, { mode: "NONE" }, {
        method,
        reference: reference.trim() || undefined,
      });
      const updated = await getBookingByPnr(pnr);
      setBooking(updated);
      setCancelStep(0);
      setCancelQuote(null);
      setReference("");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to cancel booking");
    } finally {
      setSaving(false);
    }
  }
  async function act(
    operation: () => Promise<unknown>,
    confirmation: ConfirmationOptions,
  ) {
    if (saving || !(await confirm(confirmation))) return;
    setSaving(true);
    setError("");
    try {
      await operation();
      router.push(href);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to update booking",
      );
      setSaving(false);
    }
  }
  function transaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!booking || !Number.isFinite(Number(amount)) || Number(amount) <= 0)
      return;
    void act(
      () =>
        booking.status === "CANCELLED"
          ? recordBookingRefund(booking.id, {
              amount: Number(amount),
              method,
              reference,
            })
          : recordBookingPayment(booking.id, {
              amount: Number(amount),
              method,
              reference,
            }),
      {
        title:
          booking.status === "CANCELLED" ? "Record refund?" : "Record payment?",
        description: `${booking.pnr} · ${booking.currency} ${Number(amount).toLocaleString(locale)} · ${method.replaceAll("_", " ")}. Confirm to record this transaction.`,
        confirmLabel:
          booking.status === "CANCELLED" ? "Record refund" : "Record payment",
        destructive: false,
      },
    );
  }
  return (
    <RecordPage
      title={mode === "edit" ? `Manage booking ${pnr}` : pnr}
      description="Passenger ticket, journey details and booking status."
      backHref={mode === "edit" ? href : "/dashboard/bookings"}
      backLabel={mode === "edit" ? "Back to details" : "Back to list"}
      eyebrow="Booking details"
      summary={
        booking
          ? [
              {
                label: "Total",
                value: `${booking.currency} ${Number(booking.totalAmount).toLocaleString(locale)}`,
              },
              { label: "Passengers", value: booking.passengers.length },
              {
                label: "Travel date",
                value: new Date(booking.trip.travelDate).toLocaleDateString(
                  locale,
                  { timeZone: "UTC" },
                ),
              },
              {
                label: booking.trip.type === "TOUR" ? "Tour package" : "Normal trip",
                value: booking.trip.tripCode,
                href: `/dashboard/trips/${booking.trip.id}`,
              },
            ]
          : undefined
      }
      actions={
        booking && (
          <>
            <Badge>{booking.status}</Badge>
            {mode === "detail" && booking.status === "CONFIRMED" && can("finance:cancel") && (
              <Button type="button" variant="destructive" loading={cancelLoading} disabled={departurePassed} title={departurePassed ? t("Departure has passed; this booking can no longer be cancelled.") : undefined} onClick={() => void openCancellation()}>
                {t("Cancel booking")}
              </Button>
            )}
            {mode === "edit" && <EditRecordLink href={`${href}/edit`} />}
            <TicketExportMenu booking={booking} autoOpenOnConfirm={confirmed && mode === "detail"} />
          </>
        )
      }
    >
      <dialog ref={cancelDialog} className="booking-cancellation-dialog" aria-labelledby="booking-cancel-title" onCancel={(event) => { event.preventDefault(); if (!saving) setCancelStep(0); }}>
        {cancelQuote && booking && (
          <div className="booking-cancellation-content">
            <header className="booking-cancellation-header">
              <div>
                <span className="booking-cancellation-eyebrow">Booking cancellation · Step {cancelStep} of 2</span>
                <h2 id="booking-cancel-title">{cancelStep === 1 ? "Review cancellation" : "Refund details"}</h2>
                <p>{booking.pnr} · {booking.trip.route.source} → {booking.trip.route.destination} · {new Date(booking.trip.travelDate).toLocaleDateString(locale, { timeZone: "UTC" })}{booking.trip.departureTime ? ` · ${new Date(booking.trip.departureTime).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })}` : ""}</p>
              </div>
              <button type="button" className="booking-cancellation-close" aria-label="Close" disabled={saving} onClick={() => setCancelStep(0)}><X size={19} /></button>
            </header>
            <div className="booking-cancellation-progress" aria-label={`Step ${cancelStep} of 2`}><span className={cancelStep >= 1 ? "active" : ""} /><span className={cancelStep >= 2 ? "active" : ""} /></div>
            {cancelStep === 1 ? (
              <>
                <div className="booking-cancellation-alert"><AlertTriangle size={18} /><span>Canceling releases the seats and permanently changes this booking to cancelled.</span></div>
                <div className="booking-cancellation-breakdown">
                  <div><span>Total booking amount</span><strong>{currencyAmount(cancelQuote.totalAmount)}</strong></div>
                  <div><span>Amount paid</span><strong>{currencyAmount(cancelQuote.paidAmount)}</strong></div>
                  <div><span>Unpaid balance (not collected)</span><strong>{currencyAmount(cancelQuote.pendingPayment)}</strong></div>
                  <div><span>Cancellation fee ({cancelQuote.feePercent}%)</span><strong>{currencyAmount(cancelQuote.feeAmount)}</strong></div>
                  <div className="refund-total"><span>Eligible refund</span><strong>{currencyAmount(cancelQuote.eligibleRefund)}</strong></div>
                </div>
                <p className="booking-cancellation-note">The fee is calculated from your agency’s cancellation policy and the time remaining before departure.</p>
                <footer className="booking-cancellation-actions">
                  <Button type="button" variant="secondary" onClick={() => setCancelStep(0)}>{t("Keep booking")}</Button>
                  <Button type="button" onClick={() => setCancelStep(2)}>{t("Continue to refund")} <ArrowRight size={16} /></Button>
                </footer>
              </>
            ) : (
              <>
                <div className="booking-cancellation-refund-amount"><span>Refund to record</span><strong>{currencyAmount(cancelQuote.eligibleRefund)}</strong><small>This exact amount will be added to the booking’s refund and finance records.</small></div>
                {cancelQuote.eligibleRefund > 0 ? (
                  <div className="booking-cancellation-fields">
                    <label>{t("Transfer method")}<select value={method} onChange={(event) => setMethod(event.target.value as FinanceMethod)}>{["BANK_TRANSFER", "UPI", "CARD", "CASH", "OTHER"].map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}</select></label>
                    <label>{t("Transfer / transaction reference")}<input value={reference} onChange={(event) => setReference(event.target.value)} maxLength={200} placeholder={t("Enter reference if available")} /></label>
                  </div>
                ) : <div className="booking-cancellation-alert"><Check size={18} /><span>No refund is due. The booking will still be cancelled and its financial records adjusted.</span></div>}
                <p className="booking-cancellation-note">This records the refund method and reference for your records. It does not initiate an electronic transfer; complete the transfer through your bank, UPI, card provider, or cash process.</p>
                <footer className="booking-cancellation-actions">
                  <Button type="button" variant="secondary" disabled={saving} onClick={() => setCancelStep(1)}><ArrowLeft size={16} /> {t("Back")}</Button>
                  <Button type="button" variant="destructive" loading={saving} onClick={() => void finishCancellation()}>{t("Cancel booking and record refund")}</Button>
                </footer>
              </>
            )}
          </div>
        )}
      </dialog>
      {error && (
        <div className="state-message state-error" role="alert">
          {t(error)}
        </div>
      )}
      {loading ? (
        <RecordSkeleton />
      ) : (
        booking && (
          <>
            {mode === "edit" && (
              <RecordSection title="Journey">
                <RecordFields
                  fields={[
                    { label: "PNR", value: booking.pnr },
                    {
                      label: booking.trip.type === "TOUR" ? "Tour package" : "Normal trip",
                      value: (
                        <Link
                          className="text-link"
                          href={`/dashboard/trips/${booking.trip.id}`}
                        >
                          {booking.trip.tripCode}
                        </Link>
                      ),
                    },
                    {
                      label: "Route",
                      value: `${booking.trip.route.source} → ${booking.trip.route.destination}`,
                    },
                    {
                      label: "Travel date",
                      value: new Date(
                        booking.trip.travelDate,
                      ).toLocaleDateString(locale),
                    },
                    {
                      label: "Total",
                      value: `${booking.currency} ${Number(booking.totalAmount).toLocaleString(locale)}`,
                    },
                    { label: "Passengers", value: booking.passengers.length },
                  ]}
                />
              </RecordSection>
            )}
            {mode === "detail" ? (
              <TicketView booking={booking} confirmed={confirmed} />
            ) : (
              <>
                {booking.status === "CONFIRMED" && (
                  <RecordSection
                    title="Request cancellation"
                    description="Send a reason to the agency for review."
                  >
                    <ValidatedForm
                      className="record-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void act(
                          () => requestBookingCancellation(booking.id, reason),
                          {
                            title: "Request cancellation?",
                            description: `Send a cancellation request for ${booking.pnr} to the agency for review. Your ticket remains confirmed until approval.`,
                            confirmLabel: "Request cancellation",
                          },
                        );
                      }}
                    >
                      <label>
                        {t("Reason")}
                        <textarea
                          value={reason}
                          onChange={(event) => setReason(event.target.value)}
                          disabled={
                            booking.cancellationRequest?.status === "PENDING"
                          }
                        />
                      </label>
                      <div className="record-form-footer">
                        <Link className="button button-secondary" href={href}>
                          {t("Cancel")}
                        </Link>
                        <Button
                          type="submit"
                          loading={saving}
                          disabled={
                            booking.cancellationRequest?.status === "PENDING"
                          }
                        >
                          <Save size={15} />
                          {t(
                            booking.cancellationRequest?.status === "PENDING"
                              ? "Cancellation pending"
                              : "Request cancellation",
                          )}
                        </Button>
                      </div>
                    </ValidatedForm>
                  </RecordSection>
                )}
                {((booking.status === "CONFIRMED" && can("finance:payment")) ||
                  (booking.status === "CANCELLED" &&
                    refundableRemaining > 0 &&
                    can("finance:refund"))) && (
                  <RecordSection
                    title={
                      booking.status === "CANCELLED"
                        ? "Record refund"
                        : "Record payment"
                    }
                  >
                    <ValidatedForm
                      className="record-form"
                      onSubmit={transaction}
                    >
                      <div className="record-form-grid">
                        <label>
                          {t("Amount")} *
                          <input
                            required
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={amount}
                            onChange={(event) => setAmount(event.target.value)}
                          />
                        </label>
                        <label>
                          {t("Method")}
                          <select
                            value={method}
                            onChange={(event) =>
                              setMethod(event.target.value as FinanceMethod)
                            }
                          >
                            {[
                              "CASH",
                              "BANK_TRANSFER",
                              "CARD",
                              "UPI",
                              "OTHER",
                            ].map((value) => (
                              <option key={value} value={value}>
                                {value.replaceAll("_", " ")}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          {t("Reference")}
                          <input
                            value={reference}
                            onChange={(event) =>
                              setReference(event.target.value)
                            }
                          />
                        </label>
                      </div>
                      <Button type="submit" loading={saving}>
                        <Save size={15} />
                        {t("Save record")}
                      </Button>
                    </ValidatedForm>
                  </RecordSection>
                )}
                {booking.status !== "CONFIRMED" &&
                  !(
                    booking.status === "CANCELLED" &&
                    refundableRemaining > 0 &&
                    can("finance:refund")
                  ) && (
                    <RecordSection title="Booking status">
                      <p>{t("This ticket has no available changes.")}</p>
                    </RecordSection>
                  )}
              </>
            )}
          </>
        )
      )}
    </RecordPage>
  );
}
