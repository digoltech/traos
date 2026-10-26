"use client";
import { DataTable } from "../../ui/DataTable";
import { useTablePageSize } from "../../ui/useTablePageSize";
import { LocalizedValue } from "../../i18n/LocalizedValue";
import { localizeText } from "../../i18n/errors";
import { formatDecimal, getFormattingLocale } from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";

import "../../styles/booking.css";

import { cn } from "../../lib/utils";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { useAuth } from "../auth/components/AuthProvider";
import { EditRecordLink, ViewRecordLink } from "../../ui/RecordPage";
import { SectionHeader } from "../../ui/SectionHeader";
import { Badge } from "../../ui/Badge";
import { BookingRecord, getBookings } from "../auth/services/api-client";

export function BookingHistory({
  compact = false,
  initialSearch = "",
  action,
}: {
  compact?: boolean;
  initialSearch?: string;
  action?: ReactNode;
}) {
  const { user } = useAuth();
  const preferredPageSize = useTablePageSize();
  const [pnr, setPnr] = useState(initialSearch);
  const [tripCode, setTripCode] = useState("");
  const [date, setDate] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [rows, setRows] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getBookings({
        page: String(page),
        limit: String(compact ? 5 : preferredPageSize),
        search: pnr,
        tripCode,
        date,
      });
      setRows(result.data);
      setPages(result.meta.totalPages);
      setTotal(result.meta.total);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to load bookings"),
      );
    } finally {
      setLoading(false);
    }
  }, [compact, date, page, pnr, tripCode, preferredPageSize]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 200);
    return () => window.clearTimeout(timer);
  }, [load]);

  return (
    <section
      aria-labelledby={
        compact ? "recent-bookings-title" : "booking-history-title"
      }
    >
      <SectionHeader
        eyebrow={<Translate text={"Operations"} />}
        title={
          <LocalizedValue
            value={compact ? "Recent bookings" : "Booking history"}
          />
        }
        description={
          compact ? (
            <Translate text={"Your latest bookings at a glance."} />
          ) : (
            <Translate
              text={"Browse passenger bookings and open a ticket to manage its details."}
            />
          )
        }
        id={compact ? "recent-bookings-title" : "booking-history-title"}
      />
      {error && (
        <div className={cn("state-message state-error")} role="alert">
          {error}
        </div>
      )}
      <DataTable
        title={compact ? "Recent bookings" : "Booking history"}
        data={rows}
        rowKey={(row) => row.id}
        loading={loading}
        toolbarActions={
          <>
            {action}
            {!compact &&
              (user?.role === "SUPER_ADMIN" ||
                user?.permissions.includes("booking:create")) && (
                <Link
                  prefetch={false}
                  className="button button-primary"
                  href="/dashboard/bookings/new"
                >
                  <Plus size={16} />
                  <Translate text="Add booking" />
                </Link>
              )}
          </>
        }
        searchValue={pnr}
        onSearchChange={setPnr}
        searchPlaceholder="Search PNR, email or phone number"
        filters={
          compact
            ? []
            : [
                {
                  id: "trip",
                  label: "Trip code",
                  value: tripCode,
                  onChange: setTripCode,
                },
                {
                  id: "date",
                  label: "Travel date",
                  type: "date",
                  value: date,
                  onChange: setDate,
                },
              ]
        }
        pagination={{
          page,
          pageSize: compact ? 5 : preferredPageSize,
          total,
          totalPages: pages,
          onPageChange: setPage,
        }}
        columns={[
          {
            id: "0",
            header: "PNR",
            sortValue: (row: BookingRecord) => row.pnr,
          },
          {
            id: "1",
            header: "Trip",
            sortValue: (row: BookingRecord) => row.trip.tripCode,
          },
          {
            id: "2",
            header: "Route",
            sortValue: (row: BookingRecord) =>
              `${row.trip.route.source} ${row.trip.route.destination}`,
          },
          {
            id: "3",
            header: "Travel date",
            sortValue: (row: BookingRecord) => row.trip.travelDate,
          },
          {
            id: "4",
            header: "Passengers",
            sortValue: (row: BookingRecord) => row.passengers.length,
          },
          {
            id: "5",
            header: "Total",
            sortValue: (row: BookingRecord) => Number(row.totalAmount),
          },
          {
            id: "6",
            header: "Status",
            sortValue: (row: BookingRecord) => row.status,
          },
          { id: "7", header: "Actions", sortable: false },
        ]}
        renderRow={(row) => (
          <tr key={row.id}>
            <td>
              <Link
                prefetch={false}
                className="text-link"
                href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
              >
                {row.pnr}
              </Link>
            </td>
            <td>{row.trip.tripCode}</td>
            <td>
              {row.trip.route.source} → {row.trip.route.destination}
            </td>
            <td>
              {new Date(row.trip.travelDate).toLocaleDateString(
                getFormattingLocale(),
              )}
            </td>
            <td>{row.passengers.length}</td>
            <td>
              {row.currency} {formatDecimal(Number(row.totalAmount))}
            </td>
            <td>
              <Badge>{row.status}</Badge>
            </td>
            <td>
              <div className="table-actions">
                <ViewRecordLink
                  href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                />
                <EditRecordLink
                  href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}/edit`}
                />
              </div>
            </td>
          </tr>
        )}
      />
    </section>
  );
}
