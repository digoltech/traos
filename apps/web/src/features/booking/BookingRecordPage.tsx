"use client";
import { ValidatedForm } from "../../ui/ValidatedForm";
import {
  useConfirmation,
  type ConfirmationOptions,
} from "../../ui/ConfirmationModal";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, Banknote, Check, CircleHelp, ReceiptText, Save, Share2, UsersRound, X } from "lucide-react";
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
import { BookingShareModal } from "./BookingShareModal";
import {
  EditRecordLink,
  RecordFields,
  RecordPage,
  RecordSection,
} from "../../ui/RecordPage";
import { useTranslations } from "../../i18n/LocaleProvider";
import { useFormattingLocale } from "../../i18n/format-client";
import "../../styles/booking-cancellation.css";
import "../../styles/booking-record-details.css";

const refundMethods: { id: FinanceMethod; label: string; icon?: string }[] = [
  { id: "BANK_TRANSFER", label: "Bank transfer", icon: "/icons/payment/bank.svg" },
  { id: "UPI", label: "UPI", icon: "/icons/payment/upi.svg" },
  { id: "CARD", label: "Card", icon: "/icons/payment/card.svg" },
  { id: "CASH", label: "Cash" },
  { id: "OTHER", label: "Other", icon: "/icons/payment/other.svg" },
];

