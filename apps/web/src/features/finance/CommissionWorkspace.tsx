"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDownUp, CheckCircle2, Download, RefreshCw, Wallet, X } from "lucide-react";
import { useModalFocus } from "../../ui/useModalFocus";
import { useAuth } from "../auth/components/AuthProvider";
import { getBranches, getFinancePeople, getCommissionHistory, getCommissionReport, previewCommission, settleCommission, type CommissionFilters, type CommissionPreview, type CommissionReport, type CommissionRow, type CommissionSettlement } from "../auth/services/api-client";
import "../../styles/commission.css";

type Option = { id: string; name: string };
type Person = { id: string; firstName: string; lastName: string; branchId?: string | null; branchIds?: string[] };
const currency = (value: number | string | null | undefined) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(value ?? 0));
const shortDate = (value: string | null | undefined) => value ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00.000Z` : value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", ...(/^\d{4}-\d{2}-\d{2}$/.test(value) ? { timeZone: "UTC" } : {}) }) : "—";
const bookingDay = (value: string, timezone: string) => {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
};
function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
function monthStart() { return `${today().slice(0, 7)}-01`; }
function lastMonth() { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); const prefix = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; return { from: `${prefix}-01`, to: `${prefix}-${String(new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()).padStart(2, "0")}` }; }
function saveCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename; anchor.click(); URL.revokeObjectURL(url);
}

export function CommissionWorkspace({ agencies, branches, agents }: { agencies: Option[]; branches: Option[]; agents: Person[] }) {
  const { user } = useAuth();
  const [agencyId, setAgencyId] = useState("");
  const [scopeBranches, setScopeBranches] = useState<Option[]>(branches);
  const [scopeAgents, setScopeAgents] = useState<Person[]>(agents);
  const [branchId, setBranchId] = useState("");
  const [agentId, setAgentId] = useState("");
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(today);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("date");
  const [direction, setDirection] = useState<"asc" | "desc">("desc");
  const [pagePosition, setPagePosition] = useState({ scope: "", page: 1 });
  const [view, setView] = useState<"bookings" | "settled">("bookings");
  const [report, setReport] = useState<CommissionReport | null>(null);
  const [history, setHistory] = useState<{ rows: CommissionSettlement[]; meta: CommissionReport["meta"] } | null>(null);
  const [selected, setSelected] = useState<CommissionSettlement | null>(null);
  const [open, setOpen] = useState(false);
  const [settlementScope, setSettlementScope] = useState<{ agentId: string; branchId: string; from: string; to: string; pnr?: string } | null>(null);
  const [mode, setMode] = useState<"PERCENTAGE" | "AMOUNT">("PERCENTAGE");
  const [value, setValue] = useState("");
  const [payout, setPayout] = useState("");
  const [method, setMethod] = useState<"CASH" | "BANK_TRANSFER" | "CARD" | "UPI" | "OTHER">("BANK_TRANSFER");
  const [reference, setReference] = useState("");
  const [preview, setPreview] = useState<CommissionPreview | null>(null);
  const [periodReport, setPeriodReport] = useState<CommissionReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");
  const [notice, setNotice] = useState("");
  const modalRef = useRef<HTMLElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const keyRef = useRef("");
  const requestRef = useRef(0);
  const previewRequestRef = useRef(0);
  const canSettle = ["AGENCY_ADMIN", "BRANCH_ADMIN"].includes(user?.role ?? "") && Boolean(user?.permissions.includes("finance:settlement"));
  const selfOnly = user?.role === "AGENT" || (user?.roleScope === "BRANCH" && user?.role !== "BRANCH_ADMIN" && !user?.permissions.includes("agent:read"));
  const effectiveAgentId = selfOnly ? user?.id ?? "" : agentId;
  const hasMultipleBranches = user?.role === "BRANCH_ADMIN" && new Set([user.branchId, ...(user.branchIds ?? [])].filter(Boolean)).size > 1;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const selectedAgency = user?.role === "SUPER_ADMIN" ? agencyId : undefined;
  const pageScope = JSON.stringify([agencyId, branchId, agentId, from, to, status, search, sort, direction, view]);
  const page = pagePosition.scope === pageScope ? pagePosition.page : 1;
  const setPage = (next: number) => setPagePosition({ scope: pageScope, page: next });
  const filters: CommissionFilters = { agencyId: selectedAgency, branchId: selfOnly ? undefined : branchId || undefined, agentId: effectiveAgentId || undefined, from: from || undefined, to: to || undefined, status: status || undefined, search: search || undefined, sort, direction, page, limit: 20, timezone };
  const accessibleAgents = scopeAgents.filter((a) => !branchId || a.branchId === branchId || a.branchIds?.includes(branchId));
  const settlementAgent = scopeAgents.find((a) => a.id === settlementScope?.agentId);
  const priorMonth = lastMonth();
  const activePreset = from === monthStart() && to === today() ? "this-month" : from === priorMonth.from && to === priorMonth.to ? "last-month" : !from && !to ? "all-time" : "";
  const closeSettlement = useCallback(() => { if (!saving) { previewRequestRef.current++; setOpen(false); } }, [saving]);
  const closeDetail = useCallback(() => setSelected(null), []);
  useModalFocus(open, modalRef, closeSettlement);
  useModalFocus(Boolean(selected), detailRef, closeDetail);

  useEffect(() => {
    if (selfOnly) return;
    const selectedId = user?.role === "SUPER_ADMIN" ? agencyId : user?.agencyId;
    if (!selectedId) return;
    let active = true;
    void Promise.all([getBranches(selectedId), getFinancePeople(selectedId)]).then(([b, a]) => { if (active) { setScopeBranches(b as Option[]); setScopeAgents(a as Person[]); } }).catch(() => { if (active) { setScopeBranches([]); setScopeAgents([]); } });
    return () => { active = false; };
  }, [selfOnly, user?.role, user?.agencyId, agencyId]);
  const refresh = useCallback(async () => {
    if (user?.role === "SUPER_ADMIN" && !agencyId) { setReport(null); setHistory(null); return; }
    const requestId = ++requestRef.current;
    setLoading(true); setError("");
    try {
      const common: CommissionFilters = { agencyId: selectedAgency, branchId: selfOnly ? undefined : branchId || undefined, agentId: effectiveAgentId || undefined, from: from || undefined, to: to || undefined, page, limit: 20, timezone };
      if (view === "bookings") {
        const data = await getCommissionReport({ ...common, status: status || undefined, search: search || undefined, sort, direction });
        if (requestId === requestRef.current) setReport(data);
      } else {
        const data = await getCommissionHistory(common);
        if (requestId === requestRef.current) setHistory(data);
      }
    } catch (cause) { if (requestId === requestRef.current) setError(cause instanceof Error ? cause.message : "Unable to load commissions"); }
    finally { if (requestId === requestRef.current) setLoading(false); }
  }, [user?.role, agencyId, selectedAgency, branchId, effectiveAgentId, selfOnly, from, to, status, search, sort, direction, page, view, timezone]);
  useEffect(() => { const timer = window.setTimeout(() => void refresh(), 200); return () => { window.clearTimeout(timer); }; }, [refresh]);

  function markCalculationDirty() {
    previewRequestRef.current++;
    setPreview(null); setPayout(""); setPreviewLoading(false); setModalError("");
  }

  async function recalculate(scope = settlementScope, nextMode = mode, nextValue = value) {
    if (!scope) return;
    const numericValue = Number(nextValue);
    if (nextValue.trim() === "" || !Number.isFinite(numericValue) || numericValue < 0 || (nextMode === "PERCENTAGE" && numericValue > 100)) {
      setModalError(nextMode === "PERCENTAGE" ? "Enter a percentage from 0 to 100." : "Enter a valid commission amount.");
      return;
    }
    const requestId = ++previewRequestRef.current;
    setPreviewLoading(true); setModalError("");
    try {
      const quote = await previewCommission({ agencyId: selectedAgency, branchId: scope.branchId || undefined, agentId: scope.agentId, from: scope.from, to: scope.to, timezone, mode: nextMode, value: numericValue });
      if (requestId === previewRequestRef.current) { setPreview(quote); setPayout(quote.available.toFixed(2)); }
    } catch (cause) {
      if (requestId === previewRequestRef.current) { setPreview(null); setModalError(cause instanceof Error ? cause.message : "Unable to preview commission"); }
    } finally { if (requestId === previewRequestRef.current) setPreviewLoading(false); }
  }

  async function beginSettlement(row?: CommissionRow) {
    const day = row ? bookingDay(row.createdAt, timezone) : "";
    const scope = row
      ? { agentId: row.agentId, branchId: row.branchId, from: day, to: day, pnr: row.pnr }
      : { agentId, branchId, from, to };
    if (!scope.agentId || !scope.from || !scope.to) return;
    setSettlementScope(scope);
    const initialRevision = ++previewRequestRef.current;
    keyRef.current = crypto.randomUUID(); setNotice(""); setModalError(""); setPreview(null); setPeriodReport(null); setMode("AMOUNT"); setValue(""); setOpen(true);
    try {
      const result = await getCommissionReport({ agencyId: selectedAgency, branchId: scope.branchId || undefined, agentId: scope.agentId, from: scope.from, to: scope.to, page: 1, limit: 1, timezone });
      setPeriodReport(result);
      if (initialRevision === previewRequestRef.current) {
        const initialValue = result.totals.earned.toFixed(2);
        setValue(initialValue);
        void recalculate(scope, "AMOUNT", initialValue);
      }
    } catch (cause) { setModalError(cause instanceof Error ? cause.message : "Unable to load period totals"); }
  }
  async function submit() {
    if (!preview || !settlementScope) return;
    const amount = Number(payout);
    if (!Number.isFinite(amount) || amount < 0 || amount > preview.available || Math.abs(Math.round(amount * 100) - amount * 100) > 1e-6 || (amount === 0 && preview.adjustment === 0)) { setModalError("Enter a payout up to the available balance, or record a commission adjustment."); return; }
    setSaving(true); setModalError("");
    try {
      await settleCommission({ agencyId: selectedAgency, branchId: settlementScope.branchId || undefined, agentId: settlementScope.agentId, from: settlementScope.from, to: settlementScope.to, timezone, mode, value: Number(value), payoutAmount: amount, method, reference: reference.trim() || undefined, idempotencyKey: keyRef.current });
      setOpen(false); setNotice("Commission settlement recorded."); setView("settled"); setReference("");
      void getCommissionHistory({ agencyId: selectedAgency, branchId: settlementScope.branchId || undefined, agentId: settlementScope.agentId, from: settlementScope.from, to: settlementScope.to, page: 1, limit: 20, timezone }).then(setHistory).catch(() => undefined);
    } catch (cause) { setModalError(cause instanceof Error ? cause.message : "Unable to record settlement"); }
    finally { setSaving(false); }
  }
  async function exportCurrent() {
    if (view === "settled") {
      const all: CommissionSettlement[] = []; let next = 1;
      for (;;) { const result = await getCommissionHistory({ ...filters, page: next, limit: 100 }); all.push(...result.rows); if (next >= result.meta.totalPages) break; next++; }
      saveCsv("commission-settlements.csv", [["Date", "Employee", "Period from", "Period to", "Amount", "Method", "Reference", "Recorded by", "Booking PNRs"], ...all.map((r) => [r.settledAt, r.agentName, r.periodFrom ?? "", r.periodTo ?? "", r.amount, r.method, r.reference ?? "", r.recordedBy, r.bookings.map((b) => b.pnr).join("; ")])]);
    } else {
      const all: CommissionReport["rows"] = []; let next = 1;
      for (;;) { const result = await getCommissionReport({ ...filters, page: next, limit: 100 }); all.push(...result.rows); if (next >= result.meta.totalPages) break; next++; }
      saveCsv("commission-bookings.csv", [["PNR", "Branch", "Employee", "Booked at", "Status", "Total", "GST", "Collected", "Refunds", "Cancellation fee", "Eligible base", "Earned", "Paid", "Remaining"], ...all.map((r) => [r.pnr, r.branchName, r.agentName, r.createdAt, r.status, r.total, r.tax, r.collected, r.refunds, r.cancellationFee, r.eligibleBase, r.earned, r.paid, r.remaining])]);
    }
  }
  const meta = view === "bookings" ? report?.meta : history?.meta;
  return <div className="commission-workspace">
    <div className="commission-heading"><div><h2>{selfOnly ? "My commission" : "Commission handling"}</h2><p>{selfOnly ? "See your bookings, commission earned, payments received, and settlement history." : "Review booking earnings, settle an employee, and trace every payout."}</p></div><div className="commission-heading-actions"><button type="button" className="button button-secondary" onClick={() => void refresh()}><RefreshCw size={15} /> Refresh</button><button type="button" className="button button-secondary" onClick={() => void exportCurrent()}><Download size={15} /> Download CSV</button></div></div>
    {view === "bookings" && <>
      <div className="commission-stats">{[["Bookings", report?.totals.bookings ?? 0], ["Cancellations", report?.totals.cancellations ?? 0], ["Gross bookings", currency(report?.totals.gross)], ["Collected", currency(report?.totals.collected)], ["Refunds", currency(report?.totals.refunds)], ["Eligible sales", currency(report?.totals.eligibleBase)], ["Earned", currency(report?.totals.earned)], ["Received in period", currency(report?.totals.received)]].map(([label, number]) => <div key={label}><span>{label}</span><strong>{loading ? "…" : number}</strong></div>)}</div>
      {effectiveAgentId && <p className="commission-balance">{selfOnly ? "My all-time commission balance" : user?.role === "BRANCH_ADMIN" || branchId ? "Branch commission balance" : "Employee ledger balance"}: <strong>{currency(report?.balance)}</strong>{report && report.overallBalance !== report.balance && !selfOnly && <span> · Agency balance {currency(report.overallBalance)}</span>}{(report?.overallBalance ?? report?.balance ?? 0) < 0 && <span> · Carried forward debt</span>}<span> · {currency(report?.totals.paid)} allocated to these bookings</span></p>}
    </>}
    <div className="commission-viewbar"><div role="tablist" aria-label="Commission views"><button type="button" role="tab" aria-selected={view === "bookings"} onClick={() => setView("bookings")}>Booking report</button><button type="button" role="tab" aria-selected={view === "settled"} onClick={() => setView("settled")}>Settled</button></div>{canSettle && <button type="button" className="button button-primary commission-settle-button" aria-haspopup="dialog" disabled={!agentId || !from || !to || (hasMultipleBranches && !branchId)} onClick={() => void beginSettlement()}><Wallet size={16} /> Settle commission</button>}</div>
    <div className="commission-filters">
      {user?.role === "SUPER_ADMIN" && <label>Agency<select value={agencyId} onChange={(e) => { setAgencyId(e.target.value); setBranchId(""); setAgentId(""); setScopeBranches([]); setScopeAgents([]); }}><option value="">Select agency</option>{agencies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
      <label>Date from<input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></label>
      <label>Date to<input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label>
      {!selfOnly && (user?.role !== "BRANCH_ADMIN" || hasMultipleBranches) && <label>Branch<select value={branchId} onChange={(e) => { setBranchId(e.target.value); setAgentId(""); }}><option value="">All branches</option>{scopeBranches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
      {!selfOnly && <label>Employee<select value={agentId} onChange={(e) => setAgentId(e.target.value)}><option value="">All employees</option>{accessibleAgents.map((a) => <option key={a.id} value={a.id}>{`${a.firstName} ${a.lastName}`.trim()}</option>)}</select></label>}
      <div className="commission-presets" role="group" aria-label="Date range presets"><button type="button" aria-pressed={activePreset === "this-month"} onClick={() => { setFrom(monthStart()); setTo(today()); }}>This month</button><button type="button" aria-pressed={activePreset === "last-month"} onClick={() => { setFrom(priorMonth.from); setTo(priorMonth.to); }}>Last month</button><button type="button" aria-pressed={activePreset === "all-time"} onClick={() => { setFrom(""); setTo(""); }}>All time</button></div>
    </div>
    {notice && <p className="commission-notice" role="status"><CheckCircle2 size={16} /> {notice}</p>}{error && <p className="commission-error" role="alert">{error}</p>}
    {view === "bookings" && <>
      <div className="commission-table-tools"><label>Search PNR<input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Booking PNR" /></label><label>Status<select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option><option value="CONFIRMED">Confirmed</option><option value="CANCELLED">Cancelled</option></select></label><label><ArrowDownUp size={14} /> Sort<select value={sort} onChange={(e) => setSort(e.target.value)}>{[["date", "Date"], ["booking", "PNR"], ["branch", "Branch"], ["employee", "Employee"], ["status", "Status"], ["total", "Total"], ["eligibleBase", "Eligible sales"], ["earned", "Earned"], ["remaining", "Remaining"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label><button type="button" className="commission-direction" aria-label={`Sort ${direction === "asc" ? "ascending" : "descending"}; click to reverse`} onClick={() => setDirection(direction === "asc" ? "desc" : "asc")}><ArrowDownUp size={14} /> {direction === "asc" ? "Ascending" : "Descending"}</button></div>
      <div className="commission-table-scroll"><table><thead><tr>{["Booking / status", "Branch / employee", "Date / day", "Total", "GST", "Collected", "Refund / cancellation fee", "Paid", "Remaining", ...(canSettle ? ["Action"] : [])].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{report?.rows.map((r) => <tr key={r.id}>
        <td><div className="commission-cell-stack"><Link className="commission-booking-link" href={`/dashboard/bookings/${encodeURIComponent(r.pnr)}`}>{r.pnr}</Link><span className={`commission-status ${r.status.toLowerCase()}`}>{r.status}</span></div></td>
        <td><div className="commission-cell-stack"><span>{r.branchName}</span><span className="commission-cell-muted">{r.agentName}</span></div></td>
        <td><div className="commission-cell-stack"><span>{shortDate(r.createdAt)}</span><span className="commission-cell-muted">{new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: timezone }).format(new Date(r.createdAt))}</span></div></td>
        {[r.total, r.tax, r.collected].map((amount, index) => <td key={index}>{currency(amount)}</td>)}
        <td><div className="commission-cell-stack"><span>Refund {currency(r.refunds)}</span><span className="commission-cell-muted">Fee {currency(r.cancellationFee)}</span></div></td>
        <td>{currency(r.paid)}</td><td>{currency(r.remaining)}</td>
        {canSettle && <td><button type="button" className="commission-action" onClick={() => void beginSettlement(r)}>Commission</button></td>}
      </tr>)}{!loading && !report?.rows.length && <tr><td colSpan={canSettle ? 10 : 9} className="commission-empty">No bookings match these filters.</td></tr>}</tbody></table></div>
    </>}
    {view === "settled" && <div className="commission-table-scroll"><table><thead><tr>{["Settled", "Employee", "Period", "Amount", "Method", "Reference", "Recorded by", "Bookings", "Details"].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{history?.rows.map((r) => <tr key={r.id}><td>{shortDate(r.settledAt)}</td><td>{r.agentName}</td><td>{r.legacy ? "Legacy payout" : `${shortDate(r.periodFrom)} – ${shortDate(r.periodTo)}`}</td><td>{currency(r.amount)}</td><td>{r.method.replaceAll("_", " ")}</td><td>{r.reference || "—"}</td><td>{r.recordedBy}</td><td>{r.legacy ? "Unallocated" : r.bookings.length}</td><td><button type="button" className="commission-link" onClick={() => setSelected(r)}>View settlement</button></td></tr>)}{!loading && !history?.rows.length && <tr><td colSpan={9} className="commission-empty">No settlements match this period.</td></tr>}</tbody></table></div>}
    {meta && <div className="commission-pagination"><span>{meta.total} records · Page {meta.page} of {meta.totalPages}</span><div><button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><button type="button" disabled={page >= meta.totalPages} onClick={() => setPage(page + 1)}>Next</button></div></div>}
    {open && <div className="commission-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) closeSettlement(); }}><section className="commission-modal commission-settlement-modal" role="dialog" aria-modal="true" aria-labelledby="commission-modal-title" ref={modalRef} tabIndex={-1}>
      <header><div className="commission-modal-heading"><div className="commission-modal-kicker"><span className="commission-eyebrow">REVIEW & SETTLE</span><span className="commission-header-chip">{shortDate(settlementScope?.from)} – {shortDate(settlementScope?.to)}</span><span className="commission-header-chip">{periodReport?.totals.bookings ?? "…"} bookings</span></div><h2 id="commission-modal-title">Commission for {settlementAgent ? `${settlementAgent.firstName} ${settlementAgent.lastName}`.trim() : "employee"}</h2></div><button type="button" aria-label="Close" onClick={closeSettlement} disabled={saving}><X size={20} /></button></header>
      <div className="commission-modal-body">
        <section className="commission-modal-section" aria-label="Booking summary"><h3>Booking summary</h3><div className="commission-modal-stats">{[["Gross bookings", periodReport?.totals.gross], ["GST", periodReport?.totals.tax], ["Eligible sales", periodReport?.totals.eligibleBase], ["Previously earned", periodReport?.totals.earned], ["Collected", periodReport?.totals.collected], ["Cancellations", periodReport?.totals.cancellations], ["Cancellation fees", periodReport?.totals.cancellationFees], ["Refunds", periodReport?.totals.refunds]].map(([label, amount]) => <div key={label}><span>{label}</span><strong>{amount == null ? "…" : label === "Cancellations" ? amount : currency(amount)}</strong></div>)}</div></section>
        <section className="commission-modal-section" aria-label="Commission calculation"><div className="commission-section-heading"><h3>Set commission</h3><span>Choose a rule, then recalculate the payout.</span></div><div className="commission-rule-row"><label>Commission type<select value={mode} onChange={(e) => { setMode(e.target.value as typeof mode); markCalculationDirty(); }}><option value="PERCENTAGE">Percentage of eligible sales</option><option value="AMOUNT">Manual total amount</option></select></label><label>{mode === "PERCENTAGE" ? "Percentage (%)" : "Commission amount (₹)"}<input type="number" min="0" max={mode === "PERCENTAGE" ? "100" : undefined} step="0.01" value={value} onChange={(e) => { setValue(e.target.value); markCalculationDirty(); }} /></label><button type="button" className="commission-recalculate" disabled={previewLoading || !value.trim()} onClick={() => void recalculate()}><RefreshCw size={15} className={previewLoading ? "commission-spinning" : ""} /> {previewLoading ? "Calculating…" : "Recalculate"}</button></div>
          <div className="commission-calculation"><div><span>New earned commission</span><strong>{preview ? currency(preview.target) : "—"}</strong></div><div><span>Adjustment to existing commission</span><strong>{preview ? currency(preview.adjustment) : "—"}</strong></div><div><span>Already paid on these bookings</span><strong>{preview ? currency(preview.alreadyPaid) : "—"}</strong></div><div className="total"><span>Available to pay now</span><strong>{preview ? currency(preview.available) : "—"}</strong></div>{Boolean(preview?.debt) && <p>Carried forward debt after this adjustment: {currency(preview?.debt)}</p>}</div>
          {!preview && !previewLoading && !modalError && <p className="commission-helper">Recalculate to see the updated commission and available payout.</p>}
        </section>
        <section className="commission-modal-section" aria-label="Payout details"><h3>Payout details</h3><div className="commission-modal-fields"><label>Payout now (₹)<input type="number" min="0" max={preview?.available} step="0.01" value={payout} disabled={!preview} onChange={(e) => setPayout(e.target.value)} /></label><label>Payment method<select value={method} onChange={(e) => setMethod(e.target.value as typeof method)}><option value="BANK_TRANSFER">Bank transfer</option><option value="UPI">UPI</option><option value="CASH">Cash</option><option value="CARD">Card</option><option value="OTHER">Other</option></select></label><label className="wide">Payment reference (optional)<input value={reference} maxLength={200} onChange={(e) => setReference(e.target.value)} placeholder="Transfer ID, voucher, or note" /></label></div></section>
        <details className="commission-booking-details"><summary>Review {preview?.bookingCount ?? periodReport?.totals.bookings ?? 0} booking allocations</summary><div>{preview?.perBooking.map((b) => <div key={b.id}><Link href={`/dashboard/bookings/${encodeURIComponent(b.pnr)}`}>{b.pnr}</Link><span>Earned {currency(b.current)} → {currency(b.target)} · Paid {currency(b.paid)}</span></div>)}</div></details>
        {modalError && <p role="alert" className="commission-error">{modalError}</p>}
      </div><footer><button type="button" className="button button-secondary" onClick={closeSettlement} disabled={saving}>Cancel</button><button type="button" className="button button-primary" disabled={saving || previewLoading || !preview || (preview.available <= 0 && preview.adjustment === 0)} onClick={() => void submit()}>{saving ? "Recording…" : Number(payout) === 0 ? "Record adjustment" : `Record payout ${currency(payout)}`}</button></footer>
    </section></div>}
    {selected && <div className="commission-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
      <section className="commission-modal commission-detail" role="dialog" aria-modal="true" aria-labelledby="commission-detail-title" ref={detailRef} tabIndex={-1}>
        <header><div><span className="commission-eyebrow">SETTLEMENT RECORD</span><h2 id="commission-detail-title">{selected.amount === 0 ? "Commission adjustment" : `${currency(selected.amount)} paid to ${selected.agentName}`}</h2><p>{shortDate(selected.settledAt)} · Recorded by {selected.recordedBy}</p></div><button type="button" aria-label="Close" onClick={() => setSelected(null)}><X size={20} /></button></header>
        <div className="commission-modal-body">
          {selected.mixedBranch && <p className="commission-modal-note">This settlement includes other branches. Amounts and bookings shown here are limited to your branch.</p>}
          <dl className="commission-detail-grid"><div><dt>Period</dt><dd>{selected.legacy ? "Legacy payout" : `${shortDate(selected.periodFrom)} – ${shortDate(selected.periodTo)}`}</dd></div><div><dt>Method</dt><dd>{selected.method.replaceAll("_", " ")}</dd></div><div><dt>Reference</dt><dd>{selected.reference || "—"}</dd></div><div><dt>Commission rule</dt><dd>{selected.legacy ? "Not recorded" : `${selected.commissionValue} ${selected.commissionMode === "PERCENTAGE" ? "%" : "₹"}`}</dd></div><div><dt>Eligible sales</dt><dd>{selected.eligibleBase == null ? "Across multiple branches" : currency(selected.eligibleBase)}</dd></div><div><dt>Earned target</dt><dd>{currency(selected.targetCommission)}</dd></div></dl>
          {selected.legacy ? <p>This older settlement has no booking-level allocation. It remains included in the employee ledger balance.</p> : <div className="commission-booking-details"><h3>Included bookings</h3>{selected.bookings.map((b) => <div key={b.id}><Link href={`/dashboard/bookings/${encodeURIComponent(b.pnr)}`}>{b.pnr}</Link><span>Earned {currency(b.before)} → {currency(b.after)} · Paid {currency(b.paid)}</span></div>)}</div>}
          <p className="commission-audit-status">{selected.audit ? `Audit log recorded ${shortDate(selected.audit.createdAt)} · ${selected.audit.action.replaceAll("_", " ")}` : "Audit log unavailable for this older settlement."}</p>
          <div className="commission-booking-details"><h3>Ledger log</h3>{selected.ledgerEntries.length ? selected.ledgerEntries.map((entry) => <div key={entry.id}><Link href={`/dashboard/finance/ledger/${encodeURIComponent(entry.id)}`}>{entry.type.replaceAll("_", " ")}</Link><span>{currency(Math.abs(entry.amount))}</span></div>) : <p>{selected.legacy ? "Older ledger entry is not linked to this record." : "No payout voucher; this record only adjusted commission."}</p>}</div>
        </div>
        <footer><button type="button" className="button button-primary" onClick={() => setSelected(null)}>Close</button></footer>
      </section>
    </div>}
  </div>;
}
