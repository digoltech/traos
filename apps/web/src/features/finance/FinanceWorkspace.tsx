"use client";
import {
  useConfirmation,
  type ConfirmationOptions,
} from "../../ui/ConfirmationModal";
import Link from "next/link";
import { DataTable } from "../../ui/DataTable";
import { useTablePageSize } from "../../ui/useTablePageSize";
import { LocalizedValue } from "../../i18n/LocalizedValue";
import { localizeText } from "../../i18n/errors";
import { formatDecimal, getFormattingLocale } from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";

import "../../styles/finance.css";

import { cn } from "../../lib/utils";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FinanceMethod } from "@a-one-tours/shared";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Ban,
  CalendarDays,
  Download,
  FileSpreadsheet,
  FilterX,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { PageHeader } from "../../ui/PageHeader";
import { useAuth } from "../auth/components/AuthProvider";
import {
  cancelBookingFinance,
  financeExportUrl,
  getAgencies,
  getFinancePeople,
  getBookingFinanceByPnr,
  getCancellationQuote,
  getBranches,
  getFinanceReports,
  getFinanceSettings,
  getTrips,
  postFinanceSettlement,
  recordBookingPayment,
  recordBookingRefund,
  saveFinanceSettings,
} from "../auth/services/api-client";
import { CancellationRequests } from "./CancellationRequests";
import {
  CancellationChargePicker,
  type CancellationCharge,
} from "./CancellationChargePicker";

type FinanceSettings = {
  gstRate: string;
  gstAfterDiscount: boolean;
  commissionType: "FIXED" | "PERCENTAGE";
  commissionValue: string;
  tiers: { hoursBeforeDeparture: string; feePercent: string }[];
};
type FinanceReport = Awaited<ReturnType<typeof getFinanceReports>>;
type FinanceBooking = FinanceReport["bookings"][number];
type FinanceMethodValue = FinanceMethod;
type AgencyOption = { id: string; name: string };
type BranchOption = { id: string; name: string };
type AgentOption = {
  branchId?: string | null;
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
};
type TripOption = {
  branchId?: string;
  agencyId?: string;
  id: string;
  travelDate: string;
  route: { name: string; source: string; destination: string };
};

const defaultSettings: FinanceSettings = {
  gstRate: "0",
  gstAfterDiscount: true,
  commissionType: "PERCENTAGE",
  commissionValue: "0",
  tiers: [],
};
const methods: FinanceMethodValue[] = [
  "CASH",
  "BANK_TRANSFER",
  "CARD",
  "UPI",
  "OTHER",
];
const money = (value: number | string) => `₹${formatDecimal(Number(value))}`;
const localDate = (date: Date) => {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
};