function BookingCancellationDetails({ booking, locale, formatMoney }: { booking: BookingRecord; locale: string; formatMoney: (value: number) => string }) {
  const formatDate = (value?: string | null) => value ? new Date(value).toLocaleString(locale) : "Not recorded";
  const formatMethod = (value?: string | null) => value?.replaceAll("_", " ") ?? "Not recorded";
  const payments = booking.payments ?? [];
  const refunds = booking.refunds ?? [];
  const paid = payments.reduce((sum, item) => sum + Number(item.amount), 0);
  const refunded = refunds.reduce((sum, item) => sum + Number(item.amount), 0);
  const cancellation = booking.cancellation;
  const request = booking.cancellationRequest;
  return <>
    <section className="booking-detail-section booking-cancel-overview">
      <h3>Cancellation</h3>
      <div className="booking-cancel-facts">
        <div><span>Cancelled at</span><strong>{formatDate(cancellation?.cancelledAt)}</strong></div>
        <div><span>Cancelled by</span><strong>{booking.cancelledByName || "Not recorded"}</strong></div>
        <div><span>Reason</span><strong>{cancellation?.reason || request?.reason || "No reason provided"}</strong></div>
        <div><span>Booking branch</span><strong>{booking.branchName || booking.branchId}</strong></div>
        <div><span>Booked by</span><strong>{booking.bookedByName || booking.addedBy || "Not recorded"}</strong></div>
        <div><span>Booked at</span><strong>{formatDate(booking.createdAt)}</strong></div>
      </div>
    </section>
    {request && <section className="booking-detail-section">
      <h3>Request and review</h3>
      <div className="booking-cancel-facts">
        <div><span>Request status</span><strong>{request.status}</strong></div>
        <div><span>Requested by</span><strong>{booking.requestedByName || "Not recorded"}</strong></div>
        <div><span>Requested at</span><strong>{formatDate(request.createdAt)}</strong></div>
        <div><span>Request reason</span><strong>{request.reason || "No reason provided"}</strong></div>
        {request.reviewedAt && <><div><span>Reviewed by</span><strong>{booking.reviewedByName || "Not recorded"}</strong></div><div><span>Reviewed at</span><strong>{formatDate(request.reviewedAt)}</strong></div></>}
        {request.reviewNote && <div className="booking-cancel-fact-wide"><span>Review note</span><strong>{request.reviewNote}</strong></div>}
      </div>
    </section>}
    <section className="booking-detail-section booking-detail-settlement">
      <h3>Payment and refund summary</h3>
      <div className="booking-detail-totals">
        <div><span>Booking total</span><strong>{formatMoney(Number(booking.totalAmount))}</strong></div>
        <div><span>Payments recorded</span><strong>{formatMoney(paid)}</strong></div>
        <div><span>Cancellation fee</span><strong>{formatMoney(Number(cancellation?.feeAmount ?? booking.cancellationFee ?? 0))}</strong></div>
        <div><span>Refund eligible</span><strong>{cancellation ? formatMoney(Number(cancellation.eligibleRefund)) : "Not recorded"}</strong></div>
        <div><span>Refunds recorded</span><strong>{formatMoney(refunded)}</strong></div>
        {cancellation && <div><span>Eligible refund remaining</span><strong>{formatMoney(Math.max(0, Number(cancellation.eligibleRefund) - refunded))}</strong></div>}
      </div>
    </section>
    <section className="booking-detail-section"><h3>Payment records</h3><div className="booking-cancel-transactions">{payments.length ? payments.map((payment, index) => <div key={payment.id ?? index}><div><strong>{formatMoney(Number(payment.amount))}</strong><span>{formatMethod(payment.method)} · {formatDate(payment.receivedAt)}</span></div><small>Recorded by {payment.recordedByName || "Not recorded"}{payment.reference ? ` · Ref ${payment.reference}` : ""}</small></div>) : <p>No payments recorded.</p>}</div></section>
    <section className="booking-detail-section"><h3>Refund records</h3><div className="booking-cancel-transactions">{refunds.length ? refunds.map((refund, index) => <div key={refund.id ?? index}><div><strong>{formatMoney(Number(refund.amount))}</strong><span>{formatMethod(refund.method)} · {formatDate(refund.refundedAt)}</span></div><small>Recorded by {refund.recordedByName || "Not recorded"}{refund.reference ? ` · Ref ${refund.reference}` : ""}</small></div>) : <p>No refunds recorded.</p>}</div></section>
    <section className="booking-detail-section"><h3>Booking and journey</h3><div className="booking-cancel-facts">
      <div><span>Booking number</span><strong>{booking.pnr}</strong></div><div><span>Trip number</span><strong>{booking.trip.tripCode}</strong></div>
      <div><span>Route</span><strong>{booking.trip.route.source} → {booking.trip.route.destination}</strong></div><div><span>Travel date</span><strong>{new Date(booking.trip.travelDate).toLocaleDateString(locale, { timeZone: "UTC" })}</strong></div>
      <div><span>Customer / lead passenger</span><strong>{booking.passengers[0] ? `${booking.passengers[0].firstName} ${booking.passengers[0].lastName}` : "Not recorded"}</strong></div><div><span>Customer phone</span><strong>{booking.passengers[0]?.phone || "Not recorded"}</strong></div>
    </div></section>
  </>;
}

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
  const [cancelFee, setCancelFee] = useState("");
  const [policyFeePercent, setPolicyFeePercent] = useState(0);
  const [cancelError, setCancelError] = useState("");
  const [cancelLoading, setCancelLoading] = useState(false);
  const [detailModal, setDetailModal] = useState<"price" | "passengers" | "cancellation" | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [openedAt] = useState(() => Date.now());
  const cancelDialog = useRef<HTMLDialogElement>(null);
  const detailDialog = useRef<HTMLDialogElement>(null);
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
  const departurePassed = departureAt ? new Date(departureAt).getTime() <= openedAt : true;
  const ticketCancelled = booking?.status === "CANCELLED" || booking?.trip.status === "CANCELLED";
  const currencyAmount = (value: number) => `${booking?.currency ?? "INR"} ${value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const feeValue = Number(cancelFee);
  const feeError = !cancelFee.trim() || !Number.isFinite(feeValue) || feeValue < 0 || Math.abs(feeValue * 100 - Math.round(feeValue * 100)) > 0.000001 || (cancelQuote !== null && feeValue > cancelQuote.totalAmount)
    ? "Enter a fee from 0 up to the total booking amount, with at most two decimal places."
    : "";
  const previewRefund = cancelQuote && !feeError ? Math.round(Math.max(0, cancelQuote.paidAmount - feeValue) * 100) / 100 : null;
  const bookingMoney = (value: number) => `${booking?.currency === "INR" ? "₹" : `${booking?.currency ?? "INR"} `}${value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const baseFare = Number(booking?.baseFare ?? 0);
  const totalDiscount = Number(booking?.discountAmount ?? 0);
  const tourDiscount = Math.min(totalDiscount, Number(booking?.tourDiscountAmount ?? 0));
  const paidAmount = (booking?.payments ?? []).reduce((sum, payment) => sum + Number(payment.amount), 0);
  const refundedAmount = (booking?.refunds ?? []).reduce((sum, refund) => sum + Number(refund.amount), 0);
  const fareRows = booking?.passengers.map((passenger) => {
    if (booking.trip.type === "TOUR") return {
      name: `${passenger.firstName} ${passenger.lastName}`.trim(),
      category: passenger.tourCategoryLabel ?? booking.tourCategoryLabel ?? "Tour package",
      fare: passenger.tourCategoryFare == null ? null : Number(passenger.tourCategoryFare),
    };
    const type = booking.trip.bus?.seatLayout?.seatDetails?.[passenger.seatName ?? ""]?.type;
    const berthType = type?.includes("UPPER") ? "UPPER" : type?.includes("LOWER") ? "LOWER" : null;
    const seatType = type?.includes("SLEEPER") ? "SLEEPER" : "SEATER";
    const prices = (booking.trip.prices ?? []).filter((price) => price.kind === "PRICE" && price.busType && price.seatType);
    const matches = prices.filter((price) => price.busType === booking.trip.bus?.climate && price.seatType === seatType);
    const category = matches.find((price) => price.berthType === berthType) ?? matches.find((price) => !price.berthType) ?? prices.find((price) => price.isDefault);
    return {
      name: `${passenger.firstName} ${passenger.lastName}`.trim(),
      category: `${passenger.seatName ?? "Seat"} · ${!type ? "Type unavailable" : type === "SLEEPER_UPPER" ? "Upper berth" : type === "SLEEPER_LOWER" ? "Lower berth" : type === "DOUBLE" ? "Double seat" : "Seater"}${booking.trip.bus?.climate ? ` · ${booking.trip.bus.climate === "NON_AC" ? "Non AC" : "AC"}` : ""}`,
      fare: type && category ? Number(category.amount) : null,
    };
  }) ?? [];
  const fareRowsMatchBooking = fareRows.length > 0 && fareRows.every((row) => row.fare !== null) && Math.abs(fareRows.reduce((sum, row) => sum + (row.fare ?? 0), 0) - baseFare) < 0.01;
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
  useEffect(() => {
    const dialog = detailDialog.current;
    if (!dialog) return;
    if (detailModal && !dialog.open) dialog.showModal();
    if (!detailModal && dialog.open) dialog.close();
  }, [detailModal]);
  async function openCancellation() {
    if (!booking || departurePassed || !can("finance:cancel")) return;
    setCancelLoading(true);
    setMethod("BANK_TRANSFER");
    setError("");
    setCancelError("");
    try {
      const quote = await getCancellationQuote(booking.id);
      setCancelQuote(quote);
      setCancelFee(quote.feeAmount.toFixed(2));
      setPolicyFeePercent(quote.feePercent);
      setCancelStep(1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to calculate cancellation details");
    } finally {
      setCancelLoading(false);
    }
  }
  async function continueCancellation() {
    if (!booking || feeError || cancelLoading) return;
    setCancelLoading(true);
    setCancelError("");
    try {
      const quote = await getCancellationQuote(booking.id, { mode: "FIXED", amount: feeValue });
      setCancelQuote(quote);
      setCancelStep(2);
    } catch (cause) {
      setCancelError(cause instanceof Error ? cause.message : "Unable to calculate the updated refund");
    } finally {
      setCancelLoading(false);
    }
  }
  async function finishCancellation() {
    if (!booking || !cancelQuote || feeError || saving) return;
    setSaving(true);
    setCancelError("");
    try {
      await cancelBookingFinance(booking.id, undefined, { mode: "FIXED", amount: feeValue }, {
        method,
        reference: reference.trim() || undefined,
      });
      const updated = await getBookingByPnr(pnr);
      setBooking(updated);
      setCancelStep(0);
      setCancelQuote(null);
      setCancelFee("");
      setReference("");
      router.refresh();
    } catch (cause) {
      setCancelError(cause instanceof Error ? cause.message : "Unable to cancel booking");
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
      description={ticketCancelled ? "Cancelled · This ticket is not valid for travel." : "Passenger ticket, journey details and booking status."}
      backHref={mode === "edit" ? href : "/dashboard/bookings"}
      backLabel={mode === "edit" ? "Back to details" : "Back to list"}
      eyebrow="Booking details"
      summary={
        booking
          ? [
              {
                label: "Total",
                value: <span className="booking-summary-content"><ReceiptText size={19} aria-hidden="true" /><strong>{bookingMoney(Number(booking.totalAmount))}</strong><small>View fare details</small></span>,
                onClick: () => setDetailModal("price"),
                className: "booking-summary-total",
              },
              { label: "Passengers", value: <span className="booking-summary-content"><UsersRound size={19} aria-hidden="true" /><strong>{booking.passengers.length}</strong><small>View passenger details</small></span>, onClick: () => setDetailModal("passengers"), className: "booking-summary-passengers" },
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
            {ticketCancelled ? (
              <button
                type="button"
                className="badge booking-status-cancelled"
                onClick={() => setDetailModal("cancellation")}
                title={t("View cancellation details")}
                aria-label={t("Cancelled booking. Click to view cancellation details.")}
              >
                <span>CANCELLED</span>
                <CircleHelp size={14} aria-hidden="true" />
              </button>
            ) : (
              <Badge>{booking.status}</Badge>
            )}
            {mode === "detail" && booking.status === "CONFIRMED" && can("finance:cancel") && (
              <Button type="button" variant="destructive" loading={cancelLoading} disabled={departurePassed} title={departurePassed ? t("Departure has passed; this booking can no longer be cancelled.") : undefined} onClick={() => void openCancellation()}>
                {t("Cancel booking")}
              </Button>
            )}
            {mode === "edit" && <EditRecordLink href={`${href}/edit`} />}
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShareOpen(true)}
              title="Share ticket via WhatsApp or copy details"
            >
              <Share2 size={16} />
              {t("Share")}
            </Button>
            <TicketExportMenu booking={booking} autoOpenOnConfirm={confirmed && mode === "detail"} />
          </>
        )
      }
    >
      {shareOpen && booking && (
        <BookingShareModal
          booking={booking}
          onClose={() => setShareOpen(false)}
        />
      )}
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
            {cancelError && <p className="booking-cancellation-error" role="alert">{cancelError}</p>}
            {cancelStep === 1 ? (
              <>
                <div className="booking-cancellation-alert"><AlertTriangle size={18} /><span>Canceling releases the seats and permanently changes this booking to cancelled.</span></div>
                <div className="booking-cancellation-breakdown">
                  <div><span>Total booking amount</span><strong>{currencyAmount(cancelQuote.totalAmount)}</strong></div>
                  <div><span>Amount paid</span><strong>{currencyAmount(cancelQuote.paidAmount)}</strong></div>
                  <div><span>Unpaid balance (not collected)</span><strong>{currencyAmount(cancelQuote.pendingPayment)}</strong></div>
                  <div className="booking-cancellation-fee-row"><label htmlFor="booking-cancellation-fee">Cancellation fee (default {policyFeePercent}%)</label><div className="booking-cancellation-fee-control"><span>{booking.currency}</span><input id="booking-cancellation-fee" type="number" inputMode="decimal" min="0" max={cancelQuote.totalAmount} step="0.01" value={cancelFee} onChange={(event) => { setCancelFee(event.target.value); setCancelError(""); }} aria-invalid={Boolean(feeError)} aria-describedby="booking-cancellation-fee-help" /></div></div>
                  <div className="refund-total"><span>Eligible refund</span><strong>{previewRefund === null ? "—" : currencyAmount(previewRefund)}</strong></div>
                </div>
                <p id="booking-cancellation-fee-help" className={feeError ? "booking-cancellation-fee-error" : "booking-cancellation-note"}>{feeError || "The agency policy sets the starting fee. Enter 0 for no fee or change the amount before continuing."}</p>
                <footer className="booking-cancellation-actions">
                  <Button type="button" variant="secondary" onClick={() => setCancelStep(0)}>{t("Keep booking")}</Button>
                  <Button type="button" loading={cancelLoading} disabled={Boolean(feeError)} onClick={() => void continueCancellation()}>{t("Continue to refund")} <ArrowRight size={16} /></Button>
                </footer>
              </>
            ) : (
              <>
                <div className="booking-cancellation-refund-amount"><span>Refund to record</span><strong>{currencyAmount(cancelQuote.eligibleRefund)}</strong><small>This exact amount will be added to the booking’s refund and finance records.</small></div>
                {cancelQuote.eligibleRefund > 0 ? (
                  <div className="booking-cancellation-fields">
                    <fieldset className="booking-cancellation-methods"><legend>{t("Transfer method")}</legend><div className="booking-cancellation-method-grid">{refundMethods.map((option) => <button key={option.id} type="button" className={`booking-cancellation-method${method === option.id ? " is-selected" : ""}`} aria-pressed={method === option.id} onClick={() => setMethod(option.id)}><span className={`booking-cancellation-method-icon booking-cancellation-method-icon-${option.id.toLowerCase()}`} aria-hidden="true">{option.icon ? <Image src={option.icon} alt="" width={30} height={30} /> : <Banknote size={26} strokeWidth={1.8} />}</span><span>{option.label}</span></button>)}</div></fieldset>
                    <label><span>{t("Transfer / transaction reference")} <small className="booking-cancellation-optional">(Optional)</small></span><input value={reference} onChange={(event) => setReference(event.target.value)} maxLength={200} placeholder={t("Enter reference if available")} /></label>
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
      <dialog ref={detailDialog} className="booking-detail-dialog" aria-labelledby="booking-detail-title" onCancel={(event) => { event.preventDefault(); setDetailModal(null); }} onClick={(event) => { if (event.target === event.currentTarget) setDetailModal(null); }}>
        {detailModal && booking && <div className="booking-detail-content">
          <header className="booking-detail-header">
            <div><span className="booking-detail-eyebrow">{detailModal === "price" ? "BOOKING FARE" : detailModal === "passengers" ? "TRAVELLERS" : "CANCELLATION RECORD"} · {booking.pnr}</span><h2 id="booking-detail-title">{detailModal === "price" ? "Pricing breakdown" : detailModal === "passengers" ? "Passenger details" : "Cancellation details"}</h2><p>{booking.trip.route.source} → {booking.trip.route.destination} · {new Date(booking.trip.travelDate).toLocaleDateString(locale, { timeZone: "UTC" })}</p></div>
            <button type="button" className="booking-detail-close" aria-label="Close details" onClick={() => setDetailModal(null)}><X size={19} /></button>
          </header>
          {detailModal === "cancellation" ? <BookingCancellationDetails booking={booking} locale={locale} formatMoney={bookingMoney} /> : detailModal === "price" ? <>
            <section className="booking-detail-section"><div className="booking-detail-section-heading"><h3>Fare by traveller</h3><span>{booking.passengers.length} {booking.passengers.length === 1 ? "passenger" : "passengers"}</span></div><div className="booking-detail-fare-list">{fareRows.map((row, index) => <div key={booking.passengers[index]?.id ?? index}><div><strong>{row.name}</strong><small>{row.category}</small></div><strong>{fareRowsMatchBooking && row.fare !== null ? bookingMoney(row.fare) : "Included in base fare"}</strong></div>)}</div>{booking.trip.type === "TRANSPORT" && <p className="booking-detail-help">Seat types reflect the current bus layout. Individual fares appear only when they match the saved base fare.</p>}</section>
            <section className="booking-detail-section"><h3>Fare calculation</h3><div className="booking-detail-totals"><div><span>Base fare</span><strong>{bookingMoney(baseFare)}</strong></div>{tourDiscount > 0 && <div><span>Tour package discounts</span><strong>−{bookingMoney(tourDiscount)}</strong></div>}{totalDiscount - tourDiscount > 0 && <div><span>{booking.trip.type === "TOUR" ? "Booking discount" : "Trip and booking discounts"}{booking.discountType && Number(booking.discountValue) > 0 ? <small>Selected {booking.discountType === "PERCENTAGE" ? `${booking.discountValue}%` : bookingMoney(Number(booking.discountValue))} discount</small> : null}</span><strong>−{bookingMoney(totalDiscount - tourDiscount)}</strong></div>}{totalDiscount === 0 && <div><span>Discounts</span><strong>{bookingMoney(0)}</strong></div>}<div><span>GST {Number(booking.taxRate) > 0 ? `(${Number(booking.taxRate)}%)` : "(not applied)"}</span><strong>{bookingMoney(Number(booking.taxAmount ?? 0))}</strong></div><div className="booking-detail-grand-total"><span>Total booking amount</span><strong>{bookingMoney(Number(booking.totalAmount))}</strong></div></div></section>
            <section className="booking-detail-section booking-detail-settlement"><h3>Payment status</h3><div className="booking-detail-totals"><div><span>Amount paid</span><strong>{bookingMoney(paidAmount)}</strong></div>{booking.status === "CANCELLED" ? <><div><span>Cancellation fee</span><strong>{bookingMoney(Number(booking.cancellationFee ?? 0))}</strong></div><div><span>Refunds recorded</span><strong>{bookingMoney(refundedAmount)}</strong></div></> : <div><span>Balance to collect</span><strong>{bookingMoney(Math.max(0, Number(booking.totalAmount) - paidAmount))}</strong></div>}</div></section>
          </> : <div className="booking-detail-passenger-list">{booking.passengers.map((passenger, index) => <section className="booking-detail-passenger" key={passenger.id ?? index}><header><span>{index + 1}</span><div><h3>{passenger.firstName} {passenger.lastName}</h3><p>{passenger.tourCategoryLabel ?? (passenger.seatName ? `Seat ${passenger.seatName}` : "Tour traveller")}</p></div></header><dl><div><dt>Age</dt><dd>{passenger.age}</dd></div><div><dt>Gender</dt><dd>{passenger.gender || "—"}</dd></div><div><dt>Phone</dt><dd>{passenger.phone || "—"}</dd></div><div><dt>Email</dt><dd>{passenger.email || "—"}</dd></div>{passenger.seatName && <div><dt>Seat</dt><dd>{passenger.seatName}</dd></div>}{passenger.tourCategoryLabel && <div><dt>Fare category</dt><dd>{passenger.tourCategoryLabel}</dd></div>}{passenger.tourCategoryFare != null && <div><dt>Category fare</dt><dd>{bookingMoney(Number(passenger.tourCategoryFare))}</dd></div>}{passenger.documentType && <div><dt>Document type</dt><dd>{passenger.documentType}</dd></div>}{passenger.documentReference && <div><dt>Document reference</dt><dd>{passenger.documentReference}</dd></div>}</dl></section>)}{(booking.boardingStop || booking.dropOffStop) && <section className="booking-detail-section"><h3>Journey stops</h3><div className="booking-detail-totals">{booking.boardingStop && <div><span>Boarding</span><strong>{booking.boardingStop.name}</strong></div>}{booking.dropOffStop && <div><span>Drop-off</span><strong>{booking.dropOffStop.name}</strong></div>}</div></section>}</div>}
          <footer className="booking-detail-footer"><Button type="button" variant="secondary" onClick={() => setDetailModal(null)}>Close</Button></footer>
        </div>}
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
