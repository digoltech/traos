"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { DataTable } from "../../ui/DataTable";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import { getCustomerBookings, getCustomerStats, type CustomerBooking, type CustomerStats } from "../auth/services/api-client";
import "../../styles/record-ownership.css";
import "../../styles/customer-detail.css";

export function CustomerBookingsTab({ id }: { id: string }) {
  const [rows, setRows] = useState<CustomerBooking[]>([]);
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [date, setDate] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void getCustomerBookings(id, { page, limit: 10, search, status, type, date }).then((result) => {
        if (active) { setRows(result.data); setMeta(result.meta); setError(""); }
      }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load bookings"); })
        .finally(() => { if (active) setLoading(false); });
    }, 180);
    return () => { active = false; window.clearTimeout(timer); };
  }, [id, page, search, status, type, date]);
  return <section aria-label="Customer bookings">
    {error && <p className="state-message state-error" role="alert">{error}</p>}
    <DataTable mobileCards compactCards className="ownership-table customer-booking-table" title="Customer bookings"
      data={rows} rowKey={(row) => row.id} loading={loading} emptyMessage="No bookings match these filters."
      searchValue={search} onSearchChange={(value) => { setSearch(value); setPage(1); }}
      searchPlaceholder="Search PNR, route, trip or passenger"
      manualFiltering
      filters={[
        { id: "status", label: "Status", allLabel: "All statuses", value: status, onChange: (value) => { setStatus(value); setPage(1); }, options: [{ value: "CONFIRMED", label: "Confirmed" }, { value: "CANCELLED", label: "Cancelled" }] },
        { id: "type", label: "Trip type", allLabel: "All trip types", value: type, onChange: (value) => { setType(value); setPage(1); }, options: [{ value: "TRANSPORT", label: "Normal trip" }, { value: "TOUR", label: "Tour package" }] },
        { id: "date", label: "Travel date", type: "date", value: date, onChange: (value) => { setDate(value); setPage(1); } },
      ]}
      pagination={{ page, pageSize: meta.limit, total: meta.total, totalPages: meta.totalPages, onPageChange: setPage }}
      columns={[
        { id: "pnr", header: "Booking", render: (row) => <div className="customer-booking-cell"><Link className="text-link" href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}>{row.pnr}</Link><small>{new Date(row.createdAt).toLocaleDateString()}</small></div> },
        { id: "trip", header: "Trip · route · date", render: (row) => <div className="customer-booking-cell"><Link className="text-link" href={`/dashboard/trips/${encodeURIComponent(row.trip.id)}`}>{row.trip.tripCode}</Link><span>{row.trip.route.source} → {row.trip.route.destination}</span><small>{new Date(row.trip.travelDate).toLocaleDateString()} · {row.trip.type === "TOUR" ? "Tour package" : "Normal trip"}</small></div> },
        { id: "value", header: "Passengers · total", render: (row) => <div className="customer-booking-cell"><strong>{row.passengers.length} passengers</strong><span>{row.currency} {Number(row.totalAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span></div> },
        { id: "status", header: "Status", render: (row) => <span className={`customer-booking-status ${row.status.toLowerCase()}`}>{row.status}</span> },
        { id: "ownership", header: "Branch · added by", render: (row) => <RecordOwnershipCell branchNames={[row.branchName]} addedBy={row.addedBy} /> },
      ]} />
  </section>;
}

export function CustomerStatsTab({ id }: { id: string }) {
  const [stats, setStats] = useState<CustomerStats | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void getCustomerStats(id).then((result) => { if (active) { setStats(result); setError(""); } })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load customer stats"); });
    return () => { active = false; };
  }, [id]);
  if (error) return <p className="state-message state-error" role="alert">{error}</p>;
  if (!stats) return <p className="customer-stats-empty">Loading statistics…</p>;
  const maxMonth = Math.max(1, ...stats.monthly.map((item) => item.bookings));
  const statusMax = Math.max(1, stats.status.confirmed + stats.status.cancelled);
  return <div className="customer-stats">
    <div className="customer-stats-cards">
      <div><span>Total bookings</span><strong>{stats.totalBookings}</strong></div>
      <div><span>Booking value</span><strong>₹{stats.totalValue.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong></div>
      <div><span>Average booking</span><strong>₹{stats.averageValue.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong></div>
    </div>
    <div className="customer-stats-panels">
      <section><h3>Bookings over time</h3>{stats.monthly.length ? <div className="customer-month-bars" role="img" aria-label="Monthly booking counts">{stats.monthly.map((item) => <div key={item.month}><span>{item.bookings}</span><div className="customer-month-bar" style={{ height: `${Math.max(6, item.bookings / maxMonth * 100)}%` }} /><small>{item.month}</small></div>)}</div> : <p>No bookings yet.</p>}</section>
      <section><h3>Booking status</h3><div className="customer-stat-bars"><div><span>Confirmed <strong>{stats.status.confirmed}</strong></span><div><i style={{ width: `${stats.status.confirmed / statusMax * 100}%` }} /></div></div><div><span>Cancelled <strong>{stats.status.cancelled}</strong></span><div><i className="cancelled" style={{ width: `${stats.status.cancelled / statusMax * 100}%` }} /></div></div></div><h3>Trip types</h3><p>{stats.type.transport} normal trips · {stats.type.tour} tour packages</p></section>
    </div>
  </div>;
}
