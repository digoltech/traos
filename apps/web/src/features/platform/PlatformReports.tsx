"use client";
import { SortableTable } from "../../ui/SortableTable";

import { useEffect, useMemo, useState } from "react";
import { BarChart3, Download } from "lucide-react";
import {
  downloadPlatformReport,
  getPlatformReport,
  getPlatformReportOptions,
  type PlatformReport,
  type PlatformReportFilters,
  type PlatformReportMoney,
  type PlatformReportSection,
} from "../auth/services/api-client";

const sections: { id: PlatformReportSection; label: string }[] = [
  { id: "bookings", label: "Bookings" },
  { id: "revenue", label: "Revenue" },
  { id: "buses", label: "Buses" },
  { id: "routes", label: "Routes" },
  { id: "branches", label: "Branches" },
  { id: "agents", label: "Agents" },
  { id: "occupancy", label: "Occupancy" },
];
type Option = { id: string; name: string };

function localDate(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}
function initialPeriod() {
  const today = new Date();
  const first = new Date(today);
  first.setDate(first.getDate() - 29);
  return {
    from: localDate(first),
    to: localDate(today),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  };
}
const number = new Intl.NumberFormat("en-IN");
function money(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${number.format(value)}`;
  }
}
function moneyLines(
  values: PlatformReportMoney[],
  key: keyof Pick<
    PlatformReportMoney,
    "grossBooked" | "netCollections" | "payments" | "refunds"
  >,
) {
  return values.length ? (
    values.map((value) => (
      <span key={value.currency}>{money(value[key], value.currency)}</span>
    ))
  ) : (
    <span>—</span>
  );
}
function Metric({
  label,
  value,
  basis,
}: {
  label: string;
  value: string | number;
  basis: string;
}) {
  return (
    <article className="platform-metric">
      <span>
        <BarChart3 size={19} />
      </span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
        <p>{basis}</p>
      </div>
    </article>
  );
}

export function PlatformReports() {
  const [period, setPeriod] = useState<ReturnType<typeof initialPeriod> | null>(
    null,
  );
  const [section, setSection] = useState<PlatformReportSection>("bookings");
  const [agencyId, setAgencyId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [tripType, setTripType] = useState<"" | "TRANSPORT" | "TOUR">("");
  const [page, setPage] = useState(1);
  const [agencies, setAgencies] = useState<Option[]>([]);
  const [branches, setBranches] = useState<Option[]>([]);
  const [report, setReport] = useState<PlatformReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setPeriod(initialPeriod()), 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    void getPlatformReportOptions()
      .then((options) => setAgencies(options.agencies))
      .catch(() => setError("Unable to load agencies"));
  }, []);
  useEffect(() => {
    if (!agencyId) return;
    let active = true;
    void getPlatformReportOptions(agencyId)
      .then((options) => {
        if (active) setBranches(options.branches);
      })
      .catch(() => {
        if (active) setError("Unable to load branches");
      });
    return () => {
      active = false;
    };
  }, [agencyId]);
  const filters = useMemo<PlatformReportFilters | null>(
    () =>
      period
        ? {
            section,
            from: period.from,
            to: period.to,
            timezone: period.timezone,
            ...(agencyId ? { agencyId } : {}),
            ...(branchId ? { branchId } : {}),
            ...(tripType ? { tripType } : {}),
            page,
            limit: 20,
          }
        : null,
    [period, section, agencyId, branchId, tripType, page],
  );
  useEffect(() => {
    if (!filters || !filters.from || !filters.to || filters.from > filters.to)
      return;
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) {
        setLoading(true);
        setError("");
      }
    });
    void getPlatformReport(filters, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setReport(value);
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          setError(
            cause instanceof Error ? cause.message : "Unable to load report",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [filters]);
  function changeSection(value: PlatformReportSection) {
    setSection(value);
    setPage(1);
  }
  function changeAgency(value: string) {
    setAgencyId(value);
    setBranchId("");
    setBranches([]);
    setPage(1);
  }
  function changePeriod(name: "from" | "to", value: string) {
    setPeriod((current) => (current ? { ...current, [name]: value } : current));
    setPage(1);
  }
  const summary = report?.summary;
  const selectedCurrency =
    summary?.currencies.find((item) => item.currency === "INR")?.currency ??
    summary?.currencies[0]?.currency ??
    "INR";
  const monetaryTotals = summary?.currencies.length
    ? summary.currencies
    : [
        {
          currency: "INR",
          grossBooked: 0,
          payments: 0,
          refunds: 0,
          netCollections: 0,
        },
      ];
  const trend = useMemo(() => {
    if (!report) return [];
    if (section === "occupancy")
      return report.trend.filter((item) => item.currency === "");
    if (section === "revenue")
      return report.trend.filter((item) => item.currency === selectedCurrency);
    const days = new Map<string, PlatformReport["trend"][number]>();
    for (const item of report.trend) {
      if (!item.currency) continue;
      const current = days.get(item.day);
      days.set(
        item.day,
        current
          ? { ...current, bookings: current.bookings + item.bookings }
          : item,
      );
    }
    return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
  }, [report, section, selectedCurrency]);
  const trendValue = (item: PlatformReport["trend"][number]) =>
    section === "revenue"
      ? item.netCollections
      : section === "occupancy"
        ? (item.occupancyPercent ?? 0)
        : item.bookings;
  const maxTrend = Math.max(
    1,
    ...trend.map((item) => Math.abs(trendValue(item))),
  );
  const inventory = ["buses", "routes", "branches", "agents"].includes(section);
  return (
    <>
      <div className="platform-page-heading">
        <div>
          <p>OWNER REPORTS</p>
          <h1>Platform reports</h1>
          <span>
            Bookings use creation dates. Collections use payment and refund
            dates. Trips and occupancy use travel dates.
          </span>
        </div>
        <button
          className="button button-secondary"
          disabled={!filters || exporting || loading || !!error}
          onClick={() => {
            if (!filters) return;
            setExporting(true);
            void downloadPlatformReport(filters)
              .catch((cause) =>
                setError(
                  cause instanceof Error
                    ? cause.message
                    : "Unable to export report",
                ),
              )
              .finally(() => setExporting(false));
          }}
        >
          <Download size={17} /> {exporting ? "Exporting…" : "Export CSV"}
        </button>
      </div>
      <div
        className="platform-report-tabs"
        role="tablist"
        aria-label="Report type"
      >
        {sections.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={section === item.id}
            className={section === item.id ? "active" : ""}
            onClick={() => changeSection(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="platform-panel">
        <div className="platform-report-filters">
          <label>
            From{" "}
            <input
              type="date"
              value={period?.from ?? ""}
              max={period?.to}
              onChange={(event) => changePeriod("from", event.target.value)}
            />
          </label>
          <label>
            To{" "}
            <input
              type="date"
              value={period?.to ?? ""}
              min={period?.from}
              onChange={(event) => changePeriod("to", event.target.value)}
            />
          </label>
          <label>
            Agency{" "}
            <select
              value={agencyId}
              onChange={(event) => changeAgency(event.target.value)}
            >
              <option value="">All agencies</option>
              {agencies.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Branch{" "}
            <select
              value={branchId}
              disabled={!agencyId}
              onChange={(event) => {
                setBranchId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All branches</option>
              {branches.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Trip type{" "}
            <select
              value={tripType}
              onChange={(event) => {
                setTripType(event.target.value as typeof tripType);
                setPage(1);
              }}
            >
              <option value="">Normal trips & tour packages</option>
              <option value="TRANSPORT">Normal trips</option>
              <option value="TOUR">Tour packages</option>
            </select>
          </label>
        </div>
      </div>
      {error ? (
        <p className="platform-alert" role="alert">
          {error}
        </p>
      ) : null}
      {loading ? (
        <p className="platform-loading" role="status">
          Loading report…
        </p>
      ) : report && summary ? (
        <>
          <section className="platform-metrics" aria-label="Report summary">
            {inventory ? (
              <>
                <Metric
                  label="Active"
                  value={number.format(summary.active)}
                  basis="Current inventory"
                />
                <Metric
                  label="Inactive"
                  value={number.format(summary.inactive)}
                  basis="Current inventory"
                />
              </>
            ) : null}
            {section === "occupancy" ? (
              <>
                <Metric
                  label="Occupancy"
                  value={
                    summary.occupancyPercent === null
                      ? "—"
                      : `${summary.occupancyPercent}%`
                  }
                  basis="By travel date"
                />
                <Metric
                  label="Places sold"
                  value={number.format(summary.sold)}
                  basis="Confirmed places"
                />
                <Metric
                  label="Available capacity"
                  value={number.format(summary.capacity)}
                  basis="Non-cancelled trips"
                />
              </>
            ) : null}
            {section !== "occupancy" ? (
              <>
                <Metric
                  label="Bookings"
                  value={number.format(summary.bookings)}
                  basis="Created in period"
                />
                <Metric
                  label="Confirmed"
                  value={number.format(summary.confirmed)}
                  basis="Current booking status"
                />
                <Metric
                  label="Cancellations"
                  value={number.format(summary.cancellations)}
                  basis="Bookings created in period"
                />
              </>
            ) : null}
            {section === "revenue" || section === "bookings"
              ? monetaryTotals.map((item) => (
                  <Metric
                    key={item.currency}
                    label={`Net collections · ${item.currency}`}
                    value={money(item.netCollections, item.currency)}
                    basis="Payments less refunds in period"
                  />
                ))
              : null}
            {section === "revenue"
              ? monetaryTotals.map((item) => (
                  <Metric
                    key={`gross-${item.currency}`}
                    label={`Gross booked · ${item.currency}`}
                    value={money(item.grossBooked, item.currency)}
                    basis="Confirmed bookings created in period"
                  />
                ))
              : null}
            {section === "buses" ||
            section === "routes" ||
            section === "branches" ? (
              <Metric
                label="Normal trips & tour packages"
                value={number.format(summary.trips)}
                basis="Travel dates in period"
              />
            ) : null}
          </section>
          <section className="platform-panel">
            <div className="platform-panel-heading">
              <div>
                <p>DAILY TREND</p>
                <h2>
                  {section === "revenue"
                    ? `Net collections · ${selectedCurrency}`
                    : section === "occupancy"
                      ? "Occupancy"
                      : "Bookings"}
                </h2>
              </div>
            </div>
            {trend.length ? (
              <div
                className="platform-report-trend"
                role="img"
                aria-label={`Daily ${section} trend`}
              >
                {trend.map((item) => (
                  <div
                    key={`${item.day}-${item.currency}`}
                    title={`${item.day}: ${section === "revenue" ? money(item.netCollections, item.currency) : section === "occupancy" ? `${item.occupancyPercent ?? "—"}%` : item.bookings}`}
                  >
                    <span
                      style={{
                        height: `${Math.max(3, (Math.abs(trendValue(item)) / maxTrend) * 100)}%`,
                      }}
                    />
                    <small>{item.day.slice(5)}</small>
                  </div>
                ))}
              </div>
            ) : (
              <p className="platform-empty">No activity in this period.</p>
            )}
          </section>
          <section className="platform-panel">
            <div className="platform-panel-heading">
              <div>
                <p>BREAKDOWN</p>
                <h2>
                  {sections.find((item) => item.id === section)?.label} by{" "}
                  {section === "bookings" ||
                  section === "revenue" ||
                  section === "occupancy"
                    ? "agency"
                    : section.slice(0, -1)}
                </h2>
              </div>
              <small>{number.format(report.meta.total)} rows</small>
            </div>
            <div className="platform-table-wrap" role="region" aria-label="Report data table" tabIndex={0}>
              <SortableTable className="platform-table platform-report-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Status</th>
                    <th>Bookings</th>
                    <th>Normal trips & tour packages</th>
                    <th>Occupancy</th>
                    <th>Gross booked</th>
                    <th>Net collections</th>
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <strong>{row.name}</strong>
                        {row.agencyName ? (
                          <small>
                            {row.agencyName}
                            {row.branchName ? ` · ${row.branchName}` : ""}
                          </small>
                        ) : null}
                      </td>
                      <td>
                        <span
                          className={`platform-status platform-status-${row.status.toLowerCase()}`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td data-sort-value={row.bookings}>
                        {number.format(row.bookings)}{" "}
                        <small>{row.cancellations} cancelled</small>
                      </td>
                      <td>{number.format(row.trips)}</td>
                      <td data-sort-value={row.occupancyPercent ?? ""}>
                        {row.occupancyPercent === null
                          ? "—"
                          : `${row.occupancyPercent}%`}{" "}
                        <small>
                          {row.sold}/{row.capacity}
                        </small>
                      </td>
                      <td className="platform-report-money">
                        {moneyLines(row.currencies, "grossBooked")}
                      </td>
                      <td className="platform-report-money">
                        {moneyLines(row.currencies, "netCollections")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </SortableTable>
            </div>
            {!report.rows.length ? (
              <p className="platform-empty">No matching records.</p>
            ) : null}
            <div className="platform-report-pagination">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((value) => value - 1)}
              >
                Previous
              </button>
              <span>
                Page {page} of{" "}
                {Math.max(1, Math.ceil(report.meta.total / report.meta.limit))}
              </span>
              <button
                type="button"
                disabled={page * report.meta.limit >= report.meta.total}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </button>
            </div>
          </section>
        </>
      ) : null}
    </>
  );
}
