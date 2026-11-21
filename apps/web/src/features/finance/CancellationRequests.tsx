"use client";
import { DataTable } from "../../ui/DataTable";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import { localizeText } from "../../i18n/errors";
import { getFormattingLocale } from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";

import "../../styles/finance.css";
import "../../styles/record-ownership.css";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye } from "lucide-react";
import { EditRecordLink } from "../../ui/RecordPage";
import { SectionHeader } from "../../ui/SectionHeader";
import { CancellationDetailModal, type CancellationDetail } from "./CancellationDetailModal";
import {
  getCancellationActivity,
  getCancellationRequests,
  type FinanceFilters,
} from "../auth/services/api-client";

export function CancellationRequests({
  filters = {},
}: {
  filters?: FinanceFilters;
}) {
  const [rows, setRows] = useState<
    Awaited<ReturnType<typeof getCancellationRequests>>
  >([]);
  const [activity, setActivity] = useState<
    Awaited<ReturnType<typeof getCancellationActivity>>
  >([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<CancellationDetail | null>(null);
  async function refresh() {
    setLoading(true);
    try {
      const [requests, events] = await Promise.all([
        getCancellationRequests(),
        getCancellationActivity(filters),
      ]);
      setRows(requests);
      setActivity(events);
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to load cancellation requests"),
      );
    } finally {
      setLoading(false);
    }
  }
  const filterKey = JSON.stringify(filters);
  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
    // The key changes only when the selected report filters change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey]);
  return (
    <section className="cancellation-requests-style-49">
      <SectionHeader
        eyebrow={<Translate text={"CUSTOMER REQUESTS"} />}
        title={<Translate text={"Cancellation review"} />}
      />
      {error && <p role="alert">{error}</p>}
      <DataTable
        mobileCards
        compactCards
        className="ownership-table finance-cancellation-table"
        title="Cancellation review"
        data={rows}
        rowKey={(row) => row.id}
        loading={loading}
        emptyMessage="No pending cancellation requests."
        searchPlaceholder="Search booking PNR or reason"
        filters={[
          {
            id: "branch",
            label: "Branch",
            allLabel: "All branches",
            options: Array.from(new Set(rows.map((r) => r.branchName).filter(Boolean))).sort().map((b) => ({ value: b, label: b })),
            matches: (r, val) => !val || r.branchName === val,
          },
          {
            id: "employee",
            label: "Employee name",
            allLabel: "All employees",
            options: Array.from(new Set(rows.map((r) => r.requestedByName).filter((x): x is string => Boolean(x)))).sort().map((e) => ({ value: e, label: e })),
            matches: (r, val) => !val || r.requestedByName?.toLowerCase().includes(val.toLowerCase()) === true,
          },
        ]}
        searchText={(row) =>
          `${row.booking.pnr} ${row.reason ?? ""} ${row.booking.trip.route.source} ${row.booking.trip.route.destination} ${row.branchName} ${row.requestedByName ?? ""}`
        }
        columns={[
          {
            id: "pnr",
            header: "PNR",
            render: (row) => (
              <Link
                className="text-link"
                href={`/dashboard/cancellations/${row.id}`}
              >
                {row.booking.pnr}
              </Link>
            ),
          },
          {
            id: "reason",
            header: "Reason",
            render: (row) => row.reason || "No reason provided",
          },
          {
            id: "date",
            header: "Requested",
            render: (row) =>
              new Date(row.createdAt).toLocaleString(getFormattingLocale()),
          },
          {
            id: "route",
            header: "Route",
            render: (row) =>
              `${row.booking.trip.route.source} → ${row.booking.trip.route.destination}`,
          },
          { id: "ownership", header: "Branch · requested by", exportValue: (row) => `${row.branchName} · ${row.requestedByName ?? "Unknown"}`, render: (row) => <RecordOwnershipCell branchNames={[row.branchName]} addedBy={row.requestedByName} actorLabel="Requested by" /> },
          {
            id: "action",
            header: "Actions",
            render: (row) => (
              <div className="table-actions">
                <button type="button" className="button button-secondary record-edit-link" onClick={() => setDetail({ kind: "request", row })}><Eye size={15} /> View</button>
                <EditRecordLink href={`/dashboard/cancellations/${row.id}/edit`} />
              </div>
            ),
          },
        ]}
      />
      <SectionHeader
        eyebrow={<Translate text="CANCELLATION & REFUND REPORT" />}
        title={<Translate text="Recorded activity" />}
      />
      <DataTable
        mobileCards
        compactCards
        className="ownership-table finance-activity-table"
        title="Cancellation and refund activity"
        data={activity}
        rowKey={(row) => row.id}
        loading={loading}
        emptyMessage="No cancellations or refunds in this period."
        searchPlaceholder="Search PNR, method or reference"
        filters={[
          {
            id: "branch",
            label: "Branch",
            allLabel: "All branches",
            options: Array.from(new Set(activity.map((r) => r.branchName).filter(Boolean))).sort().map((b) => ({ value: b, label: b })),
            matches: (r, val) => !val || r.branchName === val,
          },
          {
            id: "employee",
            label: "Employee name",
            allLabel: "All employees",
            options: Array.from(new Set(activity.map((r) => r.recordedByName).filter((x): x is string => Boolean(x)))).sort().map((e) => ({ value: e, label: e })),
            matches: (r, val) => !val || r.recordedByName?.toLowerCase().includes(val.toLowerCase()) === true,
          },
        ]}
        searchText={(row) =>
          `${row.pnr} ${row.type} ${row.method ?? ""} ${row.reference ?? ""} ${row.branchName} ${row.recordedByName ?? ""}`
        }
        columns={[
          {
            id: "date",
            header: "Event · date",
            render: (row) => <div className="record-ownership-cell"><strong>{row.type === "CANCELLATION" ? "Cancellation" : "Refund"}</strong><small>{new Date(row.date).toLocaleString(getFormattingLocale())}</small></div>,
          },
          {
            id: "pnr",
            header: "PNR",
            render: (row) => (
              <Link
                className="text-link"
                href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
              >
                {row.pnr}
              </Link>
            ),
          },
          {
            id: "amounts",
            header: "Amounts",
            exportValue: (row) => row.type === "CANCELLATION" ? `Fee ₹${Number(row.feeAmount ?? 0).toFixed(2)} · Refund eligible ₹${Number(row.eligibleRefund ?? 0).toFixed(2)}` : `Refund recorded ₹${Number(row.amount).toFixed(2)}`,
            render: (row) => row.type === "CANCELLATION" ? <div className="record-ownership-cell"><span>Fee ₹{Number(row.feeAmount ?? 0).toFixed(2)}</span><small>Eligible ₹{Number(row.eligibleRefund ?? 0).toFixed(2)}</small></div> : <div className="record-ownership-cell"><span>Refund ₹{Number(row.amount).toFixed(2)}</span></div>,
          },
          {
            id: "method",
            header: "Method / reference",
            render: (row) =>
              [row.method, row.reference].filter(Boolean).join(" · ") || "—",
          },
          { id: "ownership", header: "Branch · recorded by", exportValue: (row) => `${row.branchName} · ${row.recordedByName ?? "Unknown"}`, render: (row) => <RecordOwnershipCell branchNames={[row.branchName]} addedBy={row.recordedByName} actorLabel="Recorded by" /> },
          { id: "actions", header: "Actions", sortable: false, render: (row) => <button type="button" className="button button-secondary record-edit-link" onClick={() => setDetail({ kind: "activity", row })}><Eye size={15} /> View</button> },
        ]}
      />
      {detail && <CancellationDetailModal detail={detail} onClose={() => setDetail(null)} />}
    </section>
  );
}
