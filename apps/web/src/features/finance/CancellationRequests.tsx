"use client";
import { DataTable } from "../../ui/DataTable";
import { localizeText } from "../../i18n/errors";
import { getFormattingLocale } from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";

import "../../styles/finance.css";

import { useEffect, useState } from "react";
import Link from "next/link";
import { EditRecordLink } from "../../ui/RecordPage";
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
      <div className="card-heading">
        <div>
          <p className="eyebrow">
            <Translate text={"CUSTOMER REQUESTS"} />
          </p>
          <h2>
            <Translate text={"Cancellation review"} />
          </h2>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <DataTable
        title="Cancellation review"
        data={rows}
        rowKey={(row) => row.id}
        loading={loading}
        emptyMessage="No pending cancellation requests."
        searchPlaceholder="Search booking PNR or reason"
        searchText={(row) =>
          `${row.booking.pnr} ${row.reason ?? ""} ${row.booking.trip.route.source} ${row.booking.trip.route.destination}`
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
          {
            id: "action",
            header: "Actions",
            render: (row) => (
              <EditRecordLink
                href={`/dashboard/cancellations/${row.id}/edit`}
              />
            ),
          },
        ]}
      />
      <div className="card-heading">
        <div>
          <p className="eyebrow">
            <Translate text="CANCELLATION & REFUND REPORT" />
          </p>
          <h2>
            <Translate text="Recorded activity" />
          </h2>
        </div>
      </div>
      <DataTable
        title="Cancellation and refund activity"
        data={activity}
        rowKey={(row) => row.id}
        loading={loading}
        emptyMessage="No cancellations or refunds in this period."
        searchPlaceholder="Search PNR, method or reference"
        searchText={(row) =>
          `${row.pnr} ${row.type} ${row.method ?? ""} ${row.reference ?? ""}`
        }
        columns={[
          {
            id: "date",
            header: "Event date",
            render: (row) =>
              new Date(row.date).toLocaleString(getFormattingLocale()),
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
            id: "type",
            header: "Type",
            render: (row) =>
              row.type === "CANCELLATION" ? "Cancellation" : "Refund",
          },
          {
            id: "fee",
            header: "Fee",
            render: (row) =>
              row.type === "CANCELLATION"
                ? `₹${Number(row.feeAmount ?? 0).toFixed(2)}`
                : "—",
          },
          {
            id: "eligible",
            header: "Refund eligible",
            render: (row) =>
              row.type === "CANCELLATION"
                ? `₹${Number(row.eligibleRefund ?? 0).toFixed(2)}`
                : "—",
          },
          {
            id: "amount",
            header: "Refund recorded",
            render: (row) =>
              row.type === "REFUND" ? `₹${Number(row.amount).toFixed(2)}` : "—",
          },
          {
            id: "method",
            header: "Method / reference",
            render: (row) =>
              [row.method, row.reference].filter(Boolean).join(" · ") || "—",
          },
        ]}
      />
    </section>
  );
}
