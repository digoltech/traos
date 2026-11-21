"use client";
import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Bus,
  CalendarDays,
  Clock,
  MapPin,
  RotateCcw,
  Search,
  Users,
  X,
} from "lucide-react";
import type { BookingTrip } from "../auth/services/api-client";
import { Button } from "../../ui/Button";
import { useFormattingLocale } from "../../i18n/format-client";
import { TripInfoModal } from "./TripInfoModal";

type SortKey = "date" | "fare" | "bus" | "route" | "seats" | "climate" | "tripCode";
type SortDirection = "asc" | "desc";
type ClimateFilter = "ALL" | "AC" | "NON_AC";
type SeatsFilter = "ALL" | "AVAILABLE" | "5" | "10" | "20";

export function getTripClimates(trip: BookingTrip): Set<"AC" | "NON_AC"> {
  const result = new Set<"AC" | "NON_AC">();
  if (trip.bus?.climate === "AC") result.add("AC");
  if (trip.bus?.climate === "NON_AC") result.add("NON_AC");

  if (trip.prices?.length) {
    for (const price of trip.prices) {
      if (price.busType === "AC") result.add("AC");
      if (price.busType === "NON_AC") result.add("NON_AC");
    }
  }

  const combined = `${trip.route?.name ?? ""} ${trip.bus?.busType ?? ""} ${trip.bus?.busNumber ?? ""} ${trip.tripCode ?? ""}`;
  if (/\bNON[- ]?AC\b/i.test(combined)) {
    result.add("NON_AC");
  } else if (/\bAC\b/i.test(combined)) {
    result.add("AC");
  }

  return result;
}

export function getTripDateParts(trip: BookingTrip) {
  const raw = trip.departureTime ?? trip.travelDate;
  if (!raw) return { yyyyMm: "", yyyyMmDd: "" };
  const d = new Date(raw);
  if (isNaN(d.getTime())) return { yyyyMm: "", yyyyMmDd: "" };

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: trip.departureTime ? "Asia/Kolkata" : "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const yyyyMmDd = formatter.format(d);
  const yyyyMm = yyyyMmDd.slice(0, 7);
  return { yyyyMm, yyyyMmDd };
}

function TableSortHeader({
  columnKey,
  label,
  currentKey,
  currentDirection,
  onSort,
}: {
  columnKey: SortKey;
  label: string;
  currentKey: SortKey;
  currentDirection: SortDirection;
  onSort: (key: SortKey) => void;
}) {
  const isActive = currentKey === columnKey;
  const Icon = isActive
    ? currentDirection === "asc"
      ? ArrowUp
      : ArrowDown
    : ArrowUpDown;

  return (
    <th
      scope="col"
      aria-sort={
        isActive
          ? currentDirection === "asc"
            ? "ascending"
            : "descending"
          : "none"
      }
    >
      <button
        type="button"
        className={`booking-table-sort-btn ${isActive ? "is-active" : ""}`}
        onClick={() => onSort(columnKey)}
        title={`Sort by ${label} ${isActive && currentDirection === "asc" ? "descending" : "ascending"}`}
      >
        <span>{label}</span>
        <Icon size={13} aria-hidden="true" />
      </button>
    </th>
  );
}

