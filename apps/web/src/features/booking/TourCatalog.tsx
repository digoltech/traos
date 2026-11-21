"use client";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  CalendarDays,
  Compass,
  LayoutGrid,
  MapPin,
  RefreshCw,
  RotateCcw,
  Search,
  Table as TableIcon,
  Users,
  X,
} from "lucide-react";
import {
  searchBookingTrips,
  type BookingTrip,
} from "../auth/services/api-client";
import { Button } from "../../ui/Button";
import { FormError } from "../../ui/FormError";
import { useFormattingLocale } from "../../i18n/format-client";

type SortKey = "date" | "fare" | "name" | "route" | "seats" | "climate";
type SortDirection = "asc" | "desc";
type ViewMode = "grid" | "table";
type ClimateFilter = "ALL" | "AC" | "NON_AC";
type SeatsFilter = "ALL" | "AVAILABLE" | "5" | "10" | "20" | "UNLIMITED";

export function getTourClimates(tour: BookingTrip): Set<"AC" | "NON_AC"> {
  const result = new Set<"AC" | "NON_AC">();
  if (tour.bus?.climate === "AC") result.add("AC");
  if (tour.bus?.climate === "NON_AC") result.add("NON_AC");

  if (tour.prices?.length) {
    for (const price of tour.prices) {
      if (price.busType === "AC") result.add("AC");
      if (price.busType === "NON_AC") result.add("NON_AC");
    }
  }

  const combined = `${tour.route?.name ?? ""} ${tour.bus?.busType ?? ""} ${tour.bus?.busNumber ?? ""} ${tour.tripCode ?? ""}`;
  if (/\bNON[- ]?AC\b/i.test(combined)) {
    result.add("NON_AC");
  } else if (/\bAC\b/i.test(combined)) {
    result.add("AC");
  }

  return result;
}

