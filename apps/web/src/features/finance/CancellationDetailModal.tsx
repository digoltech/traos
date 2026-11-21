"use client";

import { useRef, type ReactNode } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { useModalFocus } from "../../ui/useModalFocus";
import { getFormattingLocale } from "../../i18n/format-client";
import type { getCancellationActivity, getCancellationRequests, CancellationPassenger } from "../auth/services/api-client";
import "../../styles/cancellation-detail-modal.css";

type Request = Awaited<ReturnType<typeof getCancellationRequests>>[number];
type Activity = Awaited<ReturnType<typeof getCancellationActivity>>[number];
export type CancellationDetail = { kind: "request"; row: Request } | { kind: "activity"; row: Activity };

function dateTime(value?: string | null) {
  return value ? new Date(value).toLocaleString(getFormattingLocale()) : "—";
}
function travelDate(value?: string | null) {
  return value ? new Date(value).toLocaleDateString(getFormattingLocale(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "—";
}
function money(value: number | string | null | undefined, currency: string) {
  if (value == null) return "—";
  return new Intl.NumberFormat(getFormattingLocale(), { style: "currency", currency: currency || "INR" }).format(Number(value ?? 0));
}
function DetailField({ label, value }: { label: string; value: ReactNode }) {
  return <div className="cancellation-detail-field"><dt>{label}</dt><dd>{value || "—"}</dd></div>;
}
function PassengerList({ passengers }: { passengers: CancellationPassenger[] }) {
  return passengers.length ? <div className="cancellation-detail-passengers">{passengers.map((passenger, index) =>
    <div key={passenger.id || index} className="cancellation-detail-passenger">
      <strong>{passenger.firstName} {passenger.lastName}</strong>
      <span>{[passenger.seatName ? `Seat ${passenger.seatName}` : null, passenger.age ? `Age ${passenger.age}` : null, passenger.gender].filter(Boolean).join(" · ")}</span>
      <small>{[passenger.phone, passenger.email].filter(Boolean).join(" · ") || "Contact not recorded"}</small>
    </div>,
  )}</div> : <p>No passenger details recorded.</p>;
}

export function CancellationDetailModal({ detail, onClose }: { detail: CancellationDetail; onClose: () => void }) {
  const dialogRef = useRef<HTMLElement>(null);
  useModalFocus(true, dialogRef, onClose);
  const request = detail.kind === "request" ? detail.row : null;
  const activity = detail.kind === "activity" ? detail.row : null;
  const booking = request?.booking;
  const trip = request?.booking.trip ?? activity?.trip;
  const passengers = request?.booking.passengers ?? activity?.passengers ?? [];
  const pnr = request?.booking.pnr ?? activity?.pnr ?? "";
  const currency = request?.booking.currency ?? activity?.currency ?? "INR";
  const branch = request?.branchName ?? activity?.branchName ?? "—";
  const boardingStop = booking?.boardingStop ?? activity?.boardingStop;
  const dropOffStop = booking?.dropOffStop ?? activity?.dropOffStop;
  const heading = request ? "Cancellation request" : activity?.type === "REFUND" ? "Recorded refund" : "Recorded cancellation";
  return <div className="cancellation-detail-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="cancellation-detail-modal" role="dialog" aria-modal="true" aria-labelledby="cancellation-detail-title" ref={dialogRef} tabIndex={-1}>
      <header className="cancellation-detail-header">
        <div><span className="cancellation-detail-eyebrow">FINANCE RECORD</span><h2 id="cancellation-detail-title">{heading}</h2><p>PNR {pnr}</p></div>
        <button type="button" className="cancellation-detail-close" aria-label="Close details" onClick={onClose}><X size={20} /></button>
      </header>
      <div className="cancellation-detail-body">
        <section>
          <h3>What happened</h3>
          <dl className="cancellation-detail-grid">
            <DetailField label="Status" value={request ? request.status : activity?.type === "REFUND" ? "Refund recorded" : "Booking cancelled"} />
            <DetailField label={request ? "Requested at" : activity?.type === "REFUND" ? "Refund recorded at" : "Cancelled at"} value={dateTime(request?.createdAt ?? activity?.date)} />
            <DetailField label={request ? "Requested by" : "Recorded by"} value={request?.requestedByName ?? activity?.recordedByName} />
            {activity && <DetailField label="How" value={activity.type === "REFUND" ? `Refund via ${activity.method?.replaceAll("_", " ") ?? "method not recorded"}` : activity.request ? "Cancellation request approved" : "Direct booking cancellation"} />}
            <DetailField label="Reason" value={request?.reason ?? activity?.reason ?? activity?.request?.reason ?? activity?.cancellation?.reason ?? "No reason provided"} />
            {activity?.request && <>
              <DetailField label="Original request" value={`${dateTime(activity.request.createdAt)} · ${activity.request.status}`} />
              <DetailField label="Requested by" value={activity.requestedByName} />
              <DetailField label="Reviewed by" value={activity.reviewedByName} />
              <DetailField label="Review note" value={activity.request.reviewNote} />
            </>}
          </dl>
        </section>
        <section>
          <h3>Booking and trip</h3>
          <dl className="cancellation-detail-grid">
            <DetailField label="Booking number" value={<Link href={`/dashboard/bookings/${encodeURIComponent(pnr)}`}>{pnr}</Link>} />
            <DetailField label="Customer / lead passenger" value={passengers[0] ? `${passengers[0].firstName} ${passengers[0].lastName} · ${passengers[0].phone}` : "—"} />
            <DetailField label="Booking status" value={booking?.status ?? activity?.bookingStatus} />
            <DetailField label="Booked at" value={dateTime(booking?.createdAt ?? activity?.bookingCreatedAt)} />
            <DetailField label="Booked by" value={request?.bookedByName ?? activity?.bookedByName} />
            <DetailField label="Branch" value={branch} />
            <DetailField label="Trip number" value={trip ? <Link href={`/dashboard/trips/${encodeURIComponent(trip.id)}`}>{trip.tripCode}</Link> : "—"} />
            <DetailField label="Route" value={trip ? `${trip.route.source} → ${trip.route.destination}` : "—"} />
            <DetailField label="Boarding stop" value={boardingStop ? [boardingStop.name, boardingStop.city].filter(Boolean).join(" · ") : "—"} />
            <DetailField label="Drop-off stop" value={dropOffStop ? [dropOffStop.name, dropOffStop.city].filter(Boolean).join(" · ") : "—"} />
            <DetailField label="Travel date" value={travelDate(trip?.travelDate)} />
            <DetailField label="Trip type" value={trip?.type === "TOUR" ? "Tour package" : "Normal trip"} />
            <DetailField label="Booking total" value={money(booking?.totalAmount ?? activity?.bookingTotal, currency)} />
          </dl>
        </section>
        <section>
          <h3>Customer and passengers</h3>
          <PassengerList passengers={passengers} />
        </section>
        {activity && <section>
          <h3>{activity.type === "REFUND" ? "Refund details" : "Cancellation amounts"}</h3>
          <dl className="cancellation-detail-grid">
            <DetailField label="Cancellation fee" value={money(activity.cancellation?.feeAmount ?? activity.feeAmount, currency)} />
            <DetailField label="Refund eligible" value={money(activity.cancellation?.eligibleRefund ?? activity.eligibleRefund, currency)} />
            {activity.type === "REFUND" && <>
              <DetailField label="Refund recorded" value={money(activity.amount, currency)} />
              <DetailField label="Method" value={activity.method?.replaceAll("_", " ")} />
              <DetailField label="Reference" value={activity.reference} />
            </>}
          </dl>
        </section>}
      </div>
      <footer className="cancellation-detail-footer">
        <Link className="button button-secondary" href={`/dashboard/bookings/${encodeURIComponent(pnr)}`}>Open booking</Link>
        {request && <Link className="button button-secondary" href={`/dashboard/cancellations/${encodeURIComponent(request.id)}/edit`}>Review request</Link>}
        <button type="button" className="button button-primary" onClick={onClose}>Close</button>
      </footer>
    </section>
  </div>;
}
