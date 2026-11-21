"use client";

import { useEffect, useState, useMemo } from "react";
import {
  Users,
  Ticket,
  CircleDollarSign,
  TrendingUp,
  Ban,
  Activity,
  MapPin,
  CalendarDays,
  LoaderCircle,
} from "lucide-react";
import { formatDecimal, useFormattingLocale } from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";
import { Card } from "../../ui/Card";
import { fetchAllPages } from "../../ui/fetch-all-pages";
import {
  type BookingRecord,
  type Trip,
  getBookings,
} from "../auth/services/api-client";
import "../../styles/trip-stats.css";

export function TripStatsTab({ trip }: { trip: Trip }) {
  const locale = useFormattingLocale();
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function fetchTripBookings() {
      setLoading(true);
      setError("");
      try {
        const all = await fetchAllPages((page) =>
          getBookings({
            tripId: trip.id,
            page: String(page),
            limit: "100",
          }),
        );
        if (!cancelled) {
          setBookings(all);
        }
      } catch (cause) {
        if (!cancelled) {
          setError(
            cause instanceof Error ? cause.message : "Unable to load trip statistics",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void fetchTripBookings();
    return () => {
      cancelled = true;
    };
  }, [trip.id]);

  // Calculations
  const stats = useMemo(() => {
    const totalBookings = bookings.length;
    const confirmedBookings = bookings.filter((b) => b.status === "CONFIRMED");
    const cancelledBookings = bookings.filter((b) => b.status === "CANCELLED");

    const confirmedPassengers = confirmedBookings.reduce(
      (sum, b) => sum + b.passengers.length,
      0,
    );
    const cancelledPassengers = cancelledBookings.reduce(
      (sum, b) => sum + b.passengers.length,
      0,
    );

    // Capacity calculation
    const capacity = trip.capacity ?? trip.bus?.totalSeats ?? null;
    const occupancyRate = capacity
      ? Math.min(100, Math.round((confirmedPassengers / capacity) * 100))
      : null;

    // Revenue calculations
    const grossRevenue = confirmedBookings.reduce(
      (sum, b) => sum + Number(b.totalAmount || 0),
      0,
    );
    const grossBaseFare = confirmedBookings.reduce(
      (sum, b) => sum + Number(b.baseFare || 0),
      0,
    );
    const totalTax = confirmedBookings.reduce(
      (sum, b) => sum + Number(b.taxAmount || 0),
      0,
    );
    const totalDiscounts = confirmedBookings.reduce(
      (sum, b) => sum + Number(b.discountAmount || 0) + Number(b.tourDiscountAmount || 0),
      0,
    );
    const cancellationFees = cancelledBookings.reduce(
      (sum, b) => sum + Number(b.cancellationFee || 0),
      0,
    );
    const refundedOrLost = cancelledBookings.reduce(
      (sum, b) => sum + Math.max(0, Number(b.totalAmount || 0) - Number(b.cancellationFee || 0)),
      0,
    );
    const netRevenue = grossRevenue + cancellationFees;

    // Boarding stops breakdown
    const stopCounts: Record<string, number> = {};
    for (const b of confirmedBookings) {
      const stopName = b.boardingStop?.name || trip.route.source;
      stopCounts[stopName] = (stopCounts[stopName] || 0) + b.passengers.length;
    }
    const stopsList = Object.entries(stopCounts).map(([name, count]) => ({
      name,
      count,
    }));
    stopsList.sort((a, b) => b.count - a.count);

    // Booking timeline trend (group confirmed bookings by created date)
    const dateMap: Record<string, number> = {};
    for (const b of confirmedBookings) {
      const dateKey = b.createdAt ? b.createdAt.slice(0, 10) : trip.travelDate.slice(0, 10);
      dateMap[dateKey] = (dateMap[dateKey] || 0) + b.passengers.length;
    }
    const sortedDates = Object.keys(dateMap).sort();
    let cumulative = 0;
    const timeline = sortedDates.map((d) => {
      cumulative += dateMap[d];
      return { date: d, count: dateMap[d], cumulative };
    });

    return {
      totalBookings,
      confirmedBookings: confirmedBookings.length,
      cancelledBookings: cancelledBookings.length,
      confirmedPassengers,
      cancelledPassengers,
      capacity,
      occupancyRate,
      grossRevenue,
      grossBaseFare,
      totalTax,
      totalDiscounts,
      cancellationFees,
      refundedOrLost,
      netRevenue,
      stopsList,
      timeline,
    };
  }, [bookings, trip]);

  if (loading) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "4rem 1rem",
          gap: "0.75rem",
          color: "var(--muted, #64748b)",
        }}
      >
        <LoaderCircle size={22} className="spin" />
        <span>Loading trip statistics…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="state-message state-error" role="alert">
        {error}
      </div>
    );
  }

  // Calculate coordinates for timeline SVG
  const chartWidth = 600;
  const chartHeight = 160;
  const paddingX = 40;
  const paddingY = 24;

  const { points, pointsString, areaString } = useMemo(() => {
    if (!stats.timeline.length) {
      return { points: [], pointsString: "", areaString: "", maxVal: 1 };
    }
    const maxVal = Math.max(1, ...stats.timeline.map((t) => t.cumulative));
    const pts = stats.timeline.map((item, index) => {
      const x =
        stats.timeline.length <= 1
          ? chartWidth / 2
          : paddingX +
            index * ((chartWidth - 2 * paddingX) / (stats.timeline.length - 1));
      const y =
        chartHeight -
        paddingY -
        (item.cumulative / maxVal) * (chartHeight - 2 * paddingY);
      return { x, y, date: item.date, cumulative: item.cumulative };
    });
    const pStr = pts.map((p) => `${p.x},${p.y}`).join(" ");
    const aStr =
      pts.length > 0
        ? `${pts[0].x},${chartHeight - paddingY} ${pStr} ${pts[pts.length - 1].x},${chartHeight - paddingY}`
        : "";
    return { points: pts, pointsString: pStr, areaString: aStr, maxVal };
  }, [stats.timeline]);

  return (
    <div className="trip-stats-container">
      {/* Top KPI Cards */}
      <div className="trip-stats-kpi-grid">
        <div className="trip-stats-kpi-card">
          <div className="trip-stats-kpi-top">
            <span className="trip-stats-kpi-label">
              <Translate text="Total bookings" />
            </span>
            <span className="trip-stats-kpi-icon brand">
              <Ticket size={17} />
            </span>
          </div>
          <div className="trip-stats-kpi-value">{stats.totalBookings}</div>
          <div className="trip-stats-kpi-subtext">
            <span>
              {stats.confirmedBookings} confirmed · {stats.cancelledBookings} cancelled
            </span>
          </div>
        </div>

        <div className="trip-stats-kpi-card">
          <div className="trip-stats-kpi-top">
            <span className="trip-stats-kpi-label">
              <Translate text="Occupancy rate" />
            </span>
            <span className="trip-stats-kpi-icon brand">
              <Users size={17} />
            </span>
          </div>
          <div className="trip-stats-kpi-value">
            {stats.occupancyRate !== null
              ? `${stats.occupancyRate}%`
              : `${stats.confirmedPassengers} pax`}
          </div>
          <div className="trip-stats-kpi-subtext">
            <span>
              {stats.capacity
                ? `${stats.confirmedPassengers} / ${stats.capacity} seats booked`
                : "No fixed capacity limit"}
            </span>
          </div>
        </div>

        <div className="trip-stats-kpi-card">
          <div className="trip-stats-kpi-top">
            <span className="trip-stats-kpi-label">
              <Translate text="Gross revenue" />
            </span>
            <span className="trip-stats-kpi-icon success">
              <CircleDollarSign size={17} />
            </span>
          </div>
          <div className="trip-stats-kpi-value">
            ₹{formatDecimal(stats.grossRevenue)}
          </div>
          <div className="trip-stats-kpi-subtext">
            <span>Confirmed fare value</span>
          </div>
        </div>

        <div className="trip-stats-kpi-card">
          <div className="trip-stats-kpi-top">
            <span className="trip-stats-kpi-label">
              <Translate text="Net revenue" />
            </span>
            <span className="trip-stats-kpi-icon success">
              <TrendingUp size={17} />
            </span>
          </div>
          <div className="trip-stats-kpi-value">
            ₹{formatDecimal(stats.netRevenue)}
          </div>
          <div className="trip-stats-kpi-subtext">
            <span>Includes ₹{formatDecimal(stats.cancellationFees)} cancel fees</span>
          </div>
        </div>

        <div className="trip-stats-kpi-card">
          <div className="trip-stats-kpi-top">
            <span className="trip-stats-kpi-label">
              <Translate text="Cancellations" />
            </span>
            <span className="trip-stats-kpi-icon danger">
              <Ban size={17} />
            </span>
          </div>
          <div className="trip-stats-kpi-value">{stats.cancelledBookings}</div>
          <div className="trip-stats-kpi-subtext">
            <span>₹{formatDecimal(stats.refundedOrLost)} refunded / uncollected</span>
          </div>
        </div>
      </div>

      {/* Visual Charts Grid */}
      <div className="trip-stats-charts-grid">
        {/* Occupancy & Seat Status */}
        <div className="trip-stats-panel">
          <div className="trip-stats-panel-header">
            <div>
              <h3 className="trip-stats-panel-title">
                <Translate text="Occupancy & Capacity" />
              </h3>
              <p className="trip-stats-panel-desc">
                <Translate text="Confirmed passenger seats vs total vehicle capacity." />
              </p>
            </div>
            <span className="trip-stats-kpi-icon brand">
              <Users size={17} />
            </span>
          </div>

          <div className="trip-occupancy-bar-wrap">
            <div className="trip-occupancy-progress">
              <div
                className="trip-occupancy-fill"
                style={{
                  width: `${stats.occupancyRate ?? (stats.confirmedPassengers > 0 ? 100 : 0)}%`,
                }}
              />
            </div>
            <div className="trip-occupancy-legend">
              <div className="trip-occupancy-legend-item">
                <span className="trip-occupancy-dot booked" />
                <span>Booked: {stats.confirmedPassengers} seats</span>
              </div>
              {stats.capacity && (
                <div className="trip-occupancy-legend-item">
                  <span className="trip-occupancy-dot available" />
                  <span>
                    Available: {Math.max(0, stats.capacity - stats.confirmedPassengers)} seats
                  </span>
                </div>
              )}
              {stats.capacity && (
                <div
                  className="trip-occupancy-legend-item"
                  style={{ marginLeft: "auto", color: "var(--muted, #64748b)" }}
                >
                  <span>Total capacity: {stats.capacity}</span>
                </div>
              )}
            </div>
          </div>

          {/* Additional details: bus / series */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "0.75rem",
              marginTop: "0.75rem",
              paddingTop: "0.75rem",
              borderTop: "1px solid var(--line, #f1f5f9)",
              fontSize: "0.85rem",
            }}
          >
            <div>
              <span style={{ color: "var(--muted, #64748b)" }}>Vehicle assigned:</span>{" "}
              <strong>{trip.bus?.busNumber ?? "Not assigned"}</strong>
            </div>
            <div>
              <span style={{ color: "var(--muted, #64748b)" }}>Cancelled seats:</span>{" "}
              <strong>{stats.cancelledPassengers} travellers</strong>
            </div>
          </div>
        </div>

        {/* Booking Timeline Trend */}
        <div className="trip-stats-panel">
          <div className="trip-stats-panel-header">
            <div>
              <h3 className="trip-stats-panel-title">
                <Translate text="Booking Progression Trend" />
              </h3>
              <p className="trip-stats-panel-desc">
                <Translate text="Cumulative passenger bookings leading up to departure." />
              </p>
            </div>
            <span className="trip-stats-kpi-icon brand">
              <Activity size={17} />
            </span>
          </div>

          {stats.timeline.length > 0 ? (
            <div className="trip-trend-chart-wrap">
              <svg
                className="trip-trend-svg"
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                role="img"
                aria-label="Booking trend over time"
              >
                <defs>
                  <linearGradient id="trendGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#c62828" stopOpacity="0.4" />
                    <stop offset="100%" stopColor="#c62828" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {/* Gridlines */}
                {[0, 0.33, 0.66, 1].map((pct, idx) => {
                  const y = paddingY + pct * (chartHeight - 2 * paddingY);
                  return (
                    <line
                      key={idx}
                      x1={paddingX}
                      x2={chartWidth - paddingX}
                      y1={y}
                      y2={y}
                      className="trip-trend-gridline"
                    />
                  );
                })}

                {/* Area and Line */}
                {areaString && <polygon points={areaString} className="trip-trend-area" />}
                {pointsString && <polyline points={pointsString} className="trip-trend-line" />}

                {/* Points */}
                {points.map((p, idx) => (
                  <g key={idx}>
                    <circle cx={p.x} cy={p.y} r={4} className="trip-trend-point">
                      <title>{`${p.date}: ${p.cumulative} travellers booked`}</title>
                    </circle>
                    {/* Date labels at bottom */}
                    {(idx === 0 ||
                      idx === points.length - 1 ||
                      (points.length > 2 && idx === Math.floor(points.length / 2))) && (
                      <text
                        x={p.x}
                        y={chartHeight - 6}
                        textAnchor="middle"
                        className="trip-trend-axis-text"
                      >
                        {new Date(p.date).toLocaleDateString(locale, {
                          month: "short",
                          day: "numeric",
                        })}
                      </text>
                    )}
                  </g>
                ))}
              </svg>
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                height: "160px",
                color: "var(--muted, #64748b)",
                fontSize: "0.88rem",
              }}
            >
              No bookings recorded yet for this journey.
            </div>
          )}
        </div>
      </div>

      {/* Second Row: Boarding Stops Distribution & Financial Ledger Breakdown */}
      <div className="trip-stats-charts-grid">
        {/* Boarding Stops Distribution */}
        <div className="trip-stats-panel">
          <div className="trip-stats-panel-header">
            <div>
              <h3 className="trip-stats-panel-title">
                <Translate text="Boarding Stop Passenger Distribution" />
              </h3>
              <p className="trip-stats-panel-desc">
                <Translate text="Confirmed travellers boarding at each stop along the route." />
              </p>
            </div>
            <span className="trip-stats-kpi-icon brand">
              <MapPin size={17} />
            </span>
          </div>

          {stats.stopsList.length > 0 ? (
            <div className="trip-stops-distribution">
              {stats.stopsList.map((stop) => {
                const pct =
                  stats.confirmedPassengers > 0
                    ? Math.round((stop.count / stats.confirmedPassengers) * 100)
                    : 0;
                return (
                  <div key={stop.name} className="trip-stop-bar-row">
                    <div className="trip-stop-bar-label">
                      <strong>{stop.name}</strong>
                      <span>
                        {stop.count} {stop.count === 1 ? "traveller" : "travellers"} ({pct}%)
                      </span>
                    </div>
                    <div className="trip-stop-bar-track">
                      <div className="trip-stop-bar-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                height: "120px",
                color: "var(--muted, #64748b)",
                fontSize: "0.88rem",
              }}
            >
              No confirmed passengers boarding yet.
            </div>
          )}
        </div>

        {/* Financial Summary */}
        <div className="trip-stats-panel">
          <div className="trip-stats-panel-header">
            <div>
              <h3 className="trip-stats-panel-title">
                <Translate text="Financial Summary" />
              </h3>
              <p className="trip-stats-panel-desc">
                <Translate text="Detailed revenue, tax, discount and cancellation ledger." />
              </p>
            </div>
            <span className="trip-stats-kpi-icon success">
              <CircleDollarSign size={17} />
            </span>
          </div>

          <table className="trip-finance-table">
            <tbody>
              <tr>
                <td style={{ color: "var(--muted, #64748b)" }}>Base Fare Total</td>
                <td>₹{formatDecimal(stats.grossBaseFare)}</td>
              </tr>
              <tr>
                <td style={{ color: "var(--muted, #64748b)" }}>GST & Tax Collected</td>
                <td>₹{formatDecimal(stats.totalTax)}</td>
              </tr>
              {stats.totalDiscounts > 0 && (
                <tr>
                  <td style={{ color: "var(--muted, #64748b)" }}>Discounts Deducted</td>
                  <td style={{ color: "var(--danger, #dc2626)" }}>
                    -₹{formatDecimal(stats.totalDiscounts)}
                  </td>
                </tr>
              )}
              <tr>
                <td style={{ color: "var(--muted, #64748b)" }}>Gross Fare Booked</td>
                <td>₹{formatDecimal(stats.grossRevenue)}</td>
              </tr>
              <tr>
                <td style={{ color: "var(--muted, #64748b)" }}>Cancellation Fees Retained</td>
                <td style={{ color: "var(--brand, #c62828)" }}>
                  +₹{formatDecimal(stats.cancellationFees)}
                </td>
              </tr>
              {stats.refundedOrLost > 0 && (
                <tr>
                  <td style={{ color: "var(--muted, #64748b)" }}>
                    Refunded / Uncollected on Cancellations
                  </td>
                  <td style={{ color: "var(--muted, #64748b)" }}>
                    ₹{formatDecimal(stats.refundedOrLost)}
                  </td>
                </tr>
              )}
              <tr>
                <td>Net Realized Revenue</td>
                <td style={{ color: "var(--success, #059669)", fontSize: "1.05rem" }}>
                  ₹{formatDecimal(stats.netRevenue)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
