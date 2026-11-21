"use client";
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
import {
  Activity,
  ArrowDownRight,
  ArrowUpDown,
  Banknote,
  Ban,
  Building2,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  FilterX,
  LayoutDashboard,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { PageHeader } from "../../ui/PageHeader";
import { SectionHeader } from "../../ui/SectionHeader";
import dynamic from "next/dynamic";
import { QuickAddOption } from "../../ui/QuickAddOption";
import { Skeleton } from "../../ui/Skeleton";
import { useAuth } from "../auth/components/AuthProvider";
import {
  financeExportUrl,
  getBookingDiscountCap,
  getAgencies,
  getFinancePeople,
  getBranches,
  getFinanceReports,
  getFinanceSettings,
  getTrips,
  saveFinanceSettings,
  saveBookingDiscountCap,
} from "../auth/services/api-client";

const CancellationRequests = dynamic(
  () =>
    import("./CancellationRequests").then((mod) => mod.CancellationRequests),
  {
    loading: () => <Skeleton className="h-64 w-full" />,
    ssr: false,
  },
);
const CommissionWorkspace = dynamic(() => import("./CommissionWorkspace").then((mod) => mod.CommissionWorkspace), { loading: () => <Skeleton className="h-64 w-full" />, ssr: false });

const QuickTripCreateModal = dynamic(
  () =>
    import("../transport/QuickTripCreateModal").then(
      (mod) => mod.QuickTripCreateModal,
    ),
  { ssr: false },
);

type FinanceSettings = {
  gstRate: string;
  gstAfterDiscount: boolean;
  commissionType: "FIXED" | "PERCENTAGE";
  commissionValue: string;
  tiers: { hoursBeforeDeparture: string; feePercent: string }[];
};
type FinanceReport = Awaited<ReturnType<typeof getFinanceReports>>;
type FinanceBooking = FinanceReport["bookings"][number] & {
  branchName?: string | null;
  bookedByName?: string | null;
  bookedById?: string | null;
};
type AgencyOption = { id: string; name: string };
type BranchOption = { id: string; name: string };
type AgentOption = {
  branchId?: string | null;
  branchIds?: string[];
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
const money = (value: number | string) => `₹${formatDecimal(Number(value))}`;
const localDate = (date: Date) => {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
};

type LedgerRecord = {
  id: string;
  agencyId?: string;
  branchId?: string | null;
  branchName?: string | null;
  bookingId?: string | null;
  type?: string;
  party?: string | null;
  partyId?: string | null;
  employeeId?: string | null;
  employeeName?: string | null;
  amount?: number | string;
  description?: string | null;
  createdAt: string | Date;
  booking?: { pnr?: string; branchId?: string | null; bookedById?: string | null } | null;
  branch?: { id?: string; name?: string } | null;
};

type ProcessedLedgerEntry = LedgerRecord & {
  debit: number;
  credit: number;
  runningBalance: number;
};

function getVoucherTypeMeta(type: string, rawAmt: number) {
  switch (type) {
    case "PAYMENT":
      return {
        label: "Receipt",
        badgeClass: "ledger-badge-credit",
        effect: "Credit (Cr)",
      };
    case "REFUND":
      return {
        label: "Refund",
        badgeClass: "ledger-badge-debit",
        effect: "Debit (Dr)",
      };
    case "COMMISSION":
      return {
        label: "Commission",
        badgeClass: "ledger-badge-amber",
        effect: "Debit (Dr)",
      };
    case "COMMISSION_REVERSAL":
      return {
        label: "Comm. Reversal",
        badgeClass: "ledger-badge-teal",
        effect: "Credit (Cr)",
      };
    case "COMMISSION_ADJUSTMENT":
      return {
        label: "Comm. Adjustment",
        badgeClass: rawAmt >= 0 ? "ledger-badge-amber" : "ledger-badge-teal",
        effect: rawAmt >= 0 ? "Debit (Dr)" : "Credit (Cr)",
      };
    case "SETTLEMENT":
      return {
        label: "Settlement",
        badgeClass: "ledger-badge-debit",
        effect: "Debit (Dr)",
      };
    case "OPERATOR_PAYABLE":
      return rawAmt < 0
        ? {
            label: "Operator Adj.",
            badgeClass: "ledger-badge-teal",
            effect: "Credit (Cr)",
          }
        : {
            label: "Operator Payable",
            badgeClass: "ledger-badge-blue",
            effect: "Debit (Dr)",
          };
    default:
      return {
        label: (type || "VOUCHER").replaceAll("_", " "),
        badgeClass: "ledger-badge-neutral",
        effect: rawAmt >= 0 ? "Credit (Cr)" : "Debit (Dr)",
      };
  }
}

const validTabs = [
  "overview",
  "reports",
  "commission",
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
  const [reportSort, setReportSort] = useState<{ id: string; direction: "asc" | "desc" }>({
    id: "",
    direction: "asc",
  });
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
  const [discountEnabled, setDiscountEnabled] = useState(false);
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
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activePolicySection, setActivePolicySection] = useState<
    "tax" | "commission" | "cancellation" | "discount"
  >("tax");

  const canSettings =
    user?.role === "SUPER_ADMIN" ||
    (user?.roleScope === "AGENCY" &&
      user?.permissions.includes("finance:settings"));
  const selectedPolicyAgencyId = user?.agencyId ?? agencyId;
  const policyReady = Boolean(
    selectedPolicyAgencyId &&
      loadedSettingsAgency === selectedPolicyAgencyId,
  );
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
        setDiscountEnabled(value.enabled);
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

  const bookingCount = reports?.totals.bookings ?? 0;
  const cancelledCount = reports?.totals.cancellations ?? 0;
  const cancelledPercent = bookingCount
    ? (cancelledCount / bookingCount) * 100
    : 0;

  const branchTableData = useMemo(() => {
    const selectedAgent = agents.find((a) => a.id === agentId);
    const selectedTrip = trips.find((t) => t.id === tripId);
    return branches
      .filter((branch) => {
        if (branchId && branch.id !== branchId) return false;
        if (
          agentId &&
          selectedAgent?.branchId &&
          branch.id !== selectedAgent.branchId
        )
          return false;
        if (
          tripId &&
          selectedTrip?.branchId &&
          branch.id !== selectedTrip.branchId
        )
          return false;
        return true;
      })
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
      });
  }, [branches, branchId, agentId, agents, tripId, trips, reports?.branches]);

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
    setReportStatus("");
    setReportSort({ id: "", direction: "asc" });
    if (user?.role === "SUPER_ADMIN") setAgencyId("");
  }

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (from || to) count++;
    if (agencyId) count++;
    if (branchId) count++;
    if (agentId) count++;
    if (tripId) count++;
    if (reportStatus) count++;
    if (reportSort.id) count++;
    return count;
  }, [from, to, agencyId, branchId, agentId, tripId, reportStatus, reportSort.id]);

  const ledgerProcessed: ProcessedLedgerEntry[] = useMemo(() => {
    const rawList = (ledger as unknown as LedgerRecord[]) ?? [];
    if (!rawList.length) return [];

    // Chronological sort ascending to calculate running balance from oldest to newest
    const chronological = [...rawList].sort(
      (a, b) =>
        new Date(String(a.createdAt)).getTime() -
        new Date(String(b.createdAt)).getTime(),
    );

    let cumulative = 0;
    const balanceMap = new Map<
      string,
      { debit: number; credit: number; runningBalance: number }
    >();

    for (const entry of chronological) {
      const rawAmt = Number(entry.amount ?? 0);
      const type = String(entry.type ?? "");
      const abs = Math.abs(rawAmt);

      let debit = 0;
      let credit = 0;

      if (type === "PAYMENT" || type === "COMMISSION_REVERSAL" || (type === "COMMISSION_ADJUSTMENT" && rawAmt < 0)) {
        credit = abs;
      } else if (
        type === "REFUND" ||
        type === "COMMISSION" ||
        type === "SETTLEMENT" || (type === "COMMISSION_ADJUSTMENT" && rawAmt >= 0)
      ) {
        debit = abs;
      } else if (type === "OPERATOR_PAYABLE") {
        if (rawAmt < 0) credit = abs;
        else debit = abs;
      } else {
        if (rawAmt >= 0) credit = abs;
        else debit = abs;
      }

      cumulative += (credit - debit);
      balanceMap.set(String(entry.id), {
        debit,
        credit,
        runningBalance: cumulative,
      });
    }

    return rawList.map((entry) => ({
      ...entry,
      ...(balanceMap.get(String(entry.id)) ?? {
        debit: 0,
        credit: 0,
        runningBalance: 0,
      }),
    }));
  }, [ledger]);

  const ledgerTotals = useMemo(() => {
    let credit = 0;
    let debit = 0;
    for (const row of ledgerProcessed) {
      credit += row.credit;
      debit += row.debit;
    }
    return {
      credit,
      debit,
      net: credit - debit,
      count: ledgerProcessed.length,
    };
  }, [ledgerProcessed]);

  async function act(
    operation: () => Promise<unknown>,
    success: string,
    confirmation?: ConfirmationOptions,
  ) {
    if (busy) return;
    if (
      !(await confirm(
        confirmation ?? {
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
    const seenHours = new Set<number>();
    for (const tier of tiers) {
      const h = Number(tier.hoursBeforeDeparture);
      if (seenHours.has(h)) {
        setError(
          localizeText(
            `Duplicate cancellation window: ${h} hours. Each tier must have a unique number of hours before departure.`,
          ),
        );
        return;
      }
      seenHours.add(h);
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

  function addCancellationTier() {
    setSettings((prev) => {
      const existingHours = prev.tiers
        .map((t) => Number(t.hoursBeforeDeparture))
        .filter((n) => !Number.isNaN(n));
      let nextHours = "24";
      if (existingHours.includes(24)) {
        if (!existingHours.includes(48)) nextHours = "48";
        else if (!existingHours.includes(12)) nextHours = "12";
        else if (!existingHours.includes(6)) nextHours = "6";
        else if (!existingHours.includes(0)) nextHours = "0";
        else nextHours = String(Math.max(...existingHours, 0) + 24);
      }
      return {
        ...prev,
        tiers: [
          ...prev.tiers,
          { hoursBeforeDeparture: nextHours, feePercent: "25" },
        ],
      };
    });
  }

  function updateCancellationTier(
    index: number,
    field: "hoursBeforeDeparture" | "feePercent",
    val: string,
  ) {
    setSettings((prev) => {
      const copy = [...prev.tiers];
      copy[index] = { ...copy[index], [field]: val };
      return { ...prev, tiers: copy };
    });
  }

  function removeCancellationTier(index: number) {
    setSettings((prev) => ({
      ...prev,
      tiers: prev.tiers.filter((_, i) => i !== index),
    }));
  }

  function loadStandardCancellationTiers() {
    setSettings((prev) => ({
      ...prev,
      tiers: [
        { hoursBeforeDeparture: "48", feePercent: "10" },
        { hoursBeforeDeparture: "24", feePercent: "25" },
        { hoursBeforeDeparture: "12", feePercent: "50" },
        { hoursBeforeDeparture: "0", feePercent: "100" },
      ],
    }));
  }

  async function saveDiscountLimit() {
    const value = Number(discountCapValue);
    if (
      !Number.isFinite(value) ||
      value < 0 ||
      (discountEnabled && value <= 0) ||
      (discountCapType === "PERCENTAGE" ? value > 100 : value > 100000)
    ) {
      setError(
        discountCapType === "PERCENTAGE"
          ? "Enter a discount limit above 0% and no more than 100%."
          : "Enter a discount limit above ₹0 and no more than ₹100,000.",
      );
      return;
    }
    await act(
      () => saveBookingDiscountCap({ type: discountCapType, value, enabled: discountEnabled }),
      "Discount limit saved",
      {
        title: discountEnabled ? "Enable booking discounts?" : "Disable booking discounts?",
        description: discountEnabled
          ? `New bookings will allow discounts up to ${discountCapType === "PERCENTAGE" ? `${formatDecimal(value)}%` : money(value)}. Existing bookings are not changed.`
          : "Discounts will be unavailable for new bookings. Existing bookings are not changed.",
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
          { id: "commission", label: "Commission", icon: Banknote },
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
      {["overview", "reports", "ledger"].includes(tab) && (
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
                  className="font-medium"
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
                <Translate text={"Employee"} />
              </span>
              <select
                value={agentId}
                onChange={(event) => setAgentId(event.target.value)}
                className="font-medium"
              >
                <option value="">
                  <Translate text={"All employees"} />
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
            {tab === "reports" && (
              <label className={cn("finance-filter-field")}>
                <span className={cn("finance-field-label")}>
                  <CheckCircle2 size={13} />
                  <Translate text={"Status"} />
                </span>
                <select
                  value={reportStatus}
                  onChange={(event) => setReportStatus(event.target.value)}
                  className="font-medium"
                >
                  <option value="">
                    <Translate text={"All statuses"} />
                  </option>
                  <option value="CONFIRMED">
                    <Translate text={"Confirmed"} />
                  </option>
                  <option value="CANCELLED">
                    <Translate text={"Cancelled"} />
                  </option>
                </select>
              </label>
            )}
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
            {tab === "reports" && (
              <>
                <label className={cn("finance-filter-field")}>
                  <span className={cn("finance-field-label")}>
                    <ArrowUpDown size={13} />
                    <Translate text={"Sort by"} />
                  </span>
                  <select
                    value={reportSort.id}
                    onChange={(event) =>
                      setReportSort((current) => ({
                        ...current,
                        id: event.target.value,
                      }))
                    }
                    className="font-medium"
                  >
                    <option value="">
                      <Translate text={"Default order"} />
                    </option>
                    <option value="0">
                      <Translate text={"Booking"} />
                    </option>
                    <option value="branch">
                      <Translate text={"Branch"} />
                    </option>
                    <option value="employee">
                      <Translate text={"Employee"} />
                    </option>
                    <option value="1">
                      <Translate text={"Date"} />
                    </option>
                    <option value="2">
                      <Translate text={"Status"} />
                    </option>
                    <option value="3">
                      <Translate text={"Total"} />
                    </option>
                    <option value="4">
                      <Translate text={"Tax"} />
                    </option>
                    <option value="5">
                      <Translate text={"Commission"} />
                    </option>
                    <option value="6">
                      <Translate text={"Refund"} />
                    </option>
                  </select>
                </label>
                <label className={cn("finance-filter-field")}>
                  <span className={cn("finance-field-label")}>
                    <ArrowUpDown size={13} />
                    <Translate text={"Order by"} />
                  </span>
                  <select
                    value={reportSort.direction}
                    onChange={(event) =>
                      setReportSort((current) => ({
                        ...current,
                        direction: event.target.value as "asc" | "desc",
                      }))
                    }
                    className="font-medium"
                  >
                    <option value="asc">
                      <Translate text={"Ascending"} />
                    </option>
                    <option value="desc">
                      <Translate text={"Descending"} />
                    </option>
                  </select>
                </label>
              </>
            )}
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

      {tab === "overview" && (
        <Card className="finance-panel finance-branch-report">
          <h2>
            <Translate text="Branch performance" />
          </h2>
          <DataTable
            mobileCards
            title="Branch performance"
            manualFiltering
            hideSearch
            externalFiltersActive={Boolean(
              from ||
                to ||
                branchId ||
                agentId ||
                tripId ||
                (user?.role === "SUPER_ADMIN" && agencyId),
            )}
            data={branchTableData}
            rowKey={(row) => row.id}
            loading={loading}
            filters={[
              {
                id: "branch",
                label: "Branch",
                allLabel: "All branches",
                value: branchId,
                onChange: setBranchId,
                options: branches.map((b) => ({ value: b.id, label: b.name })),
              },
              {
                id: "employee",
                label: "Employee",
                allLabel: "All employees",
                value: agentId,
                onChange: setAgentId,
                options: agents.map((a) => ({
                  value: a.id,
                  label: `${a.firstName} ${a.lastName}`.trim() || a.id,
                })),
              },
            ]}
            columns={[
              {
                id: "name",
                header: "Branch",
                sortValue: (row) => row.name,
                render: (row) => row.name,
              },
              {
                id: "count",
                header: "Bookings",
                sortValue: (row) => row.count,
                render: (row) => row.count,
              },
              {
                id: "value",
                header: "Booking value",
                sortValue: (row) => Number(row.value),
                render: (row) => money(row.value),
              },
              {
                id: "refunds",
                header: "Refunds",
                sortValue: (row) => Number(row.refunds),
                render: (row) => money(row.refunds),
              },
            ]}
          />
        </Card>
      )}

      <div
        hidden={tab !== "overview"}
        className={cn("finance-chart-grid")}
        id="finance-overview"
      >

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
                    Commissions Accrued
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
      </div>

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
            hideSortControls
            sort={reportSort}
            onSortChange={setReportSort}
            columns={[
              {
                id: "0",
                header: "Booking",
                sortValue: (row: FinanceBooking) => row.pnr,
              },
              {
                id: "branch",
                header: "Branch",
                sortValue: (row: FinanceBooking) =>
                  row.branchName ??
                  branches.find((b) => b.id === row.branchId)?.name ??
                  "",
              },
              {
                id: "employee",
                header: "Employee",
                sortValue: (row: FinanceBooking) =>
                  row.bookedByName ??
                  agents.find((a) => a.id === row.bookedById)?.firstName ??
                  "",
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
                    className="text-link finance-pnr font-mono font-semibold"
                    href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                  >
                    {row.pnr}
                  </Link>
                </td>
                <td>
                  <span className="font-semibold text-xs text-slate-800">
                    {row.branchName ??
                      branches.find((b) => b.id === row.branchId)?.name ??
                      "Branch"}
                  </span>
                </td>
                <td>
                  <span className="font-medium text-xs text-slate-700">
                    {row.bookedByName ??
                      agents.find((a) => a.id === row.bookedById)?.firstName ??
                      "Assigned Staff"}
                  </span>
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
      {tab === "commission" && <CommissionWorkspace agencies={agencies} branches={branches} agents={agents} />}
      <div
        hidden={tab !== "policy" && tab !== "ledger"}
        className={cn("finance-lower-grid finance-tab-content")}
      >
        {tab === "policy" && canSettings && (
          <div className="finance-policy-workspace">
            <div className="finance-policy-top-bar">
              <div className="finance-policy-top-copy">
                <h2>
                  <Translate text={"Agency policy"} />
                </h2>
                <p>
                  <Translate text={"Choose a section to review and update its rules."} />
                </p>
              </div>
              <div className="finance-policy-top-actions">
                <Button
                  onClick={() => void (activePolicySection === "discount" ? saveDiscountLimit() : saveSettings())}
                  disabled={busy || (activePolicySection === "discount" ? !discountCapReady : !policyReady)}
                >
                  <Translate text={activePolicySection === "discount" ? "Save discount limit" : "Save policy changes"} />
                </Button>
              </div>
            </div>

            {/* Super Admin Agency Switcher */}
            {user?.role === "SUPER_ADMIN" && (
              <div className="finance-agency-picker-card">
                <label>
                  <span><Translate text={"Agency"} /></span>
                  <select
                    value={agencyId}
                    onChange={(event) => setAgencyId(event.target.value)}
                  >
                    <option value="">
                      <Translate text={"Select an agency"} />
                    </option>
                    {agencies.map((agency) => (
                      <option key={agency.id} value={agency.id}>
                        {agency.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {/* Error or Loading Status */}
            {selectedPolicyAgencyId && !policyReady &&
              (settingsLoadError?.agencyId === selectedPolicyAgencyId ? (
                <div role="alert" className="state-message state-error">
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
                <div role="status" className="state-message">
                  <Translate text={"Loading agency finance policies..."} />
                </div>
              ))}

            <div hidden={!policyReady} className="finance-policy-layout">
              <div className="workspace-tabs finance-policy-tabs" role="tablist" aria-label="Policy sections">
                {([
                  { id: "tax", label: "Tax and GST" },
                  { id: "commission", label: "Agent commission" },
                  { id: "cancellation", label: "Cancellation" },
                  ...(user?.role === "AGENCY_ADMIN" ? [{ id: "discount" as const, label: "Booking discounts" }] : []),
                ] as const).map((section) => (
                  <button
                    key={section.id}
                    type="button"
                    id={`policy-tab-${section.id}`}
                    role="tab"
                    aria-controls={`policy-${section.id}`}
                    aria-selected={activePolicySection === section.id}
                    onClick={() => setActivePolicySection(section.id as "tax" | "commission" | "cancellation" | "discount")}
                  >
                    <Translate text={section.label} />
                  </button>
                ))}
              </div>
              <div className="finance-policy-section-content">
              {/* SECTION 1: TAXATION & GST POLICY */}
              {activePolicySection === "tax" && <Card className="finance-panel finance-policy-card" id="policy-tax">
                <div className="finance-policy-card-header">
                  <div className="finance-policy-card-title-group">
                    <div>
                      <h3>
                        <Translate text={"Tax and GST"} />
                      </h3>
                      <p>
                        <Translate
                          text={
                            "Set the GST rate and choose when discounts are deducted."
                          }
                        />
                      </p>
                    </div>
                  </div>
                </div>

                <div className="finance-policy-grid">
                  <div className="finance-policy-field">
                    <div className="finance-policy-field-header">
                      <label className="finance-policy-field-label" htmlFor="policy-gst-rate">
                        <Translate text={"GST rate (%)"} />
                      </label>
                    </div>
                    <input
                      id="policy-gst-rate"
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={settings.gstRate}
                      onChange={(event) =>
                        setSettings({ ...settings, gstRate: event.target.value })
                      }
                      placeholder="e.g. 5"
                    />
                  </div>

                  <div className="finance-policy-field">
                    <div className="finance-policy-field-header">
                      <label className="finance-policy-field-label" htmlFor="policy-gst-basis">
                        <Translate text={"GST calculation basis"} />
                      </label>
                    </div>
                    <select
                      id="policy-gst-basis"
                      value={String(settings.gstAfterDiscount)}
                      onChange={(event) =>
                        setSettings({
                          ...settings,
                          gstAfterDiscount: event.target.value === "true",
                        })
                      }
                    >
                      <option value="true">
                        After discount
                      </option>
                      <option value="false">
                        Before discount
                      </option>
                    </select>
                    <p className="text-[12px] text-slate-500 mt-1">
                      {settings.gstAfterDiscount
                        ? "Tax is calculated on the actual amount payable after promotional or staff discounts."
                        : "Tax is calculated on full seat price before deducting discounts."}
                    </p>
                  </div>
                </div>

              </Card>}

              {/* SECTION 2: AGENT COMMISSION POLICY */}
              {activePolicySection === "commission" && <Card className="finance-panel finance-policy-card" id="policy-commission">
                <div className="finance-policy-card-header">
                  <div className="finance-policy-card-title-group">
                    <div>
                      <h3>
                        <Translate text={"Agent commission"} />
                      </h3>
                      <p>
                        <Translate
                          text={
                            "Set the commission agents earn on confirmed bookings."
                          }
                        />
                      </p>
                    </div>
                  </div>
                </div>

                <div className="finance-policy-grid">
                  <div className="finance-policy-field">
                    <div className="finance-policy-field-header">
                      <label className="finance-policy-field-label" htmlFor="policy-commission-model">
                        <Translate text={"Commission model"} />
                      </label>
                    </div>
                    <select
                      id="policy-commission-model"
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
                        Percentage of fare
                      </option>
                      <option value="FIXED">
                        Fixed amount per seat
                      </option>
                    </select>
                  </div>

                  <div className="finance-policy-field">
                    <div className="finance-policy-field-header">
                      <label className="finance-policy-field-label" htmlFor="policy-commission-value">
                        <Translate
                          text={
                            settings.commissionType === "PERCENTAGE"
                              ? "Commission rate (%)"
                              : "Commission amount (₹ per seat)"
                          }
                        />
                      </label>
                    </div>
                    <input
                      id="policy-commission-value"
                      type="number"
                      min="0"
                      max={settings.commissionType === "PERCENTAGE" ? 100 : 10000}
                      step="0.01"
                      value={settings.commissionValue}
                      onChange={(event) =>
                        setSettings({
                          ...settings,
                          commissionValue: event.target.value,
                        })
                      }
                      placeholder={
                        settings.commissionType === "PERCENTAGE"
                          ? "e.g. 5"
                          : "e.g. 50"
                      }
                    />
                  </div>
                </div>

              </Card>}

              {/* SECTION 3: CANCELLATION CHARGES & REFUND TIERS */}
              {activePolicySection === "cancellation" && <Card className="finance-panel finance-policy-card" id="policy-cancellation">
                <div className="finance-policy-card-header">
                  <div className="finance-policy-card-title-group">
                    <div>
                      <h3>
                        <Translate text={"Cancellation windows"} />
                      </h3>
                      <p>
                        <Translate
                          text={
                            "Set fees according to the time left before departure."
                          }
                        />
                      </p>
                    </div>
                  </div>
                </div>

                <div className="finance-tiers-container">
                  <div className="finance-tiers-list">
                    {settings.tiers.length === 0 ? (
                      <div className="p-8 text-center bg-slate-50 border border-dashed border-slate-300 rounded-xl">
                        <p className="text-sm font-semibold text-slate-700">
                          No cancellation windows defined
                        </p>
                        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                          Without tiers, bookings cancelled at any time are charged 100% cancellation fee by default.
                        </p>
                        <Button
                          variant="secondary"
                          className="mt-4"
                          onClick={() => loadStandardCancellationTiers()}
                        >
                          Load standard template
                        </Button>
                      </div>
                    ) : (
                      <>
                        <div className="finance-tier-columns" aria-hidden="true">
                          <span>Time before departure</span>
                          <span>Cancellation fee</span>
                          <span>Passenger refund</span>
                          <span></span>
                        </div>
                        {settings.tiers.map((tier, index) => {
                          const feeNum = Number(tier.feePercent) || 0;
                          const refundPct = Math.max(0, 100 - feeNum);
                          return (
                            <div key={index} className="finance-tier-item">
                              <label className="finance-tier-control">
                                <span className="finance-tier-mobile-label">Time before departure</span>
                                <span className="finance-tier-input-wrap">
                                  <span className="finance-tier-input-prefix">Over</span>
                                  <input
                                    type="number"
                                    min="0"
                                    max="720"
                                    step="1"
                                    value={tier.hoursBeforeDeparture}
                                    onChange={(event) =>
                                      updateCancellationTier(index, "hoursBeforeDeparture", event.target.value)
                                    }
                                    aria-label={`Hours before departure for cancellation window ${index + 1}`}
                                  />
                                  <span className="finance-tier-input-suffix">hours before</span>
                                </span>
                              </label>
                              <label className="finance-tier-control">
                                <span className="finance-tier-mobile-label">Cancellation fee</span>
                                <span className="finance-tier-input-wrap">
                                  <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    step="0.1"
                                    value={tier.feePercent}
                                    onChange={(event) =>
                                      updateCancellationTier(index, "feePercent", event.target.value)
                                    }
                                    aria-label={`Cancellation fee for window ${index + 1}, percent`}
                                  />
                                  <span className="finance-tier-input-suffix">%</span>
                                </span>
                              </label>
                              <div className="finance-tier-refund">
                                <span className="finance-tier-mobile-label">Passenger refund</span>
                                <span className="finance-tier-refund-value">{refundPct}%</span>
                              </div>
                              <button
                                type="button"
                                className="finance-tier-remove"
                                onClick={() => removeCancellationTier(index)}
                                aria-label={`Remove cancellation window ${index + 1}`}
                                title="Remove window"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          );
                        })}
                      </>
                    )}
                  </div>

                  <div className="finance-tiers-toolbar">
                    <div className="finance-tiers-actions">
                      <Button
                        variant="secondary"
                        onClick={() => addCancellationTier()}
                      >
                        <Translate text={"Add window"} />
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => loadStandardCancellationTiers()}
                      >
                        <Translate text={"Load standard template"} />
                      </Button>
                    </div>
                    {settings.tiers.length > 0 && (
                      <button
                        type="button"
                        className="button button-ghost finance-tiers-clear"
                        onClick={() =>
                          setSettings((prev) => ({ ...prev, tiers: [] }))
                        }
                      >
                        <Translate text={"Clear all"} />
                      </button>
                    )}
                  </div>
                </div>
              </Card>}

              {/* SECTION 4: BOOKING DISCOUNT POLICY */}
              {activePolicySection === "discount" && user?.role === "AGENCY_ADMIN" && (
                <Card className="finance-panel finance-policy-card" id="policy-discount">
                  <div className="finance-policy-card-header">
                    <div className="finance-policy-card-title-group">
                      <div>
                        <h3>
                          <Translate text={"Booking discounts"} />
                        </h3>
                        <p>
                          <Translate
                            text={
                            "Choose whether staff and agents can apply an additional discount to a booking, then set the maximum allowed amount."
                            }
                          />
                        </p>
                      </div>
                    </div>
                  </div>

                  {discountCapLoadError ? (
                    <p role="alert" className="finance-discount-policy-error">
                      {discountCapLoadError}
                    </p>
                  ) : (
                    <div className="finance-policy-grid">
                      <label className={cn("finance-discount-toggle", discountEnabled && "is-enabled")}>
                        <span className="finance-discount-toggle-copy">
                          <strong>Allow booking discounts</strong>
                          <small>{discountEnabled ? "Staff can apply discounts up to the limit below." : "Discounts are currently unavailable for new bookings."}</small>
                        </span>
                        <input
                          type="checkbox"
                          checked={discountEnabled}
                          disabled={!discountCapReady}
                          onChange={(event) => setDiscountEnabled(event.target.checked)}
                        />
                      </label>
                      <div className="finance-policy-field">
                        <div className="finance-policy-field-header">
                      <label className="finance-policy-field-label" htmlFor="policy-discount-type">
                            <Translate text={"Discount limit type"} />
                          </label>
                        </div>
                        <select
                          id="policy-discount-type"
                          value={discountCapType}
                          disabled={!discountCapReady}
                          onChange={(event) =>
                            setDiscountCapType(
                              event.target.value as "FIXED" | "PERCENTAGE",
                            )
                          }
                        >
                          <option value="FIXED">
                            Fixed amount per booking
                          </option>
                          <option value="PERCENTAGE">
                            Percentage of fare
                          </option>
                        </select>
                      </div>

                      <div className="finance-policy-field">
                        <div className="finance-policy-field-header">
                          <label className="finance-policy-field-label" htmlFor="policy-discount-value">
                            <Translate
                              text={
                                discountCapType === "PERCENTAGE"
                                  ? "Maximum discount (%)"
                                  : "Maximum discount (₹)"
                              }
                            />
                          </label>
                        </div>
                        <input
                          id="policy-discount-value"
                          type="number"
                          min={discountEnabled ? "0.01" : "0"}
                          max={discountCapType === "PERCENTAGE" ? 100 : 100000}
                          step="0.01"
                          value={discountCapValue}
                          disabled={!discountCapReady || !discountEnabled}
                          onChange={(event) =>
                            setDiscountCapValue(event.target.value)
                          }
                        />
                      </div>
                    </div>
                  )}
                </Card>
              )}
              </div>
            </div>
          </div>
        )}
        {tab === "ledger" && (
          <div className="finance-ledger-wrapper">
            <div className={cn("dashboard-stats finance-stat-grid finance-ledger-summary-grid")}>
              <Card className={cn("finance-stat-card")}>
                <div className={cn("finance-stat-icon mint")}>
                  <TrendingUp size={18} />
                </div>
                <div className={cn("finance-stat-copy")}>
                  <span><Translate text={"Total Credits (Cr)"} /></span>
                  <strong>{loading ? <Skeleton className="skeleton-value" /> : money(ledgerTotals.credit)}</strong>
                  <small><Translate text={"Receipts & reversals inflow"} /></small>
                </div>
              </Card>
              <Card className={cn("finance-stat-card")}>
                <div className={cn("finance-stat-icon rose")}>
                  <ArrowDownRight size={18} />
                </div>
                <div className={cn("finance-stat-copy")}>
                  <span><Translate text={"Total Debits (Dr)"} /></span>
                  <strong>{loading ? <Skeleton className="skeleton-value" /> : money(ledgerTotals.debit)}</strong>
                  <small><Translate text={"Refunds, comm. & payouts"} /></small>
                </div>
              </Card>
              <Card className={cn("finance-stat-card")}>
                <div className={cn(`finance-stat-icon ${ledgerTotals.net >= 0 ? "teal" : "amber"}`)}>
                  <Wallet size={18} />
                </div>
                <div className={cn("finance-stat-copy")}>
                  <span><Translate text={"Closing Balance"} /></span>
                  <strong>
                    {loading ? (
                      <Skeleton className="skeleton-value" />
                    ) : (
                      `${money(Math.abs(ledgerTotals.net))} ${ledgerTotals.net >= 0 ? "Cr" : "Dr"}`
                    )}
                  </strong>
                  <small>
                    {ledgerTotals.net >= 0 ? (
                      <Translate text={"Net favorable surplus"} />
                    ) : (
                      <Translate text={"Net payable position"} />
                    )}
                  </small>
                </div>
              </Card>
              <Card className={cn("finance-stat-card")}>
                <div className={cn("finance-stat-icon blue")}>
                  <Activity size={18} />
                </div>
                <div className={cn("finance-stat-copy")}>
                  <span><Translate text={"Audit Trail"} /></span>
                  <strong>
                    {loading ? <Skeleton className="skeleton-value" /> : `${ledgerTotals.count} Entries`}
                  </strong>
                  <small><Translate text={"Posted vouchers audited"} /></small>
                </div>
              </Card>
            </div>
            <Card
              className={cn("finance-panel finance-ledger-card")}
              id="finance-ledger"
            >
              <SectionHeader
                eyebrow={<Translate text={"GENERAL LEDGER & AUDIT TRAIL"} />}
                title={<Translate text={"Statement of Accounts & Ledger"} />}
                description={
                  <Translate
                    text={
                      "Double-entry transaction audit trail with posting timestamps, voucher cross-references, Dr/Cr allocation, and running balance."
                    }
                  />
                }
                action={
                  <span className={cn("finance-record-count")}>
                    {ledgerProcessed.length} <Translate text={"vouchers"} />
                  </span>
                }
              />
              <DataTable
                mobileCards
                title="Statement of Accounts & Ledger"
                data={ledgerProcessed}
                rowKey={(entry) => String(entry.id)}
                loading={loading}
                searchPlaceholder="Search by PNR, voucher, narration, party..."
                searchText={(entry) =>
                  [
                    entry.id,
                    entry.description,
                    entry.type,
                    entry.party,
                    entry.branchName,
                    entry.branch?.name,
                    entry.employeeName,
                    entry.booking?.pnr,
                    entry.debit ? `Dr ${entry.debit}` : "",
                    entry.credit ? `Cr ${entry.credit}` : "",
                  ]
                    .filter(Boolean)
                    .join(" ")
                }
                filters={[
                  {
                    id: "branch",
                    label: "Branch",
                    allLabel: "All branches",
                    value: branchId,
                    onChange: setBranchId,
                    options: branches.map((b) => ({ value: b.id, label: b.name })),
                    matches: (row, value) =>
                      !value ||
                      row.branch?.id === value ||
                      row.branchId === value ||
                      row.branchName ===
                        branches.find((b) => b.id === value)?.name,
                  },
                  {
                    id: "employee",
                    label: "Employee",
                    allLabel: "All employees",
                    value: agentId,
                    onChange: setAgentId,
                    options: agents.map((a) => ({
                      value: a.id,
                      label: `${a.firstName} ${a.lastName}`.trim() || a.id,
                    })),
                    matches: (row, value) =>
                      !value ||
                      row.employeeId === value ||
                      (row.booking as Record<string, unknown> | undefined)
                        ?.bookedById === value,
                  },
                  {
                    id: "voucherType",
                    label: "Voucher Type",
                    allLabel: "All voucher types",
                    options: [
                      { value: "PAYMENT", label: "Receipts (PAYMENT)" },
                      { value: "REFUND", label: "Refunds (REFUND)" },
                      { value: "COMMISSION", label: "Agent Commissions" },
                      { value: "COMMISSION_REVERSAL", label: "Commission Reversals" },
                      { value: "COMMISSION_ADJUSTMENT", label: "Commission Adjustments" },
                      { value: "SETTLEMENT", label: "Settlements" },
                      { value: "OPERATOR_PAYABLE", label: "Operator Payables" },
                    ],
                    matches: (row, value) => String(row.type) === value,
                  },
                  {
                    id: "accountingEffect",
                    label: "Accounting Effect",
                    allLabel: "All effects (Cr & Dr)",
                    options: [
                      { value: "CR", label: "Credits only (Cr)" },
                      { value: "DR", label: "Debits only (Dr)" },
                    ],
                    matches: (row, value) => (value === "CR" ? row.credit > 0 : row.debit > 0),
                  },
                ]}
                externalFiltersActive={Boolean(
                  from ||
                    to ||
                    branchId ||
                    agentId ||
                    tripId ||
                    (user?.role === "SUPER_ADMIN" && agencyId),
                )}
                columns={[
                  {
                    id: "date",
                    header: "Posting Date",
                    sortValue: (entry) => new Date(String(entry.createdAt)).getTime(),
                    filterValue: () => "",
                    render: (entry) => {
                      const d = new Date(String(entry.createdAt));
                      return (
                        <div className="ledger-cell-date">
                          <span className="ledger-date-primary">
                            {d.toLocaleDateString(getFormattingLocale(), {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                          <span className="ledger-date-sub">
                            {d.toLocaleTimeString(getFormattingLocale(), {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                      );
                    },
                  },
                  {
                    id: "voucher",
                    header: "Voucher / Ref",
                    sortValue: (entry) => String(entry.id),
                    filterValue: () => "",
                    render: (entry) => (
                      <div className="ledger-cell-voucher">
                        <Link
                          className="text-link ledger-vch-code font-mono"
                          href={`/dashboard/finance/ledger/${encodeURIComponent(String(entry.id))}`}
                          title="View audit voucher record"
                        >
                          VCH-{String(entry.id).slice(0, 8).toUpperCase()}
                        </Link>
                        {entry.booking?.pnr && (
                          <Link
                            className="ledger-pnr-pill font-mono"
                            href={`/dashboard/bookings?search=${encodeURIComponent(entry.booking.pnr)}`}
                            title={`View booking ${entry.booking.pnr}`}
                          >
                            PNR: {entry.booking.pnr}
                          </Link>
                        )}
                      </div>
                    ),
                  },
                  {
                    id: "branch",
                    header: "Branch",
                    sortValue: (entry) =>
                      entry.branchName ?? entry.branch?.name ?? "",
                    filterValue: () => "",
                    render: (entry) => (
                      <div className="ledger-branch-cell flex items-center gap-1.5 whitespace-nowrap">
                        <Building2 size={12} className="text-slate-400 shrink-0" />
                        <span className="font-semibold text-slate-800 text-xs">
                          {entry.branchName ??
                            entry.branch?.name ??
                            branches.find((b) => b.id === entry.branchId)?.name ??
                            "Main Agency"}
                        </span>
                      </div>
                    ),
                  },
                  {
                    id: "employee",
                    header: "Employee / Team Member",
                    sortValue: (entry) => entry.employeeName ?? "",
                    filterValue: () => "",
                    render: (entry) => (
                      <div className="ledger-employee-cell flex items-center gap-1.5 whitespace-nowrap">
                        <div className="w-5 h-5 rounded-full bg-indigo-50 border border-indigo-200 flex items-center justify-center text-[10px] font-bold text-indigo-700 shrink-0">
                          {entry.employeeName
                            ? entry.employeeName.charAt(0).toUpperCase()
                            : "U"}
                        </div>
                        <span className="font-medium text-slate-700 text-xs">
                          {entry.employeeName ||
                            agents.find((a) => a.id === entry.employeeId)
                              ?.firstName ||
                            "Assigned Staff"}
                        </span>
                      </div>
                    ),
                  },
                  {
                    id: "description",
                    header: "Particulars & Narration",
                    filterValue: () => "",
                    render: (entry) => (
                      <div className="ledger-cell-particulars">
                        <span className="ledger-narration">
                          {String(
                            entry.description ?? entry.type ?? "Ledger entry",
                          )}
                        </span>
                      </div>
                    ),
                  },
                  {
                    id: "party",
                    header: "Party / Account",
                    sortValue: (entry) => String(entry.party ?? ""),
                    filterValue: () => "",
                    render: (entry) => (
                      <span className="ledger-party-pill">
                        {String(entry.party ?? "GENERAL")}
                      </span>
                    ),
                  },
                  {
                    id: "type",
                    header: "Voucher Type",
                    sortValue: (entry) => String(entry.type ?? ""),
                    filterValue: () => "",
                    render: (entry) => {
                      const meta = getVoucherTypeMeta(
                        String(entry.type ?? ""),
                        Number(entry.amount ?? 0),
                      );
                      return (
                        <div className="ledger-cell-type">
                          <span className={cn("ledger-badge", meta.badgeClass)}>
                            {meta.label}
                          </span>
                          <span className="ledger-type-effect">
                            {meta.effect}
                          </span>
                        </div>
                      );
                    },
                  },
                  {
                    id: "debit",
                    header: "Debit (Dr)",
                    sortValue: (entry) => entry.debit,
                    filterValue: () => "",
                    render: (entry) =>
                      entry.debit > 0 ? (
                        <span className="ledger-amount-dr">
                          {money(entry.debit)}
                        </span>
                      ) : (
                        <span className="ledger-amount-empty">—</span>
                      ),
                  },
                  {
                    id: "credit",
                    header: "Credit (Cr)",
                    sortValue: (entry) => entry.credit,
                    filterValue: () => "",
                    render: (entry) =>
                      entry.credit > 0 ? (
                        <span className="ledger-amount-cr">
                          {money(entry.credit)}
                        </span>
                      ) : (
                        <span className="ledger-amount-empty">—</span>
                      ),
                  },
                  {
                    id: "balance",
                    header: "Running Balance",
                    sortValue: (entry) => entry.runningBalance,
                    filterValue: () => "",
                    render: (entry) => (
                      <div className="ledger-cell-balance">
                        <span
                          className={
                            entry.runningBalance >= 0
                              ? "ledger-balance-cr"
                              : "ledger-balance-dr"
                          }
                        >
                          {money(Math.abs(entry.runningBalance))}
                        </span>
                        <span
                          className={cn(
                            "ledger-balance-tag",
                            entry.runningBalance >= 0 ? "is-cr" : "is-dr",
                          )}
                        >
                          {entry.runningBalance >= 0 ? "Cr" : "Dr"}
                        </span>
                      </div>
                    ),
                  },
                ]}
              />
            </Card>
          </div>
        )}
      </div>
      {quickTripType && <QuickTripCreateModal type={quickTripType} onClose={() => setQuickTripType(null)} onCreated={(trip) => { setTrips((rows) => [{ ...trip, branchId: trip.branch.id, agencyId: trip.branch.agencyId }, ...rows]); setTripId(trip.id); setQuickTripType(null); }} />}
    </>
  );
}