export function getTourDateParts(tour: BookingTrip) {
  const raw = tour.departureTime ?? tour.travelDate;
  if (!raw) return { yyyyMm: "", yyyyMmDd: "" };
  const d = new Date(raw);
  if (isNaN(d.getTime())) return { yyyyMm: "", yyyyMmDd: "" };

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: tour.departureTime ? "Asia/Kolkata" : "UTC",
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

export function TourCatalog({
  onBook,
  onChangeType,
}: {
  onBook: (trip: BookingTrip) => void;
  onChangeType: () => void;
}) {
  const locale = useFormattingLocale();
  const [tours, setTours] = useState<BookingTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  // Search & Filters State
  const [search, setSearch] = useState("");
  const [climateFilter, setClimateFilter] = useState<ClimateFilter>("ALL");
  const [seatsFilter, setSeatsFilter] = useState<SeatsFilter>("ALL");
  const [monthFilter, setMonthFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("");

  // View and Sorting State
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  useEffect(() => {
    let active = true;
    searchBookingTrips({ type: "TOUR" })
      .then((rows) => {
        if (active)
          setTours(
            rows.filter(
              (trip) =>
                trip.type === "TOUR" &&
                (trip.availableSeats == null || trip.availableSeats > 0),
            ),
          );
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load tour packages. Please try again.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reload]);

  const refresh = () => {
    setError("");
    setLoading(true);
    setReload((value) => value + 1);
  };

  // Extract distinct months from available tours
  const availableMonths = useMemo(() => {
    const map = new Map<string, string>();
    for (const tour of tours) {
      const { yyyyMm } = getTourDateParts(tour);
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
  }, [tours, locale]);

  // Filtered tours
  const filteredTours = useMemo(() => {
    const q = search.trim().toLowerCase();

    return tours.filter((tour) => {
      // 1. Search across any field (name, code, route, itinerary, bus, branch, fare)
      if (q) {
        const stopsText = (tour.itinerary ?? [])
          .map((s) => `${s.place ?? ""} ${s.city ?? ""} ${s.title ?? ""}`)
          .join(" ");
        const busText = `${tour.bus?.busNumber ?? ""} ${tour.bus?.registrationNumber ?? ""} ${tour.bus?.busType ?? ""}`;
        const branchText = tour.branch?.name ?? "";
        const searchable = [
          tour.tripCode,
          tour.route?.name ?? "",
          tour.route?.source ?? "",
          tour.route?.destination ?? "",
          stopsText,
          busText,
          branchText,
          String(tour.fare),
        ]
          .join(" ")
          .toLowerCase();

        if (!searchable.includes(q)) return false;
      }

      // 2. Climate / Bus Type filter (AC / Non-AC)
      if (climateFilter !== "ALL") {
        const climates = getTourClimates(tour);
        if (!climates.has(climateFilter)) return false;
      }

      // 3. Available seats filter
      if (seatsFilter === "AVAILABLE") {
        if (tour.availableSeats != null && tour.availableSeats <= 0) return false;
      } else if (seatsFilter === "UNLIMITED") {
        if (tour.availableSeats != null) return false;
      } else if (seatsFilter === "5") {
        if (tour.availableSeats != null && tour.availableSeats < 5) return false;
      } else if (seatsFilter === "10") {
        if (tour.availableSeats != null && tour.availableSeats < 10) return false;
      } else if (seatsFilter === "20") {
        if (tour.availableSeats != null && tour.availableSeats < 20) return false;
      }

      // 4. Month filter
      const { yyyyMm, yyyyMmDd } = getTourDateParts(tour);
      if (monthFilter !== "ALL") {
        if (yyyyMm !== monthFilter) return false;
      }

      // 5. Specific Date filter
      if (dateFilter) {
        if (yyyyMmDd !== dateFilter) return false;
      }

      return true;
    });
  }, [tours, search, climateFilter, seatsFilter, monthFilter, dateFilter]);

  // Sorted tours
  const sortedTours = useMemo(() => {
    return [...filteredTours].sort((a, b) => {
      let diff = 0;
      if (sortKey === "date") {
        const aTime = new Date(a.departureTime ?? a.travelDate).getTime();
        const bTime = new Date(b.departureTime ?? b.travelDate).getTime();
        diff = aTime - bTime;
      } else if (sortKey === "fare") {
        diff = Number(a.fare) - Number(b.fare);
      } else if (sortKey === "name") {
        diff = (a.route?.name ?? "").localeCompare(b.route?.name ?? "");
      } else if (sortKey === "route") {
        const aRoute = `${a.route?.source ?? ""} ${a.route?.destination ?? ""}`;
        const bRoute = `${b.route?.source ?? ""} ${b.route?.destination ?? ""}`;
        diff = aRoute.localeCompare(bRoute);
      } else if (sortKey === "seats") {
        const aSeats = a.availableSeats == null ? 999999 : a.availableSeats;
        const bSeats = b.availableSeats == null ? 999999 : b.availableSeats;
        diff = aSeats - bSeats;
      } else if (sortKey === "climate") {
        const aHasAc = getTourClimates(a).has("AC") ? 1 : 0;
        const bHasAc = getTourClimates(b).has("AC") ? 1 : 0;
        diff = bHasAc - aHasAc;
      }

      if (diff === 0) {
        const aTime = new Date(a.departureTime ?? a.travelDate).getTime();
        const bTime = new Date(b.departureTime ?? b.travelDate).getTime();
        diff = aTime - bTime;
      }

      return sortDirection === "asc" ? diff : -diff;
    });
  }, [filteredTours, sortKey, sortDirection]);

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

  const formatDepartureDate = (tour: BookingTrip) => {
    const raw = tour.departureTime ?? tour.travelDate;
    if (!raw) return "";
    return (
      new Intl.DateTimeFormat(
        locale,
        tour.departureTime
          ? {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "numeric",
              minute: "2-digit",
              timeZone: "Asia/Kolkata",
            }
          : { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" },
      ).format(new Date(raw)) + (tour.departureTime ? " IST" : "")
    );
  };

  const formatPrice = (fare: number | string) => {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(Number(fare));
  };

  return (
    <section
      className="booking-tour-catalog"
      aria-labelledby="tour-catalog-heading"
      aria-busy={loading}
    >
      <div className="booking-catalog-heading">
        <div>
          <span className="booking-type-eyebrow">TOUR PACKAGES</span>
          <h2 id="tour-catalog-heading">Choose a tour package</h2>
          <p>
            All available upcoming tour packages. Choose a package to view the itinerary
            and book travellers.
          </p>
        </div>
        <Button variant="secondary" onClick={onChangeType}>
          <ArrowLeft size={15} aria-hidden="true" />
          Change booking type
        </Button>
      </div>

      <FormError message={error} />

      {loading ? (
        <div className="booking-tour-loading" role="status">
          <Compass size={26} aria-hidden="true" />
          Loading available tour packages…
        </div>
      ) : error ? (
        <Button variant="secondary" onClick={refresh}>
          <RefreshCw size={15} aria-hidden="true" />
          Try again
        </Button>
      ) : !tours.length ? (
        <div className="booking-tour-empty">
          <Compass size={32} aria-hidden="true" />
          <h3>No tour packages available right now</h3>
          <p>
            New tour packages will appear here once they are scheduled and have places
            available.
          </p>
          <Button variant="secondary" onClick={refresh}>
            <RefreshCw size={15} aria-hidden="true" />
            Refresh tour packages
          </Button>
        </div>
      ) : (
        <>
          {/* Search, Filter and View Controls Bar */}
          <div className="booking-tour-filter-bar">
            <div className="booking-tour-filter-inputs">
              {/* Search across any field */}
              <div className="booking-tour-search-wrap">
                <Search size={16} aria-hidden="true" />
                <input
                  type="text"
                  placeholder="Search packages, code, route, stops, bus…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Search tour packages"
                />
                {search && (
                  <button
                    type="button"
                    className="booking-tour-clear-btn"
                    onClick={() => setSearch("")}
                    aria-label="Clear search text"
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
                  <option value="5">5+ places</option>
                  <option value="10">10+ places</option>
                  <option value="20">20+ places</option>
                  <option value="UNLIMITED">No limit</option>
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

            {/* Bottom Toolbar: Count, Reset, Sorting, and View Switcher */}
            <div className="booking-tour-toolbar">
              <div className="booking-tour-toolbar-left">
                <span className="booking-tour-count-badge">
                  {activeFiltersCount > 0 ? (
                    <>
                      Showing <strong>{sortedTours.length}</strong> of {tours.length} tour packages
                    </>
                  ) : (
                    <>
                      <strong>{tours.length}</strong> {tours.length === 1 ? "tour package" : "tour packages"} available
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
                {/* Sort dropdown */}
                <div className="booking-tour-sort-wrap">
                  <select
                    className="booking-tour-sort-select"
                    value={`${sortKey}-${sortDirection}`}
                    onChange={(e) => handleSortDropdown(e.target.value)}
                    aria-label="Sort tour packages"
                  >
                    <option value="date-asc">Departure Date: Earliest first</option>
                    <option value="date-desc">Departure Date: Latest first</option>
                    <option value="fare-asc">Fare: Low to High</option>
                    <option value="fare-desc">Fare: High to Low</option>
                    <option value="name-asc">Package Name: A to Z</option>
                    <option value="name-desc">Package Name: Z to A</option>
                    <option value="seats-desc">Available Seats: Most first</option>
                    <option value="seats-asc">Available Seats: Least first</option>
                  </select>
                </div>

                {/* View Switcher: Grid vs Table */}
                <div className="booking-view-switcher" role="group" aria-label="View layout">
                  <button
                    type="button"
                    className={`booking-view-btn ${viewMode === "grid" ? "is-active" : ""}`}
                    onClick={() => setViewMode("grid")}
                    aria-pressed={viewMode === "grid"}
                    title="Grid view"
                  >
                    <LayoutGrid size={15} aria-hidden="true" />
                    <span>Grid</span>
                  </button>
                  <button
                    type="button"
                    className={`booking-view-btn ${viewMode === "table" ? "is-active" : ""}`}
                    onClick={() => setViewMode("table")}
                    aria-pressed={viewMode === "table"}
                    title="Table view"
                  >
                    <TableIcon size={15} aria-hidden="true" />
                    <span>Table</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Empty state when no tours match active filters */}
          {!sortedTours.length ? (
            <div className="booking-tour-empty">
              <Compass size={32} aria-hidden="true" />
              <h3>No matching tour packages found</h3>
              <p>
                No tour packages matched your current search and filter selections. Try adjusting your search query or clearing some filters.
              </p>
              <Button variant="secondary" onClick={resetFilters}>
                <RotateCcw size={15} aria-hidden="true" />
                Clear all filters
              </Button>
            </div>
          ) : viewMode === "grid" ? (
            /* GRID VIEW */
            <div className="booking-tour-grid">
              {sortedTours.map((tour) => {
                const climates = getTourClimates(tour);
                return (
                  <article key={tour.id} className="booking-tour-tile">
                    <div className="booking-tour-art" aria-hidden="true">
                      <Compass size={48} strokeWidth={1} />
                      <span>THE WHOLE JOURNEY</span>
                      <span className="booking-tour-art-orbit" />
                    </div>
                    <div className="booking-tour-body">
                      <div className="booking-tour-card-header">
                        <span className="booking-tour-code">{tour.tripCode}</span>
                        {climates.size > 0 && (
                          <div className="booking-climate-badges">
                            {Array.from(climates).map((c) => (
                              <span
                                key={c}
                                className={`booking-climate-badge ${c === "AC" ? "badge-ac" : "badge-non-ac"}`}
                              >
                                {c === "AC" ? "AC" : "Non-AC"}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <h3>{tour.route.name}</h3>
                      <p className="booking-tour-route">
                        <MapPin size={15} aria-hidden="true" />
                        {tour.route.source}
                        <ArrowRight size={14} aria-hidden="true" />
                        {tour.route.destination || "Multiple locations"}
                      </p>
                      <p className="booking-tour-meta">
                        <CalendarDays size={15} aria-hidden="true" />
                        {formatDepartureDate(tour)}
                      </p>
                      <p className="booking-tour-meta">
                        <Users size={15} aria-hidden="true" />
                        {tour.availableSeats == null
                          ? "No fixed traveller limit"
                          : `${tour.availableSeats} ${tour.availableSeats === 1 ? "place" : "places"} available`}
                      </p>
                      <div className="booking-tour-stops">
                        {tour.itinerary?.length ? (
                          <>
                            {tour.itinerary.slice(0, 3).map((stop, index) => (
                              <span key={index}>{stop.place}</span>
                            ))}
                            {tour.itinerary.length > 3 && (
                              <span>+{tour.itinerary.length - 3} more</span>
                            )}
                          </>
                        ) : (
                          <span>Complete journey</span>
                        )}
                      </div>
                      <div className="booking-tour-footer">
                        <div>
                          <strong>{formatPrice(tour.fare)}</strong>
                          <span>per person</span>
                        </div>
                        <Button
                          onClick={() => onBook(tour)}
                          aria-label={`Book tour package: ${tour.route.name}`}
                        >
                          Book tour package <ArrowRight size={15} aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            /* TABLE VIEW */
            <div className="booking-tour-table-card">
              <table className="booking-tour-table">
                <thead>
                  <tr>
                    <TableSortHeader
                      columnKey="name"
                      label="Tour Package"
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
                      label="Departure Date"
                      currentKey={sortKey}
                      currentDirection={sortDirection}
                      onSort={handleSort}
                    />
                    <TableSortHeader
                      columnKey="climate"
                      label="Bus Type"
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
                      label="Fare (per person)"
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
                  {sortedTours.map((tour) => {
                    const climates = getTourClimates(tour);
                    return (
                      <tr key={tour.id}>
                        <td>
                          <div className="booking-table-pkg-cell">
                            <span className="booking-table-pkg-name">{tour.route.name}</span>
                            <span className="booking-tour-code">{tour.tripCode}</span>
                          </div>
                        </td>
                        <td>
                          <div className="booking-table-route-cell">
                            <span className="booking-table-route-main">
                              {tour.route.source}
                              <ArrowRight size={13} aria-hidden="true" />
                              {tour.route.destination || "Multiple locations"}
                            </span>
                            {tour.itinerary?.length ? (
                              <span className="booking-table-route-stops">
                                {tour.itinerary.map((s) => s.place).filter(Boolean).slice(0, 3).join(", ")}
                                {tour.itinerary.length > 3 ? ` +${tour.itinerary.length - 3} more` : ""}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td>
                          <div className="booking-table-date-cell">
                            <CalendarDays size={14} aria-hidden="true" />
                            <span>{formatDepartureDate(tour)}</span>
                          </div>
                        </td>
                        <td>
                          {climates.size > 0 ? (
                            <div className="booking-climate-badges">
                              {Array.from(climates).map((c) => (
                                <span
                                  key={c}
                                  className={`booking-climate-badge ${c === "AC" ? "badge-ac" : "badge-non-ac"}`}
                                >
                                  {c === "AC" ? "AC" : "Non-AC"}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="booking-climate-badge badge-standard">Standard</span>
                          )}
                        </td>
                        <td>
                          <span
                            className={`booking-table-seats-badge ${
                              tour.availableSeats != null && tour.availableSeats <= 5 ? "seats-low" : ""
                            }`}
                          >
                            {tour.availableSeats == null
                              ? "No fixed limit"
                              : `${tour.availableSeats} ${tour.availableSeats === 1 ? "place" : "places"}`}
                          </span>
                        </td>
                        <td>
                          <strong className="booking-table-fare">
                            {formatPrice(tour.fare)}
                          </strong>
                        </td>
                        <td className="booking-table-td-action">
                          <Button
                            onClick={() => onBook(tour)}
                            aria-label={`Book tour package: ${tour.route.name}`}
                          >
                            Book <ArrowRight size={14} aria-hidden="true" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