export function TransportTripsTable({
  trips,
  onChooseTrip,
  saving = false,
}: {
  trips: BookingTrip[];
  onChooseTrip: (trip: BookingTrip) => void;
  saving?: boolean;
}) {
  const locale = useFormattingLocale();

  // Search & Filters State
  const [search, setSearch] = useState("");
  const [climateFilter, setClimateFilter] = useState<ClimateFilter>("ALL");
  const [seatsFilter, setSeatsFilter] = useState<SeatsFilter>("ALL");
  const [monthFilter, setMonthFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("");

  // Sorting State
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [selectedTripForModal, setSelectedTripForModal] = useState<BookingTrip | null>(null);

  // Extract distinct months from available trips
  const availableMonths = useMemo(() => {
    const map = new Map<string, string>();
    for (const trip of trips) {
      const { yyyyMm } = getTripDateParts(trip);
      if (yyyyMm && !map.has(yyyyMm)) {
        const [year, month] = yyyyMm.split("-").map(Number);
        const label = new Intl.DateTimeFormat(locale, {
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        }).format(new Date(Date.UTC(year, month - 1, 1)));
        map.set(yyyyMm, label);
      }
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([value, label]) => ({ value, label }));
  }, [trips, locale]);

  // Filtered trips
  const filteredTrips = useMemo(() => {
    const q = search.trim().toLowerCase();

    return trips.filter((trip) => {
      // 1. Search across any field (bus number, operator, route, stops, trip code, fare)
      if (q) {
        const routeWithStops = trip.route as unknown as { stops?: { city?: string | null; name?: string }[] };
        const stopsText = (routeWithStops?.stops ?? [])
          .map((s) => `${s.city ?? ""} ${s.name ?? ""}`)
          .join(" ");
        const busText = `${trip.bus?.busNumber ?? ""} ${trip.bus?.registrationNumber ?? ""} ${trip.bus?.operatorName ?? ""} ${trip.bus?.busType ?? ""}`;
        const branchText = trip.branch?.name ?? "";
        const searchable = [
          trip.tripCode,
          trip.route?.source ?? "",
          trip.route?.destination ?? "",
          trip.route?.name ?? "",
          stopsText,
          busText,
          branchText,
          String(trip.fare),
        ]
          .join(" ")
          .toLowerCase();

        if (!searchable.includes(q)) return false;
      }

      // 2. Climate / Bus Type filter (AC / Non-AC)
      if (climateFilter !== "ALL") {
        const climates = getTripClimates(trip);
        if (!climates.has(climateFilter)) return false;
      }

      // 3. Available seats filter
      if (seatsFilter === "AVAILABLE") {
        if (trip.availableSeats != null && trip.availableSeats <= 0) return false;
      } else if (seatsFilter === "5") {
        if (trip.availableSeats != null && trip.availableSeats < 5) return false;
      } else if (seatsFilter === "10") {
        if (trip.availableSeats != null && trip.availableSeats < 10) return false;
      } else if (seatsFilter === "20") {
        if (trip.availableSeats != null && trip.availableSeats < 20) return false;
      }

      // 4. Month filter
      const { yyyyMm, yyyyMmDd } = getTripDateParts(trip);
      if (monthFilter !== "ALL") {
        if (yyyyMm !== monthFilter) return false;
      }

      // 5. Specific Date filter
      if (dateFilter) {
        if (yyyyMmDd !== dateFilter) return false;
      }

      return true;
    });
  }, [trips, search, climateFilter, seatsFilter, monthFilter, dateFilter]);

  // Sorted trips
  const sortedTrips = useMemo(() => {
    return [...filteredTrips].sort((a, b) => {
      let diff = 0;
      if (sortKey === "date") {
        const aTime = new Date(a.departureTime ?? a.travelDate).getTime();
        const bTime = new Date(b.departureTime ?? b.travelDate).getTime();
        diff = aTime - bTime;
      } else if (sortKey === "tripCode") {
        diff = (a.tripCode ?? "").localeCompare(b.tripCode ?? "");
      } else if (sortKey === "fare") {
        diff = Number(a.fare) - Number(b.fare);
      } else if (sortKey === "bus") {
        const aBus = `${a.bus?.operatorName ?? ""} ${a.bus?.busNumber ?? ""}`;
        const bBus = `${b.bus?.operatorName ?? ""} ${b.bus?.busNumber ?? ""}`;
        diff = aBus.localeCompare(bBus);
      } else if (sortKey === "route") {
        const aRoute = `${a.route?.source ?? ""} ${a.route?.destination ?? ""}`;
        const bRoute = `${b.route?.source ?? ""} ${b.route?.destination ?? ""}`;
        diff = aRoute.localeCompare(bRoute);
      } else if (sortKey === "seats") {
        const aSeats = a.availableSeats == null ? 999999 : a.availableSeats;
        const bSeats = b.availableSeats == null ? 999999 : b.availableSeats;
        diff = aSeats - bSeats;
      } else if (sortKey === "climate") {
        const aHasAc = getTripClimates(a).has("AC") ? 1 : 0;
        const bHasAc = getTripClimates(b).has("AC") ? 1 : 0;
        diff = bHasAc - aHasAc;
      }

      if (diff === 0) {
        const aTime = new Date(a.departureTime ?? a.travelDate).getTime();
        const bTime = new Date(b.departureTime ?? b.travelDate).getTime();
        diff = aTime - bTime;
      }

      return sortDirection === "asc" ? diff : -diff;
    });
  }, [filteredTrips, sortKey, sortDirection]);

  const activeFiltersCount =
    (search.trim() ? 1 : 0) +
    (climateFilter !== "ALL" ? 1 : 0) +
    (seatsFilter !== "ALL" ? 1 : 0) +
    (monthFilter !== "ALL" ? 1 : 0) +
    (dateFilter ? 1 : 0);

  const resetFilters = () => {
    setSearch("");
    setClimateFilter("ALL");
    setSeatsFilter("ALL");
    setMonthFilter("ALL");
    setDateFilter("");
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDirection("asc");
    }
  };

  const handleSortDropdown = (value: string) => {
    const [key, dir] = value.split("-") as [SortKey, SortDirection];
    setSortKey(key);
    setSortDirection(dir);
  };

  const formatDepartureDate = (trip: BookingTrip) => {
    return new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(trip.travelDate));
  };

  const formatDepartureTime = (trip: BookingTrip) => {
    if (!trip.departureTime) return "";
    return new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Kolkata",
    }).format(new Date(trip.departureTime));
  };

  const formatArrivalTime = (trip: BookingTrip) => {
    if (!trip.arrivalTime) return null;
    return new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Kolkata",
    }).format(new Date(trip.arrivalTime));
  };

  const formatPrice = (fare: number | string) => {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(Number(fare));
  };

  return (
    <div className="management-card booking-results-panel">
      {/* Search and Filter Controls */}
      <div className="booking-tour-filter-bar">
        <div className="booking-tour-filter-inputs">
          {/* Real-time search across any field */}
          <div className="booking-tour-search-wrap">
            <Search size={16} aria-hidden="true" />
            <input
              type="text"
              placeholder="Search by bus, route, operator, stops…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search available trips"
            />
            {search && (
              <button
                type="button"
                className="booking-tour-clear-btn"
                onClick={() => setSearch("")}
                aria-label="Clear search"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Climate (AC / Non-AC) Filter */}
          <div className="booking-tour-select-wrap">
            <select
              className="booking-tour-select"
              value={climateFilter}
              onChange={(e) => setClimateFilter(e.target.value as ClimateFilter)}
              aria-label="Filter by bus climate"
            >
              <option value="ALL">All bus types</option>
              <option value="AC">AC only</option>
              <option value="NON_AC">Non-AC only</option>
            </select>
          </div>

          {/* Available Seats Filter */}
          <div className="booking-tour-select-wrap">
            <select
              className="booking-tour-select"
              value={seatsFilter}
              onChange={(e) => setSeatsFilter(e.target.value as SeatsFilter)}
              aria-label="Filter by available seats"
            >
              <option value="ALL">All seats</option>
              <option value="AVAILABLE">Seats available</option>
              <option value="5">5+ seats</option>
              <option value="10">10+ seats</option>
              <option value="20">20+ seats</option>
            </select>
          </div>

          {/* Month Filter */}
          <div className="booking-tour-select-wrap">
            <select
              className="booking-tour-select"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label="Filter by month"
            >
              <option value="ALL">All months</option>
              {availableMonths.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* Specific Date Filter */}
          <div className="booking-tour-date-wrap">
            <input
              type="date"
              className="booking-tour-date-input"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter by specific date"
              title="Filter by exact departure date"
            />
            {dateFilter && (
              <button
                type="button"
                className="booking-tour-clear-btn booking-tour-date-clear"
                onClick={() => setDateFilter("")}
                aria-label="Clear date filter"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Toolbar: Counter, Reset, and Sorting */}
        <div className="booking-tour-toolbar">
          <div className="booking-tour-toolbar-left">
            <span className="booking-tour-count-badge">
              {activeFiltersCount > 0 ? (
                <>
                  Showing <strong>{sortedTrips.length}</strong> of {trips.length} trips
                </>
              ) : (
                <>
                  <strong>{trips.length}</strong> {trips.length === 1 ? "trip" : "trips"} available
                </>
              )}
            </span>
            {activeFiltersCount > 0 && (
              <button
                type="button"
                className="booking-tour-reset-btn"
                onClick={resetFilters}
              >
                <RotateCcw size={13} aria-hidden="true" />
                Clear filters ({activeFiltersCount})
              </button>
            )}
          </div>

          <div className="booking-tour-toolbar-right">
            <div className="booking-tour-sort-wrap">
              <select
                className="booking-tour-sort-select"
                value={`${sortKey}-${sortDirection}`}
                onChange={(e) => handleSortDropdown(e.target.value)}
                aria-label="Sort trips"
              >
                <option value="date-asc">Departure Date: Earliest first</option>
                <option value="date-desc">Departure Date: Latest first</option>
                <option value="fare-asc">Fare: Low to High</option>
                <option value="fare-desc">Fare: High to Low</option>
                <option value="route-asc">Route: A to Z</option>
                <option value="route-desc">Route: Z to A</option>
                <option value="seats-desc">Available Seats: Most first</option>
                <option value="seats-asc">Available Seats: Least first</option>
                <option value="tripCode-asc">Trip Code: A to Z</option>
                <option value="tripCode-desc">Trip Code: Z to A</option>
                <option value="bus-asc">Bus / Operator: A to Z</option>
                <option value="bus-desc">Bus / Operator: Z to A</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Trips Table or Empty State */}
      {!sortedTrips.length ? (
        <div className="booking-tour-empty">
          <Bus size={32} aria-hidden="true" />
          <h3>No matching trips found</h3>
          <p>
            No available trips match your current search and filter selections. Try adjusting your search query or clearing some filters.
          </p>
          <Button variant="secondary" onClick={resetFilters}>
            <RotateCcw size={15} aria-hidden="true" />
            Clear all filters
          </Button>
        </div>
      ) : (
        <div className="booking-tour-table-card">
          <table className="booking-tour-table">
            <thead>
              <tr>
                <TableSortHeader
                  columnKey="tripCode"
                  label="Trip Code"
                  currentKey={sortKey}
                  currentDirection={sortDirection}
                  onSort={handleSort}
                />
                <TableSortHeader
                  columnKey="bus"
                  label="Bus & Operator"
                  currentKey={sortKey}
                  currentDirection={sortDirection}
                  onSort={handleSort}
                />
                <TableSortHeader
                  columnKey="route"
                  label="Route"
                  currentKey={sortKey}
                  currentDirection={sortDirection}
                  onSort={handleSort}
                />
                <TableSortHeader
                  columnKey="date"
                  label="Departure & Arrival"
                  currentKey={sortKey}
                  currentDirection={sortDirection}
                  onSort={handleSort}
                />
                <TableSortHeader
                  columnKey="seats"
                  label="Available Seats"
                  currentKey={sortKey}
                  currentDirection={sortDirection}
                  onSort={handleSort}
                />
                <TableSortHeader
                  columnKey="fare"
                  label="Fare"
                  currentKey={sortKey}
                  currentDirection={sortDirection}
                  onSort={handleSort}
                />
                <th scope="col" className="booking-table-th-action">
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedTrips.map((trip) => {
                const climates = getTripClimates(trip);
                const departureTimeStr = formatDepartureTime(trip);
                const arrivalTimeStr = formatArrivalTime(trip);

                return (
                  <tr key={trip.id}>
                    <td>
                      <button
                        type="button"
                        className="booking-table-trip-link"
                        onClick={() => setSelectedTripForModal(trip)}
                        title={`View details for trip ${trip.tripCode}`}
                      >
                        <strong>{trip.tripCode}</strong>
                      </button>
                    </td>
                    <td>
                      <div className="booking-table-pkg-cell">
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                          <span className="booking-table-pkg-name">
                            {trip.bus?.operatorName || trip.bus?.busNumber}
                          </span>
                          {climates.size > 0 ? (
                            Array.from(climates).map((c) => (
                              <span
                                key={c}
                                className={`booking-climate-badge ${c === "AC" ? "badge-ac" : "badge-non-ac"}`}
                              >
                                {c === "AC" ? "AC" : "Non-AC"}
                              </span>
                            ))
                          ) : (
                            <span className="booking-climate-badge badge-standard">Standard</span>
                          )}
                        </div>
                        <span style={{ fontSize: "12px", color: "var(--text-secondary, #526570)" }}>
                          {trip.bus?.busType ? trip.bus.busType.replaceAll("_", " ") : "Bus"} · {trip.bus?.busNumber}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="booking-table-route-cell">
                        <span className="booking-table-route-main">
                          {trip.route.source}
                          <ArrowRight size={13} aria-hidden="true" />
                          {trip.route.destination}
                        </span>
                        {(() => {
                          const routeWithStops = trip.route as unknown as { stops?: { city?: string | null; name?: string }[] };
                          const stops = routeWithStops?.stops;
                          if (!stops?.length) return null;
                          return (
                            <span className="booking-table-route-stops">
                              Via {stops.map((s) => s.city || s.name).filter(Boolean).slice(0, 3).join(", ")}
                              {stops.length > 3 ? ` +${stops.length - 3} more` : ""}
                            </span>
                          );
                        })()}
                      </div>
                    </td>
                    <td>
                      <div className="booking-table-date-cell" style={{ flexDirection: "column", alignItems: "flex-start", gap: "2px" }}>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontWeight: 600, color: "var(--ink)" }}>
                          <CalendarDays size={13} aria-hidden="true" />
                          {formatDepartureDate(trip)}
                        </span>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "12px" }}>
                          <Clock size={12} aria-hidden="true" />
                          {departureTimeStr ? `${departureTimeStr} IST` : "Date departure"}
                          {arrivalTimeStr ? ` → ${arrivalTimeStr} IST` : ""}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span
                        className={`booking-table-seats-badge ${
                          trip.availableSeats != null && trip.availableSeats <= 5 ? "seats-low" : ""
                        }`}
                      >
                        <Users size={12} style={{ marginRight: "4px" }} aria-hidden="true" />
                        {!trip.bus
                          ? "Bus required"
                          : trip.availableSeats == null
                            ? "No limit"
                            : `${trip.availableSeats} ${trip.availableSeats === 1 ? "seat" : "seats"}`}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", flexDirection: "column" }}>
                        <strong className="booking-table-fare">
                          {formatPrice(trip.fare)}
                        </strong>
                        <span style={{ fontSize: "11px", color: "var(--text-secondary, #526570)" }}>per seat</span>
                      </div>
                    </td>
                    <td className="booking-table-td-action">
                      <Button
                        variant="secondary"
                        disabled={saving || trip.availableSeats === 0}
                        onClick={() => onChooseTrip(trip)}
                        aria-label={`Select seats for trip: ${trip.route.source} to ${trip.route.destination}`}
                      >
                        Select seats <ArrowRight size={14} aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selectedTripForModal && (
        <TripInfoModal
          trip={selectedTripForModal}
          onClose={() => setSelectedTripForModal(null)}
          onChooseTrip={(t) => {
            setSelectedTripForModal(null);
            onChooseTrip(t);
          }}
          saving={saving}
        />
      )}
    </div>
  );
}
