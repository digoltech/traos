"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Info } from "lucide-react";
import { DataTable } from "../../ui/DataTable";
import { SectionHeader } from "../../ui/SectionHeader";
import { useFormattingLocale } from "../../i18n/format-client";
import { getCancellationActivity, type FinanceFilters, type Trip } from "../auth/services/api-client";

type ActivityRows = Awaited<ReturnType<typeof getCancellationActivity>>;

export function TripCancellationsTab({ trip }: { trip: Trip }) {
  const locale = useFormattingLocale();
  const [rows, setRows] = useState<ActivityRows>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    const filters: FinanceFilters = { tripId: trip.id };
    void getCancellationActivity(filters)
      .then((activity) => {
        if (!cancelled) setRows(activity);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Unable to load trip cancellation activity.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [trip.id]);

  return (
    <div style={{ display: "grid", gap: "1.25rem" }}>
      <SectionHeader
        eyebrow="Trip management"
        title="Cancellations and refunds"
        description="Cancellation and refund activity recorded for this trip."
      />
      {error && <div className="state-message state-error" role="alert">{error}</div>}
      <DataTable
        mobileCards
        title="Trip cancellations and refunds"
        data={rows}
        rowKey={(row) => row.id}
        loading={loading}
        emptyMessage="No cancellations or refunds recorded for this trip."
        searchPlaceholder="Search PNR, reason, method or reference"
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
            options: Array.from(new Set(rows.map((r) => r.recordedByName).filter((x): x is string => Boolean(x)))).sort().map((e) => ({ value: e, label: e })),
            matches: (r, val) => !val || (r.recordedByName?.toLowerCase().includes(val.toLowerCase()) ?? false),
          },
        ]}
        searchText={(row) => `${row.pnr} ${row.type} ${row.reason ?? ""} ${row.method ?? ""} ${row.reference ?? ""} ${row.branchName ?? ""} ${row.recordedByName ?? ""}`}
        columns={[
          {
            id: "date",
            header: "Date",
            render: (row) => new Date(row.date).toLocaleString(locale),
          },
          {
            id: "pnr",
            header: "Booking PNR",
            render: (row) => (
              <Link className="text-link" href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}>
                {row.pnr}
              </Link>
            ),
          },
          {
            id: "type",
            header: "Activity",
            render: (row) => row.type === "CANCELLATION" ? "Cancellation" : "Refund",
          },
          {
            id: "reason",
            header: "Reason",
            render: (row) => row.type === "CANCELLATION" ? row.reason || "—" : "—",
          },
          {
            id: "total",
            header: "Ticket amount",
            render: (row) => `${row.currency} ${Number(row.bookingTotal).toFixed(2)}`,
          },
          {
            id: "fee",
            header: "Cancellation fee",
            render: (row) => row.feeAmount == null ? "—" : `${row.currency} ${Number(row.feeAmount).toFixed(2)}`,
          },
          {
            id: "refund",
            header: "Refund",
            render: (row) => row.type === "CANCELLATION"
              ? `${row.currency} ${Number(row.eligibleRefund ?? 0).toFixed(2)} eligible`
              : `${row.currency} ${Number(row.amount).toFixed(2)} · ${row.method ?? "Recorded"}`,
          },
          {
            id: "reference",
            header: "Reference",
            render: (row) => row.reference || "—",
          },
          {
            id: "info",
            header: "Info",
            sortable: false,
            render: (row) => (
              <Link
                className="button button-secondary record-edit-link"
                href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                aria-label={`View booking ${row.pnr}`}
                title="View booking details"
              >
                <Info size={15} aria-hidden="true" />
                View
              </Link>
            ),
          },
        ]}
      />
    </div>
  );
}
