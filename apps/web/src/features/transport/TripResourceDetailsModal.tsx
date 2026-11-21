"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import {
  busPhotoUrl,
  getBranch,
  getBranchesPage,
  getBusById,
  getDriver,
  type Branch,
  type Bus,
  type Driver,
  type Trip,
} from "../auth/services/api-client";
import { fetchAllPages } from "../../ui/fetch-all-pages";

type Kind = "bus" | "driver" | "branch";
type BranchDetails = Branch & Partial<Awaited<ReturnType<typeof getBranch>>> & {
  users?: { id: string; firstName: string; lastName: string }[];
};
type Detail = Bus | Driver | BranchDetails | Trip["branch"];
type Field = { label: string; value: string | number | null | undefined };

function Fields({ fields }: { fields: Field[] }) {
  return <dl className="trip-resource-detail-fields">{fields.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value === null || value === undefined || value === "" ? "—" : value}</dd></div>)}</dl>;
}

function formatted(value?: string | null) {
  return value?.replaceAll("_", " ") ?? "—";
}

export function TripResourceDetailsModal({ kind, trip, locale, onClose }: {
  kind: Kind;
  trip: Trip;
  locale: string;
  onClose: () => void;
}) {
  const initial = kind === "bus" ? trip.bus : kind === "driver" ? trip.driver : trip.branch;
  const [detail, setDetail] = useState<Detail | null>(initial);
  const [loading, setLoading] = useState(Boolean(initial));
  const [error, setError] = useState("");
  const [assignedBranches, setAssignedBranches] = useState<{ id: string; name: string }[]>([trip.branch]);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("keydown", escape); previous?.focus(); };
  }, [onClose]);

  useEffect(() => {
    if (!initial) return;
    let active = true;
    const request = kind === "bus" ? getBusById(initial.id) : kind === "driver" ? getDriver(initial.id) : getBranch(initial.id);
    void request.then((record) => { if (active) setDetail(record); }).catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : "Unable to load the latest details.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [kind, initial]);

  useEffect(() => {
    if (kind !== "branch" || !trip.branch.agencyId || !trip.branchIds?.length) return;
    let active = true;
    void fetchAllPages((page) => getBranchesPage(trip.branch.agencyId!, page)).then((rows) => {
      if (active) setAssignedBranches(rows.filter((row) => trip.branchIds?.includes(row.id)).map((row) => ({ id: row.id, name: row.name ?? "Unnamed branch" })));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [kind, trip.branch.agencyId, trip.branchIds]);

  const bus = kind === "bus" ? detail as Bus | null : null;
  const driver = kind === "driver" ? detail as Driver | null : null;
  const branch = kind === "branch" ? detail as BranchDetails | null : null;
  const title = bus?.busNumber ?? (driver ? `${driver.firstName} ${driver.lastName}` : branch?.name ?? (kind === "bus" ? "Bus" : "Driver"));
  const href = bus ? `/dashboard/buses/${bus.id}` : driver ? `/dashboard/drivers/${driver.id}` : branch ? `/dashboard/branches/${branch.id}` : "";

  return <div className="trip-resource-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="trip-resource-modal trip-resource-details-modal" role="dialog" aria-modal="true" aria-labelledby="trip-resource-modal-title" aria-busy={loading}>
      <button ref={closeRef} className="trip-resource-modal-close" type="button" onClick={onClose} aria-label="Close details"><X size={19} /></button>
      <span className="eyebrow">{kind} details</span>
      <h2 id="trip-resource-modal-title">{title}</h2>
      {loading && <p className="trip-resource-loading">Loading complete details…</p>}
      {error && <p className="state-message state-error" role="alert">{error}</p>}
      {!detail && <p>No {kind} has been assigned to this {trip.type === "TOUR" ? "tour package" : "normal trip"}.</p>}
      {bus && <div className="trip-resource-detail-sections">
        <section><h3>Vehicle</h3><Fields fields={[
          { label: "Bus number", value: bus.busNumber },
          { label: "Registration number", value: bus.registrationNumber },
          { label: "Status", value: formatted(bus.status) },
          { label: "Bus type", value: formatted(bus.busType) },
          { label: "Climate", value: formatted(bus.climate) },
          { label: "Total seats", value: bus.totalSeats },
          { label: "Operator", value: bus.operator?.name ?? bus.operatorName },
          { label: "Branch", value: bus.branch?.name ?? trip.branch.name },
          { label: "Manufacturer", value: bus.make },
          { label: "Model", value: bus.model },
          { label: "Year", value: bus.year },
          { label: "Color", value: bus.color },
        ]} /></section>
        <section><h3>Features</h3><Fields fields={[{ label: "Amenities", value: bus.amenities?.join(", ") }, { label: "Description", value: bus.description }]} /></section>
        {bus.seatLayout?.seatDetails && <section><h3>Seat layout</h3><div className="trip-resource-seat-list">{Object.entries(bus.seatLayout.seatDetails).map(([seat, details]) => <span key={seat}><strong>{seat}</strong>{details.type ? ` · ${formatted(details.type)}` : ""}{details.restriction ? ` · ${formatted(details.restriction)}` : ""}</span>)}</div></section>}
        {!!bus.photos?.length && <section><h3>Photos</h3><div className="trip-resource-photo-grid">{bus.photos.map((photo, index) => <a key={`${photo}-${index}`} href={busPhotoUrl(photo)} target="_blank" rel="noreferrer"><img src={busPhotoUrl(photo)} alt={`${bus.busNumber} photo ${index + 1}`} /></a>)}</div></section>}
      </div>}
      {driver && <div className="trip-resource-detail-sections"><section><h3>Driver</h3><Fields fields={[
        { label: "Name", value: `${driver.firstName} ${driver.lastName}` },
        { label: "Status", value: formatted(driver.status) },
        { label: "Phone", value: driver.phone },
        { label: "Email", value: driver.email },
        { label: "License number", value: driver.licenseNumber },
        { label: "License expiry", value: driver.licenseExpiryDate ? new Date(driver.licenseExpiryDate).toLocaleDateString(locale, { timeZone: "UTC" }) : null },
        { label: "Branch", value: driver.branch?.name ?? trip.branch.name },
      ]} /></section></div>}
      {branch && <div className="trip-resource-detail-sections"><section><h3>Assigned branches</h3><div className="trip-resource-seat-list">{assignedBranches.map((item) => <span key={item.id}>{item.name}{item.id === trip.branch.id ? " · Primary" : ""}</span>)}</div></section><section><h3>Primary branch details</h3><Fields fields={[
        { label: "Name", value: branch.name }, { label: "Code", value: branch.code },
        { label: "Status", value: formatted(branch.status) }, { label: "Agency", value: branch.agency?.name },
        { label: "Contact email", value: branch.email }, { label: "Phone", value: branch.phone },
        { label: "Address", value: branch.address }, { label: "City", value: branch.city },
        { label: "State", value: branch.state }, { label: "Country", value: branch.country },
        { label: "Team members", value: branch._count?.users },
        { label: "Branch admin", value: branch.users?.map((member) => `${member.firstName} ${member.lastName}`).join(", ") },
      ]} /></section></div>}
      {href && <Link className="trip-resource-modal-link" href={href} onClick={onClose}>Open full record <ArrowRight size={16} /></Link>}
    </section>
  </div>;
}
