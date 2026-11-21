"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Ticket,
  Clock,
  Users,
  ArrowRight,
  ArrowUpRight,
  Eye,
  BarChart3,
  TrendingUp,
  Wallet,
  CheckCircle2,
  Bus,
  Compass,
  Calendar,
} from "lucide-react";
import { DataTable } from "../../ui/DataTable";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import {
  getCustomerBookings,
  getCustomerStats,
  type CustomerBooking,
  type CustomerStats,
} from "../auth/services/api-client";
import { useTranslations } from "../../i18n/LocaleProvider";
import "../../styles/record-ownership.css";
import "../../styles/customer-detail.css";

export function CustomerBookingsTab({ id }: { id: string }) {
  const t = useTranslations();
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
      void getCustomerBookings(id, { page, limit: 10, search, status, type, date })
        .then((result) => {
          if (active) {
            setRows(result.data);
            setMeta(result.meta);
            setError("");
          }
        })
        .catch((cause) => {
          if (active) setError(cause instanceof Error ? cause.message : "Unable to load bookings");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [id, page, search, status, type, date]);

  const confirmedCount = rows.filter((r) => r.status === "CONFIRMED").length;
  const cancelledCount = rows.filter((r) => r.status === "CANCELLED").length;

  return (
    <section aria-label="Customer bookings">
      {error && (
        <p className="state-message state-error" role="alert">
          {t(error)}
        </p>
      )}

      <div className="customer-bookings-header-ribbon">
        <div className="customer-bookings-header-stat">
          <Ticket size={16} className="text-red-600" />
          <span>
            {meta.total} {meta.total === 1 ? t("total booking") : t("total bookings")}
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs font-semibold">
          <span className="customer-legend-left">
            <span className="customer-legend-dot confirmed" />
            {confirmedCount} {t("confirmed")}
          </span>
          {cancelledCount > 0 && (
            <span className="customer-legend-left">
              <span className="customer-legend-dot cancelled" />
              {cancelledCount} {t("cancelled")}
            </span>
          )}
        </div>
      </div>

      <DataTable
        mobileCards
        compactCards
        className="ownership-table customer-booking-table"
        title="Customer bookings"
        data={rows}
        rowKey={(row) => row.id}
        loading={loading}
        emptyMessage="No bookings match these filters."
        searchValue={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        searchPlaceholder="Search PNR, route, trip or passenger"
        manualFiltering
        filters={[
          {
            id: "status",
            label: "Status",
            allLabel: "All statuses",
            value: status,
            onChange: (value) => {
              setStatus(value);
              setPage(1);
            },
            options: [
              { value: "CONFIRMED", label: "Confirmed" },
              { value: "CANCELLED", label: "Cancelled" },
            ],
          },
          {
            id: "type",
            label: "Trip type",
            allLabel: "All trip types",
            value: type,
            onChange: (value) => {
              setType(value);
              setPage(1);
            },
            options: [
              { value: "TRANSPORT", label: "Normal trip" },
              { value: "TOUR", label: "Tour package" },
            ],
          },
          {
            id: "date",
            label: "Travel date",
            type: "date",
            value: date,
            onChange: (value) => {
              setDate(value);
              setPage(1);
            },
          },
        ]}
        pagination={{
          page,
          pageSize: meta.limit,
          total: meta.total,
          totalPages: meta.totalPages,
          onPageChange: setPage,
        }}
        columns={[
          {
            id: "pnr",
            header: "Booking",
            render: (row) => (
              <div className="customer-booking-cell">
                <Link
                  className="customer-pnr-link"
                  href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                >
                  <Ticket size={13} />
                  <span>{row.pnr}</span>
                </Link>
                <small className="customer-booking-date">
                  <Clock size={11} />
                  {new Date(row.createdAt).toLocaleDateString()}
                </small>
              </div>
            ),
          },
          {
            id: "trip",
            header: "Trip · route · date",
            render: (row) => (
              <div className="customer-booking-cell">
                <div className="customer-route-line">
                  <span>{row.trip.route.source}</span>
                  <ArrowRight size={12} className="text-slate-400 shrink-0" />
                  <span>{row.trip.route.destination}</span>
                </div>
                <div className="customer-trip-meta">
                  <Link
                    className="text-link text-xs font-semibold"
                    href={`/dashboard/trips/${encodeURIComponent(row.trip.id)}`}
                  >
                    {row.trip.tripCode}
                  </Link>
                  <span className="text-slate-300">·</span>
                  <span className="text-xs text-slate-500">
                    {new Date(row.trip.travelDate).toLocaleDateString()}
                  </span>
                  <span className="customer-trip-type-tag">
                    {row.trip.type === "TOUR" ? t("Tour") : t("Transport")}
                  </span>
                </div>
              </div>
            ),
          },
          {
            id: "passengers",
            header: "Passengers",
            render: (row) => (
              <div className="customer-booking-cell">
                <span className="font-semibold text-xs text-slate-800 flex items-center gap-1.5">
                  <Users size={13} className="text-slate-400 shrink-0" />
                  {row.passengers.length} {row.passengers.length === 1 ? t("passenger") : t("passengers")}
                </span>
                {row.passengers.some((p) => p.seatName) && (
                  <small className="text-slate-500">
                    Seats: {row.passengers.map((p) => p.seatName).filter(Boolean).join(", ")}
                  </small>
                )}
              </div>
            ),
          },
          {
            id: "value",
            header: "Total amount",
            render: (row) => (
              <div className="customer-booking-cell">
                <strong className="customer-amount-pill">
                  {row.currency === "INR" || !row.currency ? "₹" : `${row.currency} `}
                  {Number(row.totalAmount).toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </strong>
              </div>
            ),
          },
          {
            id: "status",
            header: "Status",
            render: (row) => (
              <span className={`customer-booking-status ${row.status.toLowerCase()}`}>
                <span className="customer-status-dot" />
                {row.status === "CONFIRMED" ? t("Confirmed") : t("Cancelled")}
              </span>
            ),
          },
          {
            id: "ownership",
            header: "Branch · added by",
            render: (row) => (
              <RecordOwnershipCell branchNames={[row.branchName]} addedBy={row.addedBy} />
            ),
          },
          {
            id: "actions",
            header: "Actions",
            sortable: false,
            render: (row) => (
              <div className="table-actions">
                <Link
                  className="button button-secondary button-sm record-edit-link"
                  href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                >
                  <Eye size={13} />
                  <span>{t("View")}</span>
                </Link>
              </div>
            ),
          },
        ]}
      />
    </section>
  );
}

export function CustomerStatsTab({ id }: { id: string }) {
  const t = useTranslations();
  const [stats, setStats] = useState<CustomerStats | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void getCustomerStats(id)
      .then((result) => {
        if (active) {
          setStats(result);
          setError("");
        }
      })
      .catch((cause) => {
        if (active)
          setError(cause instanceof Error ? cause.message : "Unable to load customer stats");
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (error)
    return (
      <p className="state-message state-error" role="alert">
        {t(error)}
      </p>
    );

  if (!stats)
    return (
      <div className="customer-chart-empty">
        <Clock size={28} className="animate-spin text-slate-400" />
        <p>{t("Loading statistics…")}</p>
      </div>
    );

  const maxMonth = Math.max(1, ...stats.monthly.map((item) => item.bookings));
  const statusTotal = stats.status.confirmed + stats.status.cancelled;
  const statusMax = Math.max(1, statusTotal);
  const confirmationRate =
    stats.totalBookings > 0
      ? Math.round((stats.status.confirmed / stats.totalBookings) * 100)
      : 0;

  const totalTripTypes = stats.type.transport + stats.type.tour;
  const transportPercent =
    totalTripTypes > 0 ? Math.round((stats.type.transport / totalTripTypes) * 100) : 0;
  const tourPercent = totalTripTypes > 0 ? 100 - transportPercent : 0;

  return (
    <div className="customer-stats">
      {/* 4 KPI Cards */}
      <div className="customer-stats-kpi-grid">
        <div className="customer-stat-kpi-card">
          <div className="customer-stat-kpi-icon red">
            <Ticket size={22} />
          </div>
          <div className="customer-stat-kpi-copy">
            <span>{t("Total bookings")}</span>
            <strong>{stats.totalBookings}</strong>
            <small>
              {stats.status.confirmed} {t("confirmed")} · {stats.status.cancelled} {t("cancelled")}
            </small>
          </div>
        </div>

        <div className="customer-stat-kpi-card">
          <div className="customer-stat-kpi-icon emerald">
            <Wallet size={22} />
          </div>
          <div className="customer-stat-kpi-copy">
            <span>{t("Booking value")}</span>
            <strong>
              ₹{stats.totalValue.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </strong>
            <small>{t("Lifetime total spend")}</small>
          </div>
        </div>

        <div className="customer-stat-kpi-card">
          <div className="customer-stat-kpi-icon blue">
            <TrendingUp size={22} />
          </div>
          <div className="customer-stat-kpi-copy">
            <span>{t("Average booking")}</span>
            <strong>
              ₹{stats.averageValue.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </strong>
            <small>{t("Average per reservation")}</small>
          </div>
        </div>

        <div className="customer-stat-kpi-card">
          <div className="customer-stat-kpi-icon purple">
            <CheckCircle2 size={22} />
          </div>
          <div className="customer-stat-kpi-copy">
            <span>{t("Fulfillment rate")}</span>
            <strong>{confirmationRate}%</strong>
            <small>
              {stats.status.confirmed} of {stats.totalBookings} {t("fulfilled")}
            </small>
          </div>
        </div>
      </div>

      {/* Panels: Chart on Left, Breakdowns on Right */}
      <div className="customer-stats-panels">
        {/* Left: Monthly Trend Chart */}
        <section className="customer-stats-panel">
          <div className="customer-panel-header">
            <div>
              <h3>
                <BarChart3 size={17} className="text-brand" />
                <span>{t("Bookings over time")}</span>
              </h3>
              <p>{t("Monthly reservation frequency and volume")}</p>
            </div>
          </div>

          {stats.monthly.length ? (
            <div
              className="customer-chart-container"
              role="img"
              aria-label="Monthly booking distribution"
            >
              {stats.monthly.map((item) => (
                <div key={item.month} className="customer-month-bar-col">
                  <span className="customer-bar-count-chip">{item.bookings}</span>
                  <div className="customer-bar-track">
                    <div
                      className="customer-bar-fill"
                      style={{
                        height: `${Math.max(8, (item.bookings / maxMonth) * 100)}%`,
                      }}
                      title={`${item.month}: ${item.bookings} ${item.bookings === 1 ? "booking" : "bookings"}`}
                    />
                  </div>
                  <span className="customer-bar-month-label">{item.month}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="customer-chart-empty">
              <Calendar size={32} />
              <p>{t("No monthly bookings recorded yet.")}</p>
            </div>
          )}
        </section>

        {/* Right: Booking Status & Trip Type Breakdowns */}
        <section className="customer-stats-panel">
          <div className="customer-breakdowns">
            {/* Status Breakdown */}
            <div className="customer-breakdown-card">
              <div className="customer-breakdown-title">
                <CheckCircle2 size={16} className="text-emerald-600" />
                <span>{t("Booking status")}</span>
              </div>
              <div className="customer-segmented-track">
                <div
                  className="customer-segment confirmed"
                  style={{ width: `${(stats.status.confirmed / statusMax) * 100}%` }}
                />
                <div
                  className="customer-segment cancelled"
                  style={{ width: `${(stats.status.cancelled / statusMax) * 100}%` }}
                />
              </div>
              <div className="customer-breakdown-legend">
                <div className="customer-legend-item">
                  <div className="customer-legend-left">
                    <span className="customer-legend-dot confirmed" />
                    <span>{t("Confirmed")}</span>
                  </div>
                  <div className="customer-legend-right">
                    <strong>{stats.status.confirmed}</strong>
                    <span className="customer-legend-percent">
                      {statusTotal > 0
                        ? `${Math.round((stats.status.confirmed / statusTotal) * 100)}%`
                        : "0%"}
                    </span>
                  </div>
                </div>

                <div className="customer-legend-item">
                  <div className="customer-legend-left">
                    <span className="customer-legend-dot cancelled" />
                    <span>{t("Cancelled")}</span>
                  </div>
                  <div className="customer-legend-right">
                    <strong>{stats.status.cancelled}</strong>
                    <span className="customer-legend-percent">
                      {statusTotal > 0
                        ? `${Math.round((stats.status.cancelled / statusTotal) * 100)}%`
                        : "0%"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Trip Types Breakdown */}
            <div className="customer-breakdown-card">
              <div className="customer-breakdown-title">
                <Compass size={16} className="text-blue-600" />
                <span>{t("Trip types")}</span>
              </div>
              <div className="customer-segmented-track">
                <div
                  className="customer-segment transport"
                  style={{ width: `${totalTripTypes > 0 ? transportPercent : 50}%` }}
                />
                <div
                  className="customer-segment tour"
                  style={{ width: `${totalTripTypes > 0 ? tourPercent : 50}%` }}
                />
              </div>
              <div className="customer-breakdown-legend">
                <div className="customer-legend-item">
                  <div className="customer-legend-left">
                    <Bus size={13} />
                    <span>{t("Normal trips")}</span>
                  </div>
                  <div className="customer-legend-right">
                    <strong>{stats.type.transport}</strong>
                    <span className="customer-legend-percent">{transportPercent}%</span>
                  </div>
                </div>

                <div className="customer-legend-item">
                  <div className="customer-legend-left">
                    <Compass size={13} />
                    <span>{t("Tour packages")}</span>
                  </div>
                  <div className="customer-legend-right">
                    <strong>{stats.type.tour}</strong>
                    <span className="customer-legend-percent">{tourPercent}%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