export function FinanceWorkspace() {
  const tablePageSize = useTablePageSize();
  const { user } = useAuth();
  const confirm = useConfirmation();
  const [tab, setTab] = useState("overview");
  const reportRequest = useRef(0);
  const reportController = useRef<AbortController | null>(null);
  const [reportSearch, setReportSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [reportStatus, setReportStatus] = useState("");
  const [reportPosition, setReportPosition] = useState({ scope: "", page: 1 });
  const branchScoped = user?.roleScope === "BRANCH";
  const [settings, setSettings] = useState(defaultSettings);
  const settingsAgency = useRef<string | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [agencyId, setAgencyId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [agentId, setAgentId] = useState("");
  const [tripId, setTripId] = useState("");
  const [agencies, setAgencies] = useState<AgencyOption[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [trips, setTrips] = useState<TripOption[]>([]);
  const [reports, setReports] = useState<FinanceReport | null>(null);
  const [ledger, setLedger] = useState<Record<string, unknown>[]>([]);
  const [pnr, setPnr] = useState("");
  const [booking, setBooking] = useState<Awaited<
    ReturnType<typeof getBookingFinanceByPnr>
  > | null>(null);
  const [cancellationQuote, setCancellationQuote] = useState<Awaited<
    ReturnType<typeof getCancellationQuote>
  > | null>(null);
  const [charge, setCharge] = useState<CancellationCharge>({ mode: "NONE" });
  const [formAmount, setFormAmount] = useState("");
  const [method, setMethod] = useState<FinanceMethodValue>("CASH");
  const [reference, setReference] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [party, setParty] = useState<"AGENT" | "OPERATOR">("AGENT");
  const [partyId, setPartyId] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const canSettings =
    user?.role === "SUPER_ADMIN" ||
    (user?.roleScope === "AGENCY" &&
      user?.permissions.includes("finance:settings"));
  const canSettle = user?.permissions.includes("finance:settlement");
  const canCharge = ["BRANCH_ADMIN", "AGENCY_ADMIN", "SUPER_ADMIN"].includes(
    user?.role ?? "",
  );
  const refundRemaining = booking?.cancellation
    ? Math.max(
        0,
        Number(booking.cancellation.eligibleRefund) -
          booking.refunds.reduce(
            (sum, refund) => sum + Number(refund.amount),
            0,
          ),
      )
    : 0;
  useEffect(() => {
    if (!booking || booking.status !== "CONFIRMED") return;
    let active = true;
    getCancellationQuote(booking.id, charge)
      .then((quote) => {
        if (active) setCancellationQuote(quote);
      })
      .catch(() => {
        if (active) setCancellationQuote(null);
      });
    return () => {
      active = false;
    };
  }, [booking, charge]);
  const filters = useMemo(
    () => ({
      ...(user?.role === "SUPER_ADMIN" && agencyId ? { agencyId } : {}),
      ...(branchId ? { branchId } : {}),
      ...(agentId ? { agentId } : {}),
      ...(tripId ? { tripId } : {}),
    }),
    [user?.role, agencyId, branchId, agentId, tripId],
  );

  const reportScope = JSON.stringify([
    from,
    to,
    filters,
    debouncedSearch,
    reportStatus,
    tablePageSize,
  ]);
  const reportPage =
    reportPosition.scope === reportScope ? reportPosition.page : 1;
  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearch(reportSearch.trim()),
      300,
    );
    return () => window.clearTimeout(timer);
  }, [reportSearch]);
  const invalidateReports = useCallback(() => {
    reportRequest.current += 1;
    reportController.current?.abort();
  }, []);

  const refresh = useCallback(async () => {
    const requestId = ++reportRequest.current;
    reportController.current?.abort();
    const controller = new AbortController();
    reportController.current = controller;
    setLoading(true);
    setError("");
    try {
      const report = await getFinanceReports(
        from || undefined,
        to || undefined,
        filters,
        {
          page: reportPage,
          limit: tablePageSize,
          search: debouncedSearch,
          status: reportStatus,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
        controller.signal,
      );
      if (requestId !== reportRequest.current) return;
      setReports(report);
      setLedger(report.ledger);
    } catch (cause) {
      if (controller.signal.aborted || requestId !== reportRequest.current)
        return;
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to load finance data"),
      );
    } finally {
      if (requestId === reportRequest.current) setLoading(false);
    }
  }, [
    from,
    to,
    filters,
    reportPage,
    debouncedSearch,
    reportStatus,
    tablePageSize,
  ]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => void refresh());
    return () => {
      window.cancelAnimationFrame(frame);
      invalidateReports();
    };
  }, [refresh, invalidateReports]);

  useEffect(() => {
    if (user?.role !== "SUPER_ADMIN") return;
    void getAgencies()
      .then((rows) => {
        const options = rows as AgencyOption[];
        setAgencies(options);
      })
      .catch(() => setAgencies([]));
  }, [user?.role]);

  const optionAgencyId = user?.agencyId ?? agencyId;
  useEffect(() => {
    if (!optionAgencyId) {
      const timer = window.setTimeout(() => {
        setBranches([]);
        setAgents([]);
      }, 0);
      return () => window.clearTimeout(timer);
    }
    void Promise.all([
      getBranches(optionAgencyId),
      getFinancePeople(optionAgencyId),
    ])
      .then(([branchRows, agentRows]) => {
        setBranches(branchRows as BranchOption[]);
        setAgents(agentRows as AgentOption[]);
      })
      .catch(() => {
        setBranches([]);
        setAgents([]);
      });
  }, [optionAgencyId]);

  useEffect(() => {
    void getTrips({ limit: "100" })
      .then((page) => setTrips(page.data as TripOption[]))
      .catch(() => setTrips([]));
  }, []);

  useEffect(() => {
    if (
      tab !== "policy" ||
      !canSettings ||
      (user?.role === "SUPER_ADMIN" && !agencyId)
    )
      return;
    const selectedAgency = user?.agencyId ?? agencyId;
    if (settingsAgency.current === selectedAgency) return;
    let active = true;
    void getFinanceSettings(user?.role === "SUPER_ADMIN" ? agencyId : undefined)
      .then((value) => {
        if (!active) return;
        settingsAgency.current = selectedAgency;
        setSettings({
          gstRate: String(value.settings?.gstRate ?? 0),
          gstAfterDiscount: value.settings?.gstAfterDiscount ?? true,
          commissionType: value.settings?.commissionType ?? "PERCENTAGE",
          commissionValue: String(value.settings?.commissionValue ?? 0),
          tiers: value.tiers.map((tier) => ({
            hoursBeforeDeparture: String(tier.hoursBeforeDeparture),
            feePercent: String(tier.feePercent),
          })),
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [tab, canSettings, user?.role, user?.agencyId, agencyId]);

  const dailySales = useMemo(
    () =>
      (reports?.dailySales ?? []).map(
        (day) =>
          [day.day, { value: Number(day.value), count: day.count }] as const,
      ),
    [reports],
  );
  const chartMax = Math.max(1, ...dailySales.map(([, value]) => value.value));
  const bookingCount = reports?.totals.bookings ?? 0;
  const cancelledCount = reports?.totals.cancellations ?? 0;
  const cancelledPercent = bookingCount
    ? (cancelledCount / bookingCount) * 100
    : 0;

  function setDateRange(days: number) {
    const today = new Date();
    setTo(localDate(today));
    today.setDate(today.getDate() - days + 1);
    setFrom(localDate(today));
  }
  function clearFilters() {
    setFrom("");
    setTo("");
    setBranchId("");
    setAgentId("");
    setTripId("");
    if (user?.role === "SUPER_ADMIN") setAgencyId("");
  }

  async function act(
    operation: () => Promise<unknown>,
    success: string,
    confirmation?: ConfirmationOptions,
  ) {
    if (busy) return;
    const prompts: Record<string, ConfirmationOptions> = {
      "Payment recorded successfully": {
        title: "Record payment?",
        description: `${booking?.pnr} · ${money(formAmount)} · ${method}. Confirm to record this payment.`,
        confirmLabel: "Record payment",
        destructive: false,
      },
      "Refund recorded successfully": {
        title: "Record refund?",
        description: `${booking?.pnr} · ${money(formAmount)} · ${method}. Confirm to record this refund.`,
        confirmLabel: "Record refund",
        destructive: false,
      },
      "Booking cancelled and seats released": {
        title: "Cancel booking?",
        description: `${booking?.pnr}: this cancels the ticket and releases its seats. Cancellation fees follow the agency policy.`,
        confirmLabel: "Cancel booking",
      },
      "Settlement posted successfully": {
        title: "Post settlement?",
        description: `${party} · ${money(formAmount)} · ${method}. Confirm to post this settlement.`,
        confirmLabel: "Post settlement",
        destructive: false,
      },
    };
    if (
      !(await confirm(
        confirmation ??
          prompts[success] ?? {
            title: "Confirm action?",
            description: "Confirm to save these finance changes.",
            confirmLabel: "Confirm",
            destructive: false,
          },
      ))
    )
      return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await operation();
      setMessage(success);
      await refresh();
      if (booking) {
        const updated = await getBookingFinanceByPnr(booking.pnr);
        setBooking(updated);
        setCancellationQuote(null);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Finance action failed"),
      );
    } finally {
      setBusy(false);
    }
  }

  async function findBooking() {
    if (!pnr.trim()) {
      setError(localizeText("Enter a booking PNR first."));
      return;
    }
    setError("");
    setMessage("");
    try {
      const found = await getBookingFinanceByPnr(pnr.trim());
      setBooking(found);
      setCancellationQuote(null);
      setCharge({ mode: "NONE" });
      setFormAmount("");
    } catch (cause) {
      setBooking(null);
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Booking not found"),
      );
    }
  }

  async function cancelSelectedBooking() {
    if (!booking || busy) return;
    try {
      const quote = await getCancellationQuote(booking.id, charge);
      setCancellationQuote(quote);
      await act(
        () => cancelBookingFinance(booking.id, undefined, charge),
        "Booking cancelled, seats released and refund recorded",
        {
          title: "Cancel booking?",
          description: `${booking.pnr}: charge ${money(quote.feeAmount)}; automatic refund record ${money(quote.refundableNow)}. All seats will be released. No money transfer is initiated.`,
          confirmLabel: "Cancel booking",
        },
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to load cancellation quote"),
      );
    }
  }

  async function saveSettings() {
    const gst = Number(settings.gstRate);
    const commission = Number(settings.commissionValue);
    const tiers = settings.tiers.filter(
      (tier) => tier.hoursBeforeDeparture !== "" || tier.feePercent !== "",
    );
    if (!Number.isFinite(gst) || gst < 0 || gst > 100) {
      setError(localizeText("GST must be between 0% and 100%."));
      return;
    }
    if (
      !Number.isFinite(commission) ||
      commission < 0 ||
      (settings.commissionType === "PERCENTAGE" && commission > 100)
    ) {
      setError(
        localizeText(
          "Commission must be zero or greater, and a percentage cannot exceed 100%.",
        ),
      );
      return;
    }
    if (
      tiers.some(
        (tier) =>
          tier.hoursBeforeDeparture === "" ||
          tier.feePercent === "" ||
          Number(tier.hoursBeforeDeparture) < 0 ||
          Number(tier.feePercent) < 0 ||
          Number(tier.feePercent) > 100,
      )
    ) {
      setError(
        localizeText(
          "Complete each cancellation tier and use a fee between 0% and 100%.",
        ),
      );
      return;
    }
    await act(
      () =>
        saveFinanceSettings({
          ...(user?.role === "SUPER_ADMIN" ? { agencyId } : {}),
          gstRate: gst,
          gstAfterDiscount: settings.gstAfterDiscount,
          commissionType: settings.commissionType,
          commissionValue: commission,
          tiers: tiers.map((tier) => ({
            hoursBeforeDeparture: Number(tier.hoursBeforeDeparture),
            feePercent: Number(tier.feePercent),
          })),
        }),
      "Finance policy saved",
    );
  }

  const stats = [
    {
      label: "Collected",
      value: money(reports?.totals.revenue ?? 0),
      detail: "Payments received",
      icon: Wallet,
      color: "mint",
    },
    {
      label: "Refunds recorded",
      value: money(reports?.totals.refunds ?? 0),
      detail: "Refunds recorded",
      icon: ArrowDownRight,
      color: "rose",
    },
    {
      label: "Bookings",
      value: reports?.totals.bookings ?? "—",
      detail: "In selected period",
      icon: CalendarDays,
      color: "blue",
    },
    {
      label: "Cancellations",
      value: reports?.totals.cancellations ?? "—",
      detail: "Bookings cancelled",
      icon: Activity,
      color: "amber",
    },
    {
      label: "Occupancy",
      value: `${reports?.totals.occupancyPercent ?? 0}%`,
      detail: "Seats sold in selected trips",
      icon: Users,
      color: "violet",
    },
    {
      label: "Commission",
      value: money(reports?.totals.commission ?? 0),
      detail: "Net agent commission",
      icon: Banknote,
      color: "teal",
    },
  ];

  return (
    <>
      <PageHeader
        title="Finance & reports"
        description={
          branchScoped
            ? "Monitor collections, bookings and finance within your assigned branch."
            : "Monitor agency finances and compare performance across branches."
        }
      />
      <div className="finance-scope-note">
        <ShieldCheck size={17} />
        <span>
          {branchScoped ? (
            <Translate text="Assigned branch only" />
          ) : (
            <Translate text="Agency and all branches" />
          )}
        </span>
      </div>
      <nav className="finance-workspace-tabs" aria-label="Finance sections">
        {[
          { id: "overview", label: "Overview" },
          { id: "reports", label: "Reports & bookings" },
          { id: "payments", label: "Payments & settlements" },
          { id: "ledger", label: "Ledger" },
          ...(user?.permissions.includes("finance:cancel")
            ? [{ id: "cancellations", label: "Cancellations" }]
            : []),
          ...(canSettings ? [{ id: "policy", label: "Agency policy" }] : []),
        ].map((item) => (
          <button
            type="button"
            key={item.id}
            aria-current={tab === item.id ? "page" : undefined}
            onClick={() => setTab(item.id)}
          >
            <Translate text={item.label} />
          </button>
        ))}
      </nav>
      {tab === "cancellations" &&
        user?.permissions.includes("finance:cancel") && (
          <CancellationRequests filters={{ ...filters, from, to }} />
        )}
      <div className={cn("finance-toolbar-card")}>
        <div className={cn("finance-filter-heading")}>
          <div>
            <span className={cn("finance-overline")}>
              <Translate text={"REPORT PERIOD"} />
            </span>
            <strong>
              <Translate text={"Filter your overview"} />
            </strong>
          </div>
          <div className={cn("finance-presets")} aria-label="Date presets">
            <button
              type="button"
              onClick={() => {
                setFrom("");
                setTo("");
              }}
            >
              <Translate text={"All time"} />
            </button>
            <button type="button" onClick={() => setDateRange(7)}>
              7 days
            </button>
            <button type="button" onClick={() => setDateRange(30)}>
              30 days
            </button>
            <button type="button" onClick={() => setDateRange(90)}>
              90 days
            </button>
          </div>
          <Button
            variant="secondary"
            onClick={() => void refresh()}
            disabled={loading}
          >
            <RefreshCw
              size={15}
              className={cn(loading ? "finance-spin" : "")}
            />{" "}
            <Translate text={"Refresh"} />
          </Button>
        </div>
        <div className={cn("finance-filters")}>
          <label>
            <Translate text={"Date from"} />
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => setFrom(event.target.value)}
            />
          </label>
          <label>
            <Translate text={"Date to"} />
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>
          {user?.role === "SUPER_ADMIN" && (
            <label>
              <Translate text={"Agency"} />
              <select
                value={agencyId}
                onChange={(event) => {
                  setAgencyId(event.target.value);
                  setBranchId("");
                  setAgentId("");
                  setTripId("");
                }}
              >
                <option value="">
                  <Translate text={"All agencies"} />
                </option>
                {agencies.map((agency) => (
                  <option key={agency.id} value={agency.id}>
                    {agency.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!branchScoped && (
            <label>
              <Translate text={"Branch"} />
              <select
                value={branchId}
                onChange={(event) => {
                  setBranchId(event.target.value);
                  setAgentId("");
                  setTripId("");
                }}
              >
                <option value="">
                  <Translate text={"All branches"} />
                </option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            <Translate text={"Team member"} />
            <select
              value={agentId}
              onChange={(event) => setAgentId(event.target.value)}
            >
              <option value="">
                <Translate text={"All team members"} />
              </option>
              {agents
                .filter((agent) => !branchId || agent.branchId === branchId)
                .map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.firstName} {agent.lastName}
                  </option>
                ))}
            </select>
          </label>
          <label>
            <Translate text={"Trip"} />
            <select
              value={tripId}
              onChange={(event) => setTripId(event.target.value)}
            >
              <option value="">
                <Translate text={"All trips"} />
              </option>
              {trips
                .filter(
                  (trip) =>
                    (!branchId || trip.branchId === branchId) &&
                    (!optionAgencyId || trip.agencyId === optionAgencyId),
                )
                .map((trip) => (
                  <option key={trip.id} value={trip.id}>
                    {trip.route.name} ·{" "}
                    {new Date(trip.travelDate).toLocaleDateString(
                      getFormattingLocale(),
                    )}
                  </option>
                ))}
            </select>
          </label>
          <button
            className={cn("finance-clear-filters")}
            type="button"
            onClick={clearFilters}
          >
            <FilterX size={15} /> <Translate text={"Clear filters"} />
          </button>
          <a
            className={cn("button button-secondary finance-export-button")}
            href={financeExportUrl(
              "excel",
              from,
              to,
              filters,
              tab === "cancellations"
                ? { reportType: "cancellations" }
                : { search: debouncedSearch, status: reportStatus },
            )}
          >
            <FileSpreadsheet size={15} /> <Translate text={"Export Excel"} />
          </a>
          <a
            className={cn("button button-secondary finance-export-button")}
            href={financeExportUrl(
              "pdf",
              from,
              to,
              filters,
              tab === "cancellations"
                ? { reportType: "cancellations" }
                : { search: debouncedSearch, status: reportStatus },
            )}
          >
            <Download size={15} /> <Translate text={"Export PDF"} />
          </a>
        </div>
      </div>

      {error && (
        <div className={cn("state-message state-error")} role="alert">
          {error}
        </div>
      )}
      {message && (
        <div className={cn("state-message finance-success")} role="status">
          <LocalizedValue value={message} />
        </div>
      )}

      <div className={cn("dashboard-stats finance-stat-grid")}>
        {stats.map(({ label, value, detail, icon: Icon, color }) => (
          <Card className={cn("finance-stat-card")} key={label}>
            <div className={cn(`finance-stat-icon ${color}`)}>
              <Icon size={18} />
            </div>
            <div className={cn("finance-stat-copy")}>
              <span>{label}</span>
              <strong>{loading ? "…" : value}</strong>
              <small>{detail}</small>
            </div>
          </Card>
        ))}
      </div>

      <div
        hidden={tab !== "overview"}
        className={cn("finance-chart-grid")}
        id="finance-overview"
      >
        <Card className={cn("finance-panel finance-revenue-panel")}>
          <div className={cn("finance-panel-heading")}>
            <div>
              <span className={cn("finance-overline")}>
                <Translate text={"PERFORMANCE"} />
              </span>
              <h2>
                <Translate text={"Booking value trend"} />
              </h2>
              <p>
                <Translate
                  text={
                    "Daily confirmed booking value for the selected filters."
                  }
                />
              </p>
            </div>
            <span className={cn("finance-panel-mark")}>
              <Activity size={17} />
            </span>
          </div>
          {dailySales.length ? (
            <div className={cn("finance-line-chart-wrap")}>
              <svg
                className={cn("finance-line-chart")}
                viewBox="0 0 720 230"
                role="img"
                aria-label="Daily booking value trend"
              >
                {[0, 1, 2, 3].map((line) => (
                  <line
                    key={line}
                    x1="42"
                    x2="704"
                    y1={24 + line * 54}
                    y2={24 + line * 54}
                    className={cn("finance-chart-gridline")}
                  />
                ))}
                {(() => {
                  const points = dailySales
                    .map(([, value], index) => {
                      const x =
                        dailySales.length === 1
                          ? 373
                          : 48 + index * (648 / (dailySales.length - 1));
                      const y = 190 - (value.value / chartMax) * 150;
                      return `${x},${y}`;
                    })
                    .join(" ");
                  const first = points.split(" ")[0]?.split(",");
                  const last = points.split(" ").at(-1)?.split(",");
                  const fill =
                    first && last
                      ? `${first[0]},190 ${points} ${last[0]},190`
                      : points;
                  return (
                    <>
                      <polygon
                        points={fill}
                        className={cn("finance-chart-area")}
                      />
                      <polyline
                        points={points}
                        className={cn("finance-chart-line")}
                      />
                      {dailySales.map(([day, value], index) => {
                        const x =
                          dailySales.length === 1
                            ? 373
                            : 48 + index * (648 / (dailySales.length - 1));
                        const y = 190 - (value.value / chartMax) * 150;
                        return (
                          <circle
                            key={day}
                            cx={x}
                            cy={y}
                            r="4.5"
                            className={cn("finance-chart-dot")}
                          >
                            <title>
                              {day}: {money(value.value)} · {value.count}{" "}
                              <Translate text={"bookings"} />
                            </title>
                          </circle>
                        );
                      })}
                    </>
                  );
                })()}
              </svg>
              <div className={cn("finance-chart-labels")}>
                {dailySales
                  .filter(
                    (_, index) =>
                      index === 0 ||
                      index === dailySales.length - 1 ||
                      index % Math.max(1, Math.ceil(dailySales.length / 5)) ===
                        0,
                  )
                  .map(([day]) => (
                    <span key={day}>
                      {new Date(`${day}T00:00:00`).toLocaleDateString(
                        undefined,
                        { month: "short", day: "numeric" },
                      )}
                    </span>
                  ))}
              </div>
            </div>
          ) : (
            <div className={cn("finance-chart-empty")}>
              <LocalizedValue
                value={
                  loading
                    ? "Loading report data…"
                    : "No bookings match these filters yet."
                }
              />
            </div>
          )}
          <div className={cn("finance-chart-footnote")}>
            <span>
              <i className={cn("finance-legend-dot")} />{" "}
              <Translate text={"Booking value"} />
            </span>
            <span>
              {dailySales.reduce((sum, [, day]) => sum + day.count, 0)}{" "}
              <Translate text={"bookings in trend"} />
            </span>
          </div>
        </Card>

        <Card className={cn("finance-panel finance-mix-panel")}>
          <div className={cn("finance-panel-heading")}>
            <div>
              <span className={cn("finance-overline")}>
                <Translate text={"CASH FLOW"} />
              </span>
              <h2>
                <Translate text={"Financial mix"} />
              </h2>
              <p>
                <Translate text={"Collections and deductions at a glance."} />
              </p>
            </div>
            <span className={cn("finance-panel-mark")}>
              <Wallet size={17} />
            </span>
          </div>
          <div className={cn("finance-mix-total")}>
            <span>
              <Translate text={"Net collections"} />
            </span>
            <strong>
              {money(
                Number(reports?.totals.revenue ?? 0) -
                  Number(reports?.totals.refunds ?? 0),
              )}
            </strong>
          </div>
          {(
            [
              ["Collected", Number(reports?.totals.revenue ?? 0), "collected"],
              [
                "Refunds recorded",
                Number(reports?.totals.refunds ?? 0),
                "refunded",
              ],
              [
                "Commission",
                Number(reports?.totals.commission ?? 0),
                "commission",
              ],
            ] as const
          ).map(([label, value, color]) => {
            const max = Math.max(
              1,
              Number(reports?.totals.revenue ?? 0),
              Number(reports?.totals.refunds ?? 0),
              Number(reports?.totals.commission ?? 0),
            );
            return (
              <div className={cn("finance-mix-row")} key={label}>
                <div>
                  <span>{label}</span>
                  <strong>{money(value)}</strong>
                </div>
                <div className={cn("finance-mix-track")}>
                  <i
                    className={cn(color)}
                    style={{
                      width: `${Math.max(value > 0 ? 4 : 0, (value / max) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            );
          })}
          <div className={cn("finance-cancellation-ratio")}>
            <div
              className={cn("finance-donut")}
              style={{
                background: `conic-gradient(#c93b32 ${cancelledPercent}%, #fce5e5 0)`,
              }}
            >
              <span>{Math.round(cancelledPercent)}%</span>
            </div>
            <div>
              <strong>
                <Translate text={"Cancellation rate"} />
              </strong>
              <span>
                {cancelledCount} <Translate text={"cancelled of"} />{" "}
                {bookingCount} <Translate text={"bookings"} />
              </span>
            </div>
          </div>
        </Card>
      </div>

      {!branchScoped && tab === "overview" && (
        <Card className="finance-panel finance-branch-report">
          <h2>
            <Translate text="Branch performance" />
          </h2>
          <p>
            <Translate text="Booking value and refunds for the selected period." />
          </p>
          <DataTable
            title="Branch performance"
            data={branches
              .filter((branch) => !branchId || branch.id === branchId)
              .map((branch) => {
                const summary = reports?.branches.find(
                  (row) => row.branchId === branch.id,
                );
                return {
                  ...branch,
                  count: summary?.count ?? 0,
                  value: summary?.value ?? 0,
                  refunds: summary?.refunds ?? 0,
                };
              })}
            rowKey={(row) => row.id}
            loading={loading}
            columns={[
              { id: "name", header: "Branch", render: (row) => row.name },
              { id: "count", header: "Bookings", render: (row) => row.count },
              {
                id: "value",
                header: "Booking value",
                render: (row) => money(row.value),
              },
              {
                id: "refunds",
                header: "Refunds",
                render: (row) => money(row.refunds),
              },
            ]}
          />
        </Card>
      )}
      <div hidden={tab !== "reports"} className="finance-tab-content">
        <Card
          className={cn("finance-panel finance-bookings-panel")}
          id="finance-bookings"
        >
          <div className={cn("finance-panel-heading finance-table-heading")}>
            <div>
              <span className={cn("finance-overline")}>
                <Translate text={"TRANSACTIONS"} />
              </span>
              <h2>
                <Translate text={"Recent bookings"} />
              </h2>
              <p>
                <Translate
                  text={
                    "Booking amounts, tax and commission for the selected period."
                  }
                />
              </p>
            </div>
            <span className={cn("finance-record-count")}>
              {reports?.meta.total ?? 0} <Translate text={"records"} />
            </span>
          </div>
          <DataTable
            title="Recent bookings"
            data={reports?.bookings ?? []}
            rowKey={(row) => row.id}
            loading={loading}
            searchPlaceholder="Search booking PNR"
            searchValue={reportSearch}
            onSearchChange={setReportSearch}
            pagination={{
              page: reportPage,
              pageSize: tablePageSize,
              total: reports?.meta.total ?? 0,
              totalPages: reports?.meta.totalPages ?? 1,
              onPageChange: (page) =>
                setReportPosition({ scope: reportScope, page }),
            }}
            filters={[
              {
                id: "status",
                label: "Status",
                value: reportStatus,
                onChange: setReportStatus,
                options: ["CONFIRMED", "CANCELLED"].map((value) => ({
                  value,
                  label: value.replaceAll("_", " "),
                })),
                matches: (row, value) => row.status === value,
              },
            ]}
            columns={[
              {
                id: "0",
                header: "Booking",
                sortValue: (row: FinanceBooking) => row.pnr,
              },
              {
                id: "1",
                header: "Date",
                sortValue: (row: FinanceBooking) => row.createdAt,
              },
              {
                id: "2",
                header: "Status",
                sortValue: (row: FinanceBooking) => row.status,
              },
              {
                id: "3",
                header: "Total",
                sortValue: (row: FinanceBooking) => Number(row.totalAmount),
              },
              {
                id: "4",
                header: "Tax",
                sortValue: (row: FinanceBooking) => Number(row.taxAmount),
              },
              {
                id: "5",
                header: "Commission",
                sortValue: (row: FinanceBooking) =>
                  Number(row.commissionAmount),
              },
              {
                id: "6",
                header: "Refund",
                sortValue: (row: FinanceBooking) =>
                  row.refunds.reduce(
                    (sum, refund) => sum + Number(refund.amount),
                    0,
                  ),
              },
            ]}
            renderRow={(row: FinanceBooking) => (
              <tr key={row.id}>
                <td>
                  <Link
                    className="text-link finance-pnr"
                    href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                  >
                    {row.pnr}
                  </Link>
                </td>
                <td>
                  {new Date(row.createdAt).toLocaleDateString(
                    getFormattingLocale(),
                  )}
                </td>
                <td>
                  <span
                    className={cn(
                      `finance-status ${row.status === "CANCELLED" ? "cancelled" : "confirmed"}`,
                    )}
                  >
                    <LocalizedValue
                      value={row.status.toLowerCase().replaceAll("_", " ")}
                    />
                  </span>
                </td>
                <td>{money(row.totalAmount)}</td>
                <td>{money(row.taxAmount)}</td>
                <td>{money(row.commissionAmount)}</td>
                <td>
                  {money(
                    row.refunds.reduce(
                      (sum, refund) => sum + Number(refund.amount),
                      0,
                    ),
                  )}
                </td>
              </tr>
            )}
          />
        </Card>
      </div>
      <div hidden={tab !== "payments"} className="finance-tab-content">
        <div className={cn("finance-section-heading")} id="finance-actions">
          <div>
            <span className={cn("finance-overline")}>
              <Translate text={"FINANCE OPERATIONS"} />
            </span>
            <h2>
              <Translate text={"Payments, refunds and settlements"} />
            </h2>
          </div>
          <p>
            <Translate
              text={"Record manual transactions and manage your agency policy."}
            />
          </p>
        </div>
        <div className={cn("finance-workflow-grid")}>
          <Card className={cn("finance-panel finance-operation-card")}>
            <div className={cn("finance-panel-heading")}>
              <div>
                <span className={cn("finance-overline")}>
                  <Translate text={"BOOKING COLLECTIONS"} />
                </span>
                <h2>
                  <Translate text={"Payment & refund records"} />
                </h2>
                <p>
                  <Translate
                    text={
                      "Find a booking to record a payment, cancellation or refund."
                    }
                  />
                </p>
              </div>
              <span className={cn("finance-panel-mark")}>
                <Banknote size={17} />
              </span>
            </div>
            <div className={cn("finance-inline-search")}>
              <label>
                <Translate text={"Booking PNR"} />
                <input
                  value={pnr}
                  onChange={(event) => setPnr(event.target.value)}
                  placeholder="Enter a booking PNR"
                />
              </label>
              <Button variant="secondary" onClick={() => void findBooking()}>
                <Search size={15} /> <Translate text={"Find booking"} />
              </Button>
            </div>
            {booking && (
              <div className={cn("finance-booking-detail")}>
                <div className={cn("finance-booking-summary")}>
                  <strong>{booking.pnr}</strong>
                  <span
                    className={cn(
                      `finance-status ${booking.status === "CANCELLED" ? "cancelled" : "confirmed"}`,
                    )}
                  >
                    <LocalizedValue value={booking.status.toLowerCase()} />
                  </span>
                  <span>
                    <Translate text={"Ticket amount"} />{" "}
                    <b>{money(booking.baseFare)}</b>
                  </span>
                  <span>
                    <Translate text={"Discount"} />{" "}
                    <b>{money(booking.discountAmount)}</b>
                  </span>
                  <span>
                    <Translate text={"GST"} /> <b>{money(booking.taxAmount)}</b>
                  </span>
                  <span>
                    <Translate text={"Net payable"} />{" "}
                    <b>{money(booking.totalAmount)}</b>
                  </span>
                  <span>
                    <Translate text={"Agent commission"} />{" "}
                    <b>{money(booking.commissionAmount)}</b>
                  </span>
                  <span>
                    <Translate text={"Payment status"} />{" "}
                    <b>
                      {booking.status === "CANCELLED"
                        ? "Closed"
                        : Number(
                              booking.payments.reduce(
                                (sum, payment) => sum + Number(payment.amount),
                                0,
                              ),
                            ) >= Number(booking.totalAmount)
                          ? "Paid"
                          : "Pending"}
                    </b>
                    {booking.status === "CONFIRMED" && " · "}
                    {booking.status === "CONFIRMED" && (
                      <b>
                        {money(
                          Math.max(
                            0,
                            Number(booking.totalAmount) -
                              booking.payments.reduce(
                                (sum, payment) => sum + Number(payment.amount),
                                0,
                              ),
                          ),
                        )}
                      </b>
                    )}
                  </span>
                  {booking.cancellation && (
                    <>
                      <span>
                        <Translate text={"Cancellation charge"} />{" "}
                        <b>{money(booking.cancellation.feeAmount)}</b>
                      </span>
                      <span>
                        <Translate text={"Refund eligible"} />{" "}
                        <b>{money(booking.cancellation.eligibleRefund)}</b>
                      </span>
                      <span>
                        <Translate text={"Refund pending"} />{" "}
                        <b>{money(refundRemaining)}</b>
                      </span>
                    </>
                  )}
                  {booking.status === "CONFIRMED" && cancellationQuote && (
                    <span>
                      <Translate text={"Cancellation charge"} />{" "}
                      <b>
                        {money(cancellationQuote.feeAmount)} (
                        {cancellationQuote.feePercent}%)
                      </b>
                      {" · "}
                      <Translate text={"Refundable from payments"} />{" "}
                      <b>{money(cancellationQuote.refundableNow)}</b>
                    </span>
                  )}
                </div>
                {booking.status === "CONFIRMED" && canCharge && (
                  <CancellationChargePicker
                    value={charge}
                    onChange={(next) => {
                      setCancellationQuote(null);
                      setCharge(next);
                    }}
                    disabled={busy}
                  />
                )}
                <div className={cn("finance-entry-grid")}>
                  <label>
                    <Translate text={"Amount"} />
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={formAmount}
                      onChange={(event) => setFormAmount(event.target.value)}
                      placeholder="0.00"
                    />
                  </label>
                  <label>
                    <Translate text={"Method"} />
                    <select
                      value={method}
                      onChange={(event) =>
                        setMethod(event.target.value as FinanceMethodValue)
                      }
                    >
                      {methods.map((value) => (
                        <option key={value} value={value}>
                          {value.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <Translate text={"Reference"} />
                    <input
                      value={reference}
                      onChange={(event) => setReference(event.target.value)}
                      placeholder="Optional receipt/reference"
                    />
                  </label>
                </div>
                <div className={cn("finance-button-row")}>
                  <Button
                    disabled={
                      busy ||
                      !(Number(formAmount) > 0) ||
                      booking.status !== "CONFIRMED"
                    }
                    onClick={() =>
                      void act(
                        () =>
                          recordBookingPayment(booking.id, {
                            amount: Number(formAmount),
                            method,
                            reference,
                          }),
                        "Payment recorded successfully",
                      )
                    }
                  >
                    <Wallet size={15} /> <Translate text={"Record payment"} />
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy || booking.status === "CANCELLED"}
                    onClick={() => void cancelSelectedBooking()}
                  >
                    <Ban size={15} /> <Translate text={"Cancel booking"} />
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={
                      busy ||
                      booking.status !== "CANCELLED" ||
                      !(Number(formAmount) > 0) ||
                      Number(formAmount) > refundRemaining
                    }
                    onClick={() =>
                      void act(
                        () =>
                          recordBookingRefund(booking.id, {
                            amount: Number(formAmount),
                            method,
                            reference,
                          }),
                        "Refund recorded successfully",
                      )
                    }
                  >
                    <ArrowDownRight size={15} />{" "}
                    <Translate text={"Record refund"} />
                  </Button>
                </div>
                <div className={cn("finance-history-lines")}>
                  <span>
                    <ArrowUpRight size={14} /> <Translate text={"Payments:"} />{" "}
                    {booking.payments
                      .map(
                        (payment) =>
                          `${money(payment.amount)} ${payment.method}${payment.reference ? ` (${payment.reference})` : ""}`,
                      )
                      .join(" · ") || "No payments recorded"}
                  </span>
                  <span>
                    <ArrowDownRight size={14} /> <Translate text={"Refunds:"} />{" "}
                    {booking.refunds
                      .map(
                        (refund) =>
                          `${money(refund.amount)} ${refund.method}${refund.reference ? ` (${refund.reference})` : ""}`,
                      )
                      .join(" · ") || "No refunds recorded"}
                  </span>
                </div>
              </div>
            )}
          </Card>

          {canSettle && (
            <Card className={cn("finance-panel finance-operation-card")}>
              <div className={cn("finance-panel-heading")}>
                <div>
                  <span className={cn("finance-overline")}>
                    <Translate text={"TEAM & OPERATOR BALANCES"} />
                  </span>
                  <h2>
                    <Translate text={"Post a settlement"} />
                  </h2>
                  <p>
                    <Translate
                      text={
                        "Record a direct payment against an agency balance."
                      }
                    />
                  </p>
                </div>
                <span className={cn("finance-panel-mark")}>
                  <ShieldCheck size={17} />
                </span>
              </div>
              <div className={cn("finance-entry-grid")}>
                <label>
                  <Translate text={"Settlement party"} />
                  <select
                    value={party}
                    onChange={(event) => {
                      const next = event.target.value as "AGENT" | "OPERATOR";
                      setParty(next);
                      setPartyId(
                        next === "OPERATOR" ? (user?.agencyId ?? "") : "",
                      );
                    }}
                  >
                    <option value="AGENT">
                      <Translate text={"Employee commission"} />
                    </option>
                    <option value="OPERATOR">
                      <Translate text={"Trip agency / operator"} />
                    </option>
                  </select>
                </label>
                {party === "AGENT" ? (
                  <label>
                    <Translate text={"Team member"} />
                    <select
                      value={partyId}
                      onChange={(event) => setPartyId(event.target.value)}
                    >
                      <option value="">
                        <Translate text={"Select an agent"} />
                      </option>
                      {agents.map((agent) => (
                        <option key={agent.id} value={agent.id}>
                          {agent.firstName} {agent.lastName}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label>
                    <Translate text={"Operator agency"} />
                    <input value={user?.agencyName ?? ""} readOnly />
                  </label>
                )}
                <label>
                  <Translate text={"Amount"} />
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={formAmount}
                    onChange={(event) => setFormAmount(event.target.value)}
                    placeholder="0.00"
                  />
                </label>
                <label>
                  <Translate text={"Method"} />
                  <select
                    value={method}
                    onChange={(event) =>
                      setMethod(event.target.value as FinanceMethodValue)
                    }
                  >
                    {methods.map((value) => (
                      <option key={value} value={value}>
                        {value.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <Translate text={"Reference"} />
                  <input
                    value={reference}
                    onChange={(event) => setReference(event.target.value)}
                    placeholder="Optional reference"
                  />
                </label>
              </div>
              <div className={cn("finance-button-row")}>
                <Button
                  disabled={busy || !partyId || !(Number(formAmount) > 0)}
                  onClick={() =>
                    void act(
                      () =>
                        postFinanceSettlement({
                          party,
                          partyId,
                          amount: Number(formAmount),
                          method,
                          reference,
                        }),
                      "Settlement posted successfully",
                    )
                  }
                >
                  <ArrowUpRight size={15} />{" "}
                  <Translate text={"Post settlement"} />
                </Button>
              </div>
            </Card>
          )}
        </div>
      </div>
      <div
        hidden={tab !== "policy" && tab !== "ledger"}
        className={cn("finance-lower-grid finance-tab-content")}
      >
        {tab === "policy" && canSettings && (
          <Card
            className={cn("finance-panel finance-policy-card")}
            id="finance-policy"
          >
            <div className={cn("finance-panel-heading")}>
              <div>
                <span className={cn("finance-overline")}>
                  <Translate text={"AGENCY POLICY"} />
                </span>
                <h2>
                  <Translate text={"Tax and commission"} />
                </h2>
                <p>
                  <Translate
                    text={
                      "Set GST and commission for new bookings. Cancellation charges are chosen when a booking is cancelled."
                    }
                  />
                </p>
              </div>
              <Button onClick={() => void saveSettings()} disabled={busy}>
                <Save size={15} /> <Translate text={"Save policy"} />
              </Button>
            </div>
            {user?.role === "SUPER_ADMIN" && (
              <label className={cn("finance-policy-agency")}>
                <Translate text={"Agency"} />
                <select
                  value={agencyId}
                  onChange={(event) => setAgencyId(event.target.value)}
                >
                  <option value="">
                    <Translate text={"Select agency to manage policy"} />
                  </option>
                  {agencies.map((agency) => (
                    <option key={agency.id} value={agency.id}>
                      {agency.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className={cn("finance-entry-grid")}>
              <label>
                <Translate text={"GST rate (%)"} />
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={settings.gstRate}
                  onChange={(event) =>
                    setSettings({ ...settings, gstRate: event.target.value })
                  }
                />
              </label>
              <label>
                <Translate text={"GST basis"} />
                <select
                  value={String(settings.gstAfterDiscount)}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      gstAfterDiscount: event.target.value === "true",
                    })
                  }
                >
                  <option value="true">
                    <Translate text={"After discount"} />
                  </option>
                  <option value="false">
                    <Translate text={"Before discount"} />
                  </option>
                </select>
              </label>
              <label>
                <Translate text={"Commission type"} />
                <select
                  value={settings.commissionType}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      commissionType: event.target
                        .value as FinanceSettings["commissionType"],
                    })
                  }
                >
                  <option value="PERCENTAGE">
                    <Translate text={"Percentage"} />
                  </option>
                  <option value="FIXED">
                    <Translate text={"Fixed per seat"} />
                  </option>
                </select>
              </label>
              <label>
                <Translate text={"Commission value"} />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={settings.commissionValue}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      commissionValue: event.target.value,
                    })
                  }
                />
              </label>
            </div>
          </Card>
        )}
        {tab === "ledger" && (
          <Card
            className={cn("finance-panel finance-ledger-card")}
            id="finance-ledger"
          >
            <div className={cn("finance-panel-heading")}>
              <div>
                <span className={cn("finance-overline")}>
                  <Translate text={"ACCOUNT ACTIVITY"} />
                </span>
                <h2>
                  <Translate text={"Recent ledger entries"} />
                </h2>
                <p>
                  <Translate text={"Latest posted finance movements."} />
                </p>
              </div>
              <span className={cn("finance-record-count")}>
                {ledger.length} <Translate text={"entries"} />
              </span>
            </div>
            <DataTable
              title="Recent ledger entries"
              data={ledger}
              rowKey={(entry) => String(entry.id)}
              loading={loading}
              searchPlaceholder="Search ledger entries"
              columns={[
                {
                  id: "description",
                  header: "Description",
                  render: (entry) => (
                    <Link
                      className="text-link"
                      href={`/dashboard/finance/ledger/${encodeURIComponent(String(entry.id))}`}
                    >
                      {String(
                        entry.description ?? entry.type ?? "Ledger entry",
                      )}
                    </Link>
                  ),
                },
                {
                  id: "date",
                  header: "Date",
                  render: (entry) =>
                    new Date(String(entry.createdAt)).toLocaleDateString(
                      getFormattingLocale(),
                    ),
                },
                {
                  id: "party",
                  header: "Party",
                  render: (entry) => String(entry.party ?? "Account"),
                },
                {
                  id: "amount",
                  header: "Amount",
                  render: (entry) => money(String(entry.amount ?? 0)),
                },
              ]}
            />
          </Card>
        )}
      </div>
    </>
  );
}
