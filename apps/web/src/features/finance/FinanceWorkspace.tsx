"use client";
import { RequiredMark } from "../../ui/RequiredMark";
import {
  useConfirmation,
  type ConfirmationOptions,
} from "../../ui/ConfirmationModal";
import Link from "next/link";
import { DataTable } from "../../ui/DataTable";
import { fetchAllPages } from "../../ui/fetch-all-pages";
import { useTablePageSize } from "../../ui/useTablePageSize";
import { LocalizedValue } from "../../i18n/LocalizedValue";
import { localizeText } from "../../i18n/errors";
import { formatDecimal, getFormattingLocale } from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";

import "../../styles/finance.css";

import { cn } from "../../lib/utils";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FinanceMethod } from "@traos/shared";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Ban,
  BarChart3,
  Building2,
  CalendarDays,
  CreditCard,
  Download,
  FileSpreadsheet,
  FilterX,
  LayoutDashboard,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { PageHeader } from "../../ui/PageHeader";
import { SectionHeader } from "../../ui/SectionHeader";
import { QuickAddOption } from "../../ui/QuickAddOption";
import { QuickTripCreateModal } from "../transport/QuickTripCreateModal";
import { Skeleton } from "../../ui/Skeleton";
import { useAuth } from "../auth/components/AuthProvider";
import {
  cancelBookingFinance,
  financeExportUrl,
  getBookingDiscountCap,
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
  saveBookingDiscountCap,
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
type TransactionDraft = { amount: string; method: FinanceMethodValue };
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
  type: "TOUR" | "TRANSPORT";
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

const validTabs = [
  "overview",
  "reports",
  "payments",
  "ledger",
  "cancellations",
  "policy",
];

export function FinanceWorkspace({ initialTab }: { initialTab?: string } = {}) {
  const tablePageSize = useTablePageSize();
  const { user } = useAuth();
  const confirm = useConfirmation();
  const [tab, setTab] = useState(
    initialTab && validTabs.includes(initialTab) ? initialTab : "overview",
  );

  useEffect(() => {
    const current = new URL(window.location.href);
    const param = current.searchParams.get("tab");
    if (!param || !validTabs.includes(param)) {
      current.searchParams.set("tab", tab);
      window.history.replaceState(null, "", current.pathname + current.search);
    }
    const onPop = () => {
      const popTab = new URLSearchParams(window.location.search).get("tab");
      if (popTab && validTabs.includes(popTab)) {
        setTab(popTab);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [tab]);

  function handleTabChange(nextTab: string) {
    setTab(nextTab);
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set("tab", nextTab);
    window.history.pushState(null, "", nextUrl.pathname + nextUrl.search);
  }
  const reportRequest = useRef(0);
  const reportController = useRef<AbortController | null>(null);
  const [reportSearch, setReportSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [reportStatus, setReportStatus] = useState("");
  const [reportPosition, setReportPosition] = useState({ scope: "", page: 1 });
  const branchScoped = user?.roleScope === "BRANCH";
  const [settings, setSettings] = useState(defaultSettings);
  const [loadedSettingsAgency, setLoadedSettingsAgency] = useState<string | null>(
    null,
  );
  const [settingsLoadError, setSettingsLoadError] = useState<{
    agencyId: string;
    message: string;
  } | null>(null);
  const [settingsRetry, setSettingsRetry] = useState(0);
  const [discountCapType, setDiscountCapType] = useState<"FIXED" | "PERCENTAGE">("FIXED");
  const [discountCapValue, setDiscountCapValue] = useState("0");
  const [discountCapReady, setDiscountCapReady] = useState(false);
  const [discountCapLoadError, setDiscountCapLoadError] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [agencyId, setAgencyId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [agentId, setAgentId] = useState("");
  const [tripId, setTripId] = useState("");
  const [datePreset, setDatePreset] = useState<"all" | "7d" | "30d" | "90d" | "custom">("all");
  const [quickTripType, setQuickTripType] = useState<"TRANSPORT" | "TOUR" | null>(null);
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
  const [bookingAmount, setBookingAmount] = useState("");
  const [bookingMethod, setBookingMethod] = useState<FinanceMethodValue>("CASH");
  const [bookingReference, setBookingReference] = useState("");
  const [settlementAmount, setSettlementAmount] = useState("");
  const [settlementMethod, setSettlementMethod] =
    useState<FinanceMethodValue>("CASH");
  const [settlementReference, setSettlementReference] = useState("");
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
  const selectedPolicyAgencyId = user?.agencyId ?? agencyId;
  const policyReady = Boolean(
    selectedPolicyAgencyId &&
      loadedSettingsAgency === selectedPolicyAgencyId,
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
    const selectedAgency = selectedPolicyAgencyId;
    if (loadedSettingsAgency === selectedAgency) return;
    let active = true;
    void getFinanceSettings(user?.role === "SUPER_ADMIN" ? agencyId : undefined)
      .then((value) => {
        if (!active) return;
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
        setLoadedSettingsAgency(selectedAgency);
      })
      .catch((cause) => {
        if (!active) return;
        setSettingsLoadError({
          agencyId: selectedAgency,
          message:
            cause instanceof Error
              ? cause.message
              : localizeText("Unable to load finance policy"),
        });
      });
    return () => {
      active = false;
    };
  }, [
    tab,
    canSettings,
    user?.role,
    user?.agencyId,
    agencyId,
    selectedPolicyAgencyId,
    loadedSettingsAgency,
    settingsRetry,
  ]);

  useEffect(() => {
    if (tab !== "policy" || user?.role !== "AGENCY_ADMIN") return;
    let active = true;
    setDiscountCapReady(false);
    setDiscountCapLoadError("");
    void getBookingDiscountCap()
      .then((value) => {
        if (!active) return;
        setDiscountCapType(value.type);
        setDiscountCapValue(String(value.value));
        setDiscountCapReady(true);
      })
      .catch((cause) => {
        if (!active) return;
        setDiscountCapLoadError(
          cause instanceof Error ? cause.message : "Unable to load discount limit",
        );
      });
    return () => {
      active = false;
    };
  }, [tab, user?.role, user?.agencyId]);

  const dailySales = useMemo(
    () =>
      (reports?.dailySales ?? []).map(
        (day) =>
          [day.day, { value: Number(day.value), count: day.count }] as const,
      ),
    [reports],
  );
  const chartMax = Math.max(1, ...dailySales.map(([, value]) => value.value));
  const maxDailyCount = Math.max(1, ...dailySales.map(([, value]) => value.count));
  const bookingCount = reports?.totals.bookings ?? 0;
  const cancelledCount = reports?.totals.cancellations ?? 0;
  const cancelledPercent = bookingCount
    ? (cancelledCount / bookingCount) * 100
    : 0;

  const branchComparativeData = useMemo(() => {
    const list = branches
      .filter((branch) => !branchId || branch.id === branchId)
      .map((branch) => {
        const summary = reports?.branches.find(
          (row) => row.branchId === branch.id,
        );
        return {
          id: branch.id,
          name: branch.name,
          value: Number(summary?.value ?? 0),
          refunds: Number(summary?.refunds ?? 0),
          bookings: Number(summary?.count ?? 0),
          cancellations: Number(summary?.cancellations ?? 0),
        };
      })
      .filter((b) => b.value > 0 || b.refunds > 0 || b.bookings > 0);
    const maxVal = Math.max(1, ...list.map((b) => Math.max(b.value, b.refunds)));
    return { list, maxVal };
  }, [branches, branchId, reports?.branches]);

  const financialRealization = useMemo(() => {
    const revenue = Number(reports?.totals.revenue ?? 0);
    const refunds = Number(reports?.totals.refunds ?? 0);
    const commission = Number(reports?.totals.commission ?? 0);
    const netRetained = Math.max(0, revenue - refunds - commission);
    const grossBase = Math.max(1, revenue);
    return {
      revenue,
      refunds,
      commission,
      netRetained,
      refundsPct: Math.round((refunds / grossBase) * 100),
      commissionPct: Math.round((commission / grossBase) * 100),
      netRetainedPct: Math.round((netRetained / grossBase) * 100),
    };
  }, [reports?.totals]);

  function applyDatePreset(preset: "all" | "7d" | "30d" | "90d") {
    setDatePreset(preset);
    if (preset === "all") {
      setFrom("");
      setTo("");
      return;
    }
    const days = preset === "7d" ? 7 : preset === "30d" ? 30 : 90;
    const today = new Date();
    setTo(localDate(today));
    today.setDate(today.getDate() - days + 1);
    setFrom(localDate(today));
  }

  function setDateRange(days: number) {
    if (days === 7) setDatePreset("7d");
    else if (days === 30) setDatePreset("30d");
    else if (days === 90) setDatePreset("90d");
    else setDatePreset("custom");
    const today = new Date();
    setTo(localDate(today));
    today.setDate(today.getDate() - days + 1);
    setFrom(localDate(today));
  }

  function clearFilters() {
    setDatePreset("all");
    setFrom("");
    setTo("");
    setBranchId("");
    setAgentId("");
    setTripId("");
    if (user?.role === "SUPER_ADMIN") setAgencyId("");
  }

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (from || to) count++;
    if (agencyId) count++;
    if (branchId) count++;
    if (agentId) count++;
    if (tripId) count++;
    return count;
  }, [from, to, agencyId, branchId, agentId, tripId]);

  async function act(
    operation: () => Promise<unknown>,
    success: string,
    confirmation?: ConfirmationOptions,
    transaction?: TransactionDraft,
  ) {
    if (busy) return;
    if (
      transaction &&
      (!Number.isFinite(Number(transaction.amount)) ||
        Number(transaction.amount) <= 0)
    ) {
      setError(localizeText("Enter a valid amount greater than zero."));
      return;
    }
    const amount = transaction?.amount ?? "";
    const method = transaction?.method ?? "CASH";
    const prompts: Record<string, ConfirmationOptions> = {
      "Payment recorded successfully": {
        title: "Record payment?",
        description: `${booking?.pnr} · ${money(amount)} · ${method}. Confirm to record this payment.`,
        confirmLabel: "Record payment",
        destructive: false,
      },
      "Refund recorded successfully": {
        title: "Record refund?",
        description: `${booking?.pnr} · ${money(amount)} · ${method}. Confirm to record this refund.`,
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
        description: `${party} · ${money(amount)} · ${method}. Confirm to post this settlement.`,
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
      if (
        success === "Payment recorded successfully" ||
        success === "Refund recorded successfully"
      ) {
        setBookingAmount("");
        setBookingReference("");
      } else if (success === "Settlement posted successfully") {
        setSettlementAmount("");
        setSettlementReference("");
      }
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
      setBookingAmount("");
      setBookingReference("");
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
    if (!policyReady) return;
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

  async function saveDiscountLimit() {
    const value = Number(discountCapValue);
    if (
      !Number.isFinite(value) ||
      value < 0 ||
      (discountCapType === "PERCENTAGE" ? value > 100 : value > 100000)
    ) {
      setError(
        discountCapType === "PERCENTAGE"
          ? "Discount limit must be between 0% and 100%."
          : "Discount limit must be between ₹0 and ₹100,000.",
      );
      return;
    }
    await act(
      () => saveBookingDiscountCap({ type: discountCapType, value }),
      "Discount limit saved",
      {
        title: "Save booking discount limit?",
        description: `New bookings will allow discounts up to ${discountCapType === "PERCENTAGE" ? `${formatDecimal(value)}%` : money(value)}. Existing bookings are not changed.`,
        confirmLabel: "Save limit",
        destructive: false,
      },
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
        eyebrow="FINANCE"
        title="Finance & reports"
        description={
          branchScoped
            ? "Monitor collections, bookings and finance within your assigned branch."
            : "Monitor agency finances and compare performance across branches."
        }
      />
      <div className="workspace-tabs" role="tablist" aria-label="Finance sections">
        {[
          { id: "overview", label: "Overview", icon: LayoutDashboard },
          { id: "reports", label: "Reports & bookings", icon: FileSpreadsheet },
          { id: "payments", label: "Payments & settlements", icon: Banknote },
          { id: "ledger", label: "Ledger", icon: Wallet },
          ...(user?.permissions.includes("finance:cancel")
            ? [{ id: "cancellations", label: "Cancellations", icon: Ban }]
            : []),
          ...(canSettings
            ? [{ id: "policy", label: "Agency policy", icon: SlidersHorizontal }]
            : []),
        ].map((item) => {
          const Icon = item.icon;
          const isActive = tab === item.id;
          return (
            <button
              type="button"
              role="tab"
              key={item.id}
              aria-selected={isActive}
              aria-current={isActive ? "page" : undefined}
              tabIndex={isActive ? 0 : -1}
              onClick={() => handleTabChange(item.id)}
            >
              <Icon size={16} />
              <Translate text={item.label} />
            </button>
          );
        })}
      </div>

      {tab === "overview" && (
        <div className={cn("dashboard-stats finance-stat-grid finance-stat-single-row")}>
          {stats.map(({ label, value, detail, icon: Icon, color }) => (
            <Card className={cn("finance-stat-card")} key={label}>
              <div className={cn(`finance-stat-icon ${color}`)}>
                <Icon size={18} />
              </div>
              <div className={cn("finance-stat-copy")}>
                <span>{label}</span>
                <strong>
                  {loading ? <Skeleton className="skeleton-value" /> : value}
                </strong>
                <small>{detail}</small>
              </div>
            </Card>
          ))}
        </div>
      )}

      {tab === "cancellations" &&
        user?.permissions.includes("finance:cancel") && (
          <CancellationRequests filters={{ ...filters, from, to }} />
        )}
      {["overview", "reports", "payments", "ledger"].includes(tab) && (
        <div className={cn("finance-toolbar-card")}>
          <div className={cn("finance-toolbar-header")}>
            <div className={cn("finance-toolbar-left")}>
              <div className={cn("finance-presets")} aria-label="Date presets" role="group">
                <button
                  type="button"
                  className={cn("finance-preset-btn", datePreset === "all" || (!from && !to) ? "active" : "")}
                  aria-pressed={datePreset === "all" || (!from && !to)}
                  onClick={() => applyDatePreset("all")}
                >
                  <Translate text={"All time"} />
                </button>
                <button
                  type="button"
                  className={cn("finance-preset-btn", datePreset === "7d" ? "active" : "")}
                  aria-pressed={datePreset === "7d"}
                  onClick={() => applyDatePreset("7d")}
                >
                  7 days
                </button>
                <button
                  type="button"
                  className={cn("finance-preset-btn", datePreset === "30d" ? "active" : "")}
                  aria-pressed={datePreset === "30d"}
                  onClick={() => applyDatePreset("30d")}
                >
                  30 days
                </button>
                <button
                  type="button"
                  className={cn("finance-preset-btn", datePreset === "90d" ? "active" : "")}
                  aria-pressed={datePreset === "90d"}
                  onClick={() => applyDatePreset("90d")}
                >
                  90 days
                </button>
              </div>

              {activeFiltersCount > 0 && (
                <div className={cn("finance-active-badge")}>
                  <span className={cn("finance-active-dot")} />
                  <span>
                    {activeFiltersCount}{" "}
                    {activeFiltersCount === 1 ? (
                      <Translate text={"filter active"} />
                    ) : (
                      <Translate text={"filters active"} />
                    )}
                  </span>
                </div>
              )}
            </div>

            <div className={cn("finance-toolbar-actions")}>
              {activeFiltersCount > 0 && (
                <button
                  className={cn("finance-clear-btn")}
                  type="button"
                  onClick={clearFilters}
                  title="Clear all filters"
                >
                  <FilterX size={14} />
                  <Translate text={"Clear filters"} />
                </button>
              )}

              <Button
                variant="secondary"
                className={cn("finance-action-btn")}
                onClick={() => void refresh()}
                disabled={loading}
              >
                <RefreshCw
                  size={14}
                  className={cn(loading ? "finance-spin" : "")}
                />{" "}
                <Translate text={"Refresh"} />
              </Button>

              <div className={cn("finance-export-group")}>
                <a
                  className={cn("button button-secondary finance-action-btn")}
                  href={financeExportUrl(
                    "excel",
                    from,
                    to,
                    filters,
                    tab === "cancellations"
                      ? { reportType: "cancellations" }
                      : { search: debouncedSearch, status: reportStatus },
                  )}
                  title="Export to Excel"
                >
                  <FileSpreadsheet size={14} />
                  <span><Translate text={"Export Excel"} /></span>
                </a>
                <a
                  className={cn("button button-secondary finance-action-btn")}
                  href={financeExportUrl(
                    "pdf",
                    from,
                    to,
                    filters,
                    tab === "cancellations"
                      ? { reportType: "cancellations" }
                      : { search: debouncedSearch, status: reportStatus },
                  )}
                  title="Export to PDF"
                >
                  <Download size={14} />
                  <span><Translate text={"Export PDF"} /></span>
                </a>
              </div>
            </div>
          </div>

          <div className={cn("finance-filters-grid")}>
            <label className={cn("finance-filter-field")}>
              <span className={cn("finance-field-label")}>
                <CalendarDays size={13} />
                <Translate text={"Date from"} />
              </span>
              <input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(event) => {
                  setDatePreset("custom");
                  setFrom(event.target.value);
                }}
              />
            </label>
            <label className={cn("finance-filter-field")}>
              <span className={cn("finance-field-label")}>
                <CalendarDays size={13} />
                <Translate text={"Date to"} />
              </span>
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(event) => {
                  setDatePreset("custom");
                  setTo(event.target.value);
                }}
              />
            </label>
            {user?.role === "SUPER_ADMIN" && (
              <label className={cn("finance-filter-field")}>
                <span className={cn("finance-field-label")}>
                  <Building2 size={13} />
                  <Translate text={"Agency"} />
                </span>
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
              <label className={cn("finance-filter-field")}>
                <span className={cn("finance-field-label")}>
                  <Building2 size={13} />
                  <Translate text={"Branch"} />
                </span>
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
            <label className={cn("finance-filter-field")}>
              <span className={cn("finance-field-label")}>
                <Users size={13} />
                <Translate text={"Team member"} />
              </span>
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
            <label className={cn("finance-filter-field finance-filter-field-wide")}>
              <span className={cn("finance-field-label")}>
                <SlidersHorizontal size={13} />
                <Translate text={"Trip or tour package"} />
              </span>
              <select
                value={tripId}
                onChange={(event) => {
                  if (event.target.value === "__add_trip__" || event.target.value === "__add_tour__") {
                    setQuickTripType(event.target.value === "__add_tour__" ? "TOUR" : "TRANSPORT");
                    return;
                  }
                  setTripId(event.target.value);
                }}
              >
                <option value="">
                  <Translate text={"All normal trips & tour packages"} />
                </option>
                {trips
                  .filter(
                    (trip) =>
                      (!branchId || trip.branchId === branchId) &&
                      (!optionAgencyId || trip.agencyId === optionAgencyId),
                  )
                  .map((trip) => (
                    <option key={trip.id} value={trip.id}>
                      {trip.type === "TOUR" ? "Tour package" : "Normal trip"} · {trip.route.name} ·{" "}
                      {new Date(trip.travelDate).toLocaleDateString(
                        getFormattingLocale(),
                      )}
                    </option>
                  ))}
                {(user?.role === "SUPER_ADMIN" || user?.permissions.includes("trip:create")) && (
                  <>
                    <QuickAddOption resource="trip" />
                    <QuickAddOption resource="tour" />
                  </>
                )}
              </select>
            </label>
          </div>
        </div>
      )}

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

      <div
        hidden={tab !== "overview"}
        className={cn("finance-chart-grid")}
        id="finance-overview"
      >
        <Card className={cn("finance-panel finance-revenue-panel")}>
          <SectionHeader
            eyebrow={<Translate text={"PERFORMANCE"} />}
            title={<Translate text={"Booking value trend"} />}
            description={
              <Translate
                text={"Daily confirmed booking value for the selected filters."}
              />
            }
            action={
              <span className={cn("finance-panel-mark")}>
                <Activity size={17} />
              </span>
            }
          />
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
              {loading ? (
                <Skeleton className="skeleton-title" />
              ) : (
                <LocalizedValue value="No bookings match these filters yet." />
              )}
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

        <Card className={cn("finance-panel finance-volume-panel")}>
          <SectionHeader
            eyebrow={<Translate text={"ACTIVITY"} />}
            title={<Translate text={"Daily booking volume"} />}
            description={
              <Translate
                text={"Daily passenger ticket transaction volume for the selected filters."}
              />
            }
            action={
              <span className={cn("finance-panel-mark")}>
                <BarChart3 size={17} />
              </span>
            }
          />
          {dailySales.length ? (
            <div className={cn("finance-line-chart-wrap")}>
              <svg
                className={cn("finance-line-chart")}
                viewBox="0 0 720 230"
                role="img"
                aria-label="Daily booking volume"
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
                {dailySales.map(([day, value], index) => {
                  const totalBars = dailySales.length;
                  const availableWidth = 650;
                  const slotWidth = totalBars === 1 ? availableWidth : availableWidth / totalBars;
                  const barWidth = Math.max(6, Math.min(26, slotWidth * 0.7));
                  const x = 48 + index * (totalBars === 1 ? 312 : (availableWidth - barWidth) / (totalBars - 1 || 1));
                  const barHeight = Math.max(
                    value.count > 0 ? 6 : 2,
                    (value.count / maxDailyCount) * 150,
                  );
                  const y = 190 - barHeight;
                  return (
                    <rect
                      key={day}
                      x={x}
                      y={y}
                      width={barWidth}
                      height={barHeight}
                      className={cn("finance-volume-bar")}
                    >
                      <title>
                        {day}: {value.count} bookings ({money(value.value)})
                      </title>
                    </rect>
                  );
                })}
              </svg>
              <div className={cn("finance-chart-labels")}>
                {dailySales
                  .filter(
                    (_, index) =>
                      index === 0 ||
                      index === dailySales.length - 1 ||
                      index % Math.max(1, Math.ceil(dailySales.length / 5)) === 0,
                  )
                  .map(([day]) => (
                    <span key={day}>
                      {new Date(`${day}T00:00:00`).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  ))}
              </div>
            </div>
          ) : (
            <div className={cn("finance-chart-empty")}>
              {loading ? (
                <Skeleton className="skeleton-title" />
              ) : (
                <LocalizedValue value="No booking activity recorded for this period." />
              )}
            </div>
          )}
          <div className={cn("finance-chart-footnote")}>
            <span>
              <i className={cn("finance-legend-dot")} style={{ background: "#2563eb" }} />{" "}
              <Translate text={"Bookings count"} />
            </span>
            <span>
              <Translate text={"Peak day:"} />{" "}
              {maxDailyCount} <Translate text={"bookings"} />
            </span>
          </div>
        </Card>

        <Card className={cn("finance-panel finance-mix-panel")}>
          <SectionHeader
            eyebrow={<Translate text={"CASH FLOW"} />}
            title={<Translate text={"Financial mix"} />}
            description={
              <Translate text={"Collections and deductions at a glance."} />
            }
            action={
              <span className={cn("finance-panel-mark")}>
                <Wallet size={17} />
              </span>
            }
          />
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

        <Card className={cn("finance-panel finance-margin-panel")}>
          <SectionHeader
            eyebrow={<Translate text={"REALIZATION"} />}
            title={<Translate text={"Revenue allocation & net realization"} />}
            description={
              <Translate
                text={"Distribution of gross booking intake across commissions, refunds, and retained earnings."}
              />
            }
            action={
              <span className={cn("finance-panel-mark")}>
                <TrendingUp size={17} />
              </span>
            }
          />
          <div className="finance-realization-breakdown">
            <div className="finance-mix-total">
              <span>
                <Translate text={"Retained net margin"} />
              </span>
              <strong style={{ color: "var(--brand, #059669)" }}>
                {money(financialRealization.netRetained)}
              </strong>
            </div>
            <div
              className="finance-realization-track"
              title={`Retained: ${financialRealization.netRetainedPct}%, Commission: ${financialRealization.commissionPct}%, Refunds: ${financialRealization.refundsPct}%`}
            >
              <div
                style={{
                  width: `${Math.max(financialRealization.netRetained > 0 ? 5 : 0, financialRealization.netRetainedPct)}%`,
                  background: "#059669",
                }}
              />
              <div
                style={{
                  width: `${Math.max(financialRealization.commission > 0 ? 3 : 0, financialRealization.commissionPct)}%`,
                  background: "#f59e0b",
                }}
              />
              <div
                style={{
                  width: `${Math.max(financialRealization.refunds > 0 ? 3 : 0, financialRealization.refundsPct)}%`,
                  background: "#dc2626",
                }}
              />
            </div>
            <div className="finance-realization-pills">
              <div className="finance-realization-pill">
                <span
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    background: "#059669",
                  }}
                />
                <div>
                  <small style={{ color: "var(--muted)", display: "block" }}>
                    Retained Earnings
                  </small>
                  <strong>{money(financialRealization.netRetained)}</strong>{" "}
                  <span style={{ fontSize: "11px", color: "var(--muted)" }}>
                    ({financialRealization.netRetainedPct}%)
                  </span>
                </div>
              </div>
              <div className="finance-realization-pill">
                <span
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    background: "#f59e0b",
                  }}
                />
                <div>
                  <small style={{ color: "var(--muted)", display: "block" }}>
                    Commissions Paid
                  </small>
                  <strong>{money(financialRealization.commission)}</strong>{" "}
                  <span style={{ fontSize: "11px", color: "var(--muted)" }}>
                    ({financialRealization.commissionPct}%)
                  </span>
                </div>
              </div>
              <div className="finance-realization-pill">
                <span
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    background: "#dc2626",
                  }}
                />
                <div>
                  <small style={{ color: "var(--muted)", display: "block" }}>
                    Refunds Processed
                  </small>
                  <strong>{money(financialRealization.refunds)}</strong>{" "}
                  <span style={{ fontSize: "11px", color: "var(--muted)" }}>
                    ({financialRealization.refundsPct}%)
                  </span>
                </div>
              </div>
              <div className="finance-realization-pill">
                <span
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    background: "#2563eb",
                  }}
                />
                <div>
                  <small style={{ color: "var(--muted)", display: "block" }}>
                    Total Gross Inflow
                  </small>
                  <strong>{money(financialRealization.revenue)}</strong>
                </div>
              </div>
            </div>
          </div>
          <div className={cn("finance-chart-footnote")}>
            <span>
              <CreditCard size={13} style={{ display: "inline", verticalAlign: "middle" }} />{" "}
              <Translate text={"Operating margin health"} />
            </span>
            <span>
              {financialRealization.netRetainedPct}% <Translate text={"retained"} />
            </span>
          </div>
        </Card>

        <Card className={cn("finance-panel finance-branch-comp-panel")}>
          <SectionHeader
            eyebrow={<Translate text={"BRANCH PERFORMANCE"} />}
            title={<Translate text={"Branch revenue & refund distribution"} />}
            description={
              <Translate
                text={"Comparative gross collections vs refunds recorded by branch."}
              />
            }
            action={
              <span className={cn("finance-panel-mark")}>
                <Building2 size={17} />
              </span>
            }
          />
          {branchComparativeData.list.length > 0 ? (
            <div className="finance-branch-bars">
              {branchComparativeData.list.slice(0, 6).map((item) => {
                const revWidth = Math.max(item.value > 0 ? 4 : 0, (item.value / branchComparativeData.maxVal) * 100);
                const refWidth = Math.max(item.refunds > 0 ? 4 : 0, (item.refunds / branchComparativeData.maxVal) * 100);
                return (
                  <div key={item.id} className="finance-branch-bar-item">
                    <div className="finance-branch-bar-header">
                      <strong>{item.name}</strong>
                      <span style={{ fontSize: "12px", color: "var(--muted)" }}>
                        {money(item.value)} · {item.bookings} bookings
                      </span>
                    </div>
                    <div className="finance-branch-bar-dual">
                      <div className="finance-branch-bar-track" title={`Collected: ${money(item.value)}`}>
                        <div
                          className="finance-branch-bar-fill-rev"
                          style={{ width: `${revWidth}%` }}
                        />
                      </div>
                      {item.refunds > 0 && (
                        <div className="finance-branch-bar-track" title={`Refunded: ${money(item.refunds)}`}>
                          <div
                            className="finance-branch-bar-fill-ref"
                            style={{ width: `${refWidth}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={cn("finance-chart-empty")}>
              {loading ? (
                <Skeleton className="skeleton-title" />
              ) : (
                <LocalizedValue value="No branch transactions found for the selected period." />
              )}
            </div>
          )}
          <div className={cn("finance-chart-footnote")}>
            <span>
              <i className={cn("finance-legend-dot")} style={{ background: "#059669" }} />{" "}
              <Translate text={"Collected"} />
            </span>
            <span>
              <i className={cn("finance-legend-dot")} style={{ background: "#dc2626" }} />{" "}
              <Translate text={"Refunded"} />
            </span>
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
            mobileCards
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
          <SectionHeader
            eyebrow={<Translate text={"TRANSACTIONS"} />}
            title={<Translate text={"Recent bookings"} />}
            description={
              <Translate
                text={
                  "Booking amounts, tax and commission for the selected period."
                }
              />
            }
            action={
              <span className={cn("finance-record-count")}>
                {reports?.meta.total ?? 0} <Translate text={"records"} />
              </span>
            }
          />
          <DataTable
            mobileCards
            title="Recent bookings"
            exportRows={(scope) => fetchAllPages(async (nextPage) => {
              const result = await getFinanceReports(
                scope === "filtered" ? from || undefined : undefined,
                scope === "filtered" ? to || undefined : undefined,
                scope === "filtered" ? filters : {},
                { page: nextPage, limit: 100, search: scope === "filtered" ? reportSearch : "", status: scope === "filtered" ? reportStatus : "", timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
              );
              return { data: result.bookings, meta: result.meta };
            })}
            externalFiltersActive={Boolean(from || to || reportSearch || reportStatus || Object.values(filters).some(Boolean))}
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
            renderRow={(row: FinanceBooking, selectionCell) => (
              <tr key={row.id}>
                {selectionCell}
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
        <SectionHeader
          id="finance-actions"
          eyebrow={<Translate text={"FINANCE OPERATIONS"} />}
          title={<Translate text={"Payments, refunds and settlements"} />}
          description={
            <Translate
              text={"Record manual transactions and manage your agency policy."}
            />
          }
        />
        <div className={cn("finance-workflow-grid")}>
          <Card className={cn("finance-panel finance-operation-card")}>
            <SectionHeader
              eyebrow={<Translate text={"BOOKING COLLECTIONS"} />}
              title={<Translate text={"Payment & refund records"} />}
              description={
                <Translate
                  text={
                    "Find a booking to record a payment, cancellation or refund."
                  }
                />
              }
              action={
                <span className={cn("finance-panel-mark")}>
                  <Banknote size={17} />
                </span>
              }
            />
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
                    <span className="field-caption">
                      <Translate text={"Amount"} />
                      <RequiredMark required />
                    </span>
                    <input
                      required
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={bookingAmount}
                      onChange={(event) => setBookingAmount(event.target.value)}
                      placeholder="0.00"
                    />
                  </label>
                  <label>
                    <Translate text={"Method"} />
                    <select
                      value={bookingMethod}
                      onChange={(event) =>
                        setBookingMethod(event.target.value as FinanceMethodValue)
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
                      value={bookingReference}
                      onChange={(event) => setBookingReference(event.target.value)}
                      placeholder="Optional receipt/reference"
                    />
                  </label>
                </div>
                <div className={cn("finance-button-row")}>
                  <Button
                    disabled={
                      busy ||
                      !(Number(bookingAmount) > 0) ||
                      booking.status !== "CONFIRMED"
                    }
                    onClick={() =>
                      void act(
                        () =>
                          recordBookingPayment(booking.id, {
                            amount: Number(bookingAmount),
                            method: bookingMethod,
                            reference: bookingReference,
                          }),
                        "Payment recorded successfully",
                        undefined,
                        { amount: bookingAmount, method: bookingMethod },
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
                      !(Number(bookingAmount) > 0) ||
                      Number(bookingAmount) > refundRemaining
                    }
                    onClick={() =>
                      void act(
                        () =>
                          recordBookingRefund(booking.id, {
                            amount: Number(bookingAmount),
                            method: bookingMethod,
                            reference: bookingReference,
                          }),
                        "Refund recorded successfully",
                        undefined,
                        { amount: bookingAmount, method: bookingMethod },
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
              <SectionHeader
                eyebrow={<Translate text={"TEAM & OPERATOR BALANCES"} />}
                title={<Translate text={"Post a settlement"} />}
                description={
                  <Translate
                    text={"Record a direct payment against an agency balance."}
                  />
                }
                action={
                  <span className={cn("finance-panel-mark")}>
                    <ShieldCheck size={17} />
                  </span>
                }
              />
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
                  <span className="field-caption">
                    <Translate text={"Amount"} />
                    <RequiredMark required />
                  </span>
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={settlementAmount}
                    onChange={(event) => setSettlementAmount(event.target.value)}
                    placeholder="0.00"
                  />
                </label>
                <label>
                  <Translate text={"Method"} />
                  <select
                    value={settlementMethod}
                    onChange={(event) =>
                      setSettlementMethod(
                        event.target.value as FinanceMethodValue,
                      )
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
                    value={settlementReference}
                    onChange={(event) =>
                      setSettlementReference(event.target.value)
                    }
                    placeholder="Optional reference"
                  />
                </label>
              </div>
              <div className={cn("finance-button-row")}>
                <Button
                  disabled={busy || !partyId || !(Number(settlementAmount) > 0)}
                  onClick={() =>
                    void act(
                      () =>
                        postFinanceSettlement({
                          party,
                          partyId,
                          amount: Number(settlementAmount),
                          method: settlementMethod,
                          reference: settlementReference,
                        }),
                      "Settlement posted successfully",
                      undefined,
                      { amount: settlementAmount, method: settlementMethod },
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
            aria-busy={Boolean(
              selectedPolicyAgencyId &&
                !policyReady &&
                settingsLoadError?.agencyId !== selectedPolicyAgencyId,
            )}
          >
            <SectionHeader
              eyebrow={<Translate text={"AGENCY POLICY"} />}
              title={<Translate text={"Tax and commission"} />}
              description={
                <Translate
                  text={
                    "Set GST and commission for new bookings. Cancellation charges are chosen when a booking is cancelled."
                  }
                />
              }
              action={
                <Button
                  onClick={() => void saveSettings()}
                  disabled={busy || !policyReady}
                >
                  <Save size={15} /> <Translate text={"Save policy"} />
                </Button>
              }
            />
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
            {selectedPolicyAgencyId && !policyReady &&
              (settingsLoadError?.agencyId === selectedPolicyAgencyId ? (
                <div role="alert">
                  {settingsLoadError.message}{" "}
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setSettingsLoadError(null);
                      setSettingsRetry((value) => value + 1);
                    }}
                  >
                    <Translate text={"Retry"} />
                  </Button>
                </div>
              ) : (
                <div role="status">
                  <Translate text={"Loading finance policy"} />
                </div>
              ))}
            <div className={cn("finance-entry-grid")} hidden={!policyReady}>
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
            {user?.role === "AGENCY_ADMIN" && (
              <section className="finance-discount-policy" aria-labelledby="finance-discount-policy-title">
                <div>
                  <h3 id="finance-discount-policy-title">Booking discount limit</h3>
                  <p>Set the maximum optional discount staff can apply when confirming a booking. A limit of zero disables discounts.</p>
                </div>
                {discountCapLoadError ? (
                  <p role="alert" className="finance-discount-policy-error">{discountCapLoadError}</p>
                ) : (
                  <div className="finance-discount-policy-controls">
                    <label>
                      Limit type
                      <select value={discountCapType} disabled={!discountCapReady} onChange={(event) => setDiscountCapType(event.target.value as "FIXED" | "PERCENTAGE")}>
                        <option value="FIXED">Amount in rupees</option>
                        <option value="PERCENTAGE">Percentage</option>
                      </select>
                    </label>
                    <label>
                      Maximum discount {discountCapType === "PERCENTAGE" ? "(%)" : "(₹)"}
                      <input type="number" min="0" max={discountCapType === "PERCENTAGE" ? 100 : 100000} step="0.01" value={discountCapValue} disabled={!discountCapReady} onChange={(event) => setDiscountCapValue(event.target.value)} />
                    </label>
                    <Button variant="secondary" onClick={() => void saveDiscountLimit()} disabled={busy || !discountCapReady}>
                      <Save size={15} /> Save discount limit
                    </Button>
                  </div>
                )}
              </section>
            )}
          </Card>
        )}
        {tab === "ledger" && (
          <Card
            className={cn("finance-panel finance-ledger-card")}
            id="finance-ledger"
          >
            <SectionHeader
              eyebrow={<Translate text={"ACCOUNT ACTIVITY"} />}
              title={<Translate text={"Recent ledger entries"} />}
              description={
                <Translate text={"Latest posted finance movements."} />
              }
              action={
                <span className={cn("finance-record-count")}>
                  {ledger.length} <Translate text={"entries"} />
                </span>
              }
            />
            <DataTable
              mobileCards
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
      {quickTripType && <QuickTripCreateModal type={quickTripType} onClose={() => setQuickTripType(null)} onCreated={(trip) => { setTrips((rows) => [{ ...trip, branchId: trip.branch.id, agencyId: trip.branch.agencyId }, ...rows]); setTripId(trip.id); setQuickTripType(null); }} />}
    </>
  );
}
