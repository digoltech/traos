"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, LoaderCircle, Plus, X, Ban, Ticket, Share2 } from "lucide-react";
import { DataTable } from "../../ui/DataTable";
import { fetchAllPages } from "../../ui/fetch-all-pages";
import { useTablePageSize } from "../../ui/useTablePageSize";
import { formatDecimal, getFormattingLocale, useFormattingLocale } from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";
import { useTranslations } from "../../i18n/LocaleProvider";
import { Badge } from "../../ui/Badge";
import { SectionHeader } from "../../ui/SectionHeader";
import { useConfirmation } from "../../ui/ConfirmationModal";
import { useAuth } from "../auth/components/AuthProvider";
import {
  type BookingRecord,
  type Trip,
  getBookings,
  getBookingByPnr,
  cancelBookingFinance,
} from "../auth/services/api-client";
import { createTicketDocument } from "@traos/shared/ticket";
import { downloadTicketPdf } from "../booking/ticket-export";
import { BookingShareModal } from "../booking/BookingShareModal";
import { useAgencyBranchesAndEmployees } from "../../ui/useAgencyBranchesAndEmployees";
import { cn } from "../../lib/utils";
import "../../styles/booking.css";

export function TripBookingsTab({ trip }: { trip: Trip }) {
  const { user } = useAuth();
  const { branches, employees } = useAgencyBranchesAndEmployees();
  const t = useTranslations();
  const locale = useFormattingLocale();
  const confirm = useConfirmation();
  const preferredPageSize = useTablePageSize();

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string>("");
  const [branchFilter, setBranchFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [rows, setRows] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [bulkCancelling, setBulkCancelling] = useState(false);
  const [shareBooking, setShareBooking] = useState<BookingRecord | null>(null);

  const isCancelledBooking = (row: BookingRecord) =>
    row.status === "CANCELLED" || trip.status === "CANCELLED";

  const rowTone = (row: BookingRecord) =>
    isCancelledBooking(row) ? "booking-row-cancelled" : undefined;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getBookings({
        tripId: trip.id,
        page: String(page),
        limit: String(preferredPageSize),
        search: search.trim() ? search.trim() : undefined,
        ...(status ? { status } : {}),
        ...(branchFilter ? { branchId: branchFilter } : {}),
        ...(employeeFilter ? { employee: employeeFilter } : {}),
      });
      setRows(result.data);
      setPages(result.meta.totalPages);
      setTotal(result.meta.total);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load bookings for this trip",
      );
    } finally {
      setLoading(false);
    }
  }, [trip.id, page, preferredPageSize, search, status, branchFilter, employeeFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 200);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function downloadTicket(row: BookingRecord) {
    if (downloadingId) return;
    if (
      (row.status === "CANCELLED" || trip.status === "CANCELLED") &&
      !(await confirm({
        title: "Cancelled ticket",
        description: `This journey is cancelled. Ticket ${row.pnr} is not valid for travel. Continue only if you want a copy for your records.`,
        confirmLabel: "Continue to download",
        destructive: false,
      }))
    )
      return;

    setDownloadingId(row.id);
    setError("");
    try {
      const booking = await getBookingByPnr(row.pnr);
      await downloadTicketPdf(createTicketDocument(booking), "standard", locale, t);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to download ticket");
    } finally {
      setDownloadingId(null);
    }
  }

  async function cancelSingleBooking(row: BookingRecord) {
    if (cancellingId || row.status === "CANCELLED") return;
    const accepted = await confirm({
      title: `Cancel booking ${row.pnr}?`,
      description: `Are you sure you want to cancel booking ${row.pnr}? This will release any reserved seats and mark the booking as cancelled.`,
      confirmLabel: "Cancel booking",
      destructive: true,
    });
    if (!accepted) return;

    setCancellingId(row.id);
    setError("");
    try {
      await cancelBookingFinance(row.id, "Cancelled from trip bookings");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to cancel booking");
    } finally {
      setCancellingId(null);
    }
  }

  async function cancelSelected(selectedRows: BookingRecord[], clearSelection: () => void) {
    const confirmedRows = selectedRows.filter((row) => row.status === "CONFIRMED");
    if (!confirmedRows.length || bulkCancelling) return;
    const accepted = await confirm({
      title: `Cancel ${confirmedRows.length} selected booking${confirmedRows.length === 1 ? "" : "s"}?`,
      description: `This cancels ${confirmedRows.map((row) => row.pnr).join(", ")}. Eligible refunds will be recorded automatically. Booking and payment history will be retained.`,
      confirmLabel: "Cancel selected bookings",
      destructive: true,
    });
    if (!accepted) return;

    setBulkCancelling(true);
    setError("");
    try {
      for (const row of confirmedRows) {
        await cancelBookingFinance(row.id, "Cancelled from trip bookings");
      }
      clearSelection();
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Some selected bookings could not be cancelled. Refresh the list and review them.",
      );
      await load();
    } finally {
      setBulkCancelling(false);
    }
  }

  const addBookingHref =
    trip.type === "TOUR"
      ? `/dashboard/bookings/new?type=tour&tourId=${encodeURIComponent(trip.id)}&tripId=${encodeURIComponent(trip.id)}`
      : `/dashboard/bookings/new?type=standard&tripId=${encodeURIComponent(trip.id)}`;

  return (
    <div className="trip-bookings-tab" style={{ display: "grid", gap: "1.25rem" }}>
      <SectionHeader
        eyebrow={<Translate text="Trip management" />}
        title={<Translate text="Trip bookings" />}
        description={
          <Translate text="All passenger bookings reserved for this journey." />
        }
        action={
          trip.status === "SCHEDULED" &&
          (user?.role === "SUPER_ADMIN" || user?.permissions.includes("booking:create")) ? (
            <Link prefetch={false} className="button button-primary" href={addBookingHref}>
              <Plus size={16} />
              <Translate text="Add booking" />
            </Link>
          ) : undefined
        }
      />

      {error && (
        <div className={cn("state-message state-error")} role="alert">
          {error}
        </div>
      )}

      <DataTable
        mobileCards
        exportRows={(scope) =>
          fetchAllPages((nextPage) =>
            getBookings({
              tripId: trip.id,
              page: String(nextPage),
              limit: "100",
              search: scope === "filtered" ? search : "",
              ...(scope === "filtered" && status
                ? { status: status as "CONFIRMED" | "CANCELLED" }
                : {}),
              ...(scope === "filtered" && branchFilter ? { branchId: branchFilter } : {}),
              ...(scope === "filtered" && employeeFilter ? { employee: employeeFilter } : {}),
            }),
          )
        }
        title="Trip bookings"
        data={rows}
        rowKey={(row) => row.id}
        rowClassName={rowTone}
        loading={loading}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search PNR, passenger name, phone or email"
        filters={[
          {
            id: "branch",
            label: "Branch",
            allLabel: "All branches",
            value: branchFilter,
            onChange: (val: string) => {
              setBranchFilter(val);
              setPage(1);
            },
            options: branches.map((b) => ({ value: b.id, label: b.name })),
          },
          {
            id: "employee",
            label: "Employee name",
            allLabel: "All employees",
            value: employeeFilter,
            onChange: (val: string) => {
              setEmployeeFilter(val);
              setPage(1);
            },
            options: employees.map((e) => ({ value: e.name, label: e.name })),
          },
          {
            id: "status",
            label: "Status",
            allLabel: "All statuses",
            value: status,
            onChange: (val: string) => {
              setStatus(val);
              setPage(1);
            },
            options: [
              { value: "CONFIRMED", label: "Confirmed" },
              { value: "CANCELLED", label: "Cancelled" },
            ],
          },
        ]}
        pagination={{
          page,
          pageSize: preferredPageSize,
          total,
          totalPages: pages,
          onPageChange: setPage,
        }}
        selectionActions={(selectedRows, clearSelection) => {
          const cancellableCount = selectedRows.filter((r) => r.status === "CONFIRMED").length;
          return cancellableCount > 0 &&
            (user?.role === "SUPER_ADMIN" || user?.permissions.includes("finance:cancel")) ? (
            <button
              type="button"
              className="data-table-selection-action data-table-selection-danger"
              disabled={bulkCancelling}
              onClick={() => void cancelSelected(selectedRows, clearSelection)}
            >
              {bulkCancelling ? <LoaderCircle size={16} className="spin" /> : <X size={16} />}
              {bulkCancelling
                ? "Cancelling…"
                : `Cancel ${cancellableCount} booking${cancellableCount === 1 ? "" : "s"}`}
            </button>
          ) : null;
        }}
        columns={[
          {
            id: "pnr",
            header: "PNR",
            sortValue: (row: BookingRecord) => row.pnr,
            render: (row: BookingRecord) => row.pnr,
          },
          {
            id: "customer",
            header: "Customer & contact",
            sortValue: (row: BookingRecord) =>
              `${row.passengers[0]?.firstName ?? ""} ${row.passengers[0]?.lastName ?? ""}`,
            render: (row: BookingRecord) =>
              row.passengers[0]
                ? `${row.passengers[0].firstName} ${row.passengers[0].lastName}`
                : "—",
          },
          {
            id: "seats",
            header: "Seats / Travellers",
            render: (row: BookingRecord) => `${row.passengers.length} travellers`,
          },
          {
            id: "stops",
            header: "Boarding / Drop-off",
            render: (row: BookingRecord) =>
              `${row.boardingStop?.name ?? trip.route.source} → ${row.dropOffStop?.name ?? trip.route.destination}`,
          },
          {
            id: "amount",
            header: "Total amount",
            sortValue: (row: BookingRecord) => Number(row.totalAmount),
            render: (row: BookingRecord) =>
              `${row.currency} ${formatDecimal(Number(row.totalAmount))}`,
          },
          {
            id: "status",
            header: "Status",
            sortValue: (row: BookingRecord) => (isCancelledBooking(row) ? "CANCELLED" : row.status),
            render: (row: BookingRecord) => (isCancelledBooking(row) ? "CANCELLED" : row.status),
          },
          { id: "actions", header: "Actions", sortable: false },
        ]}
        renderRow={(row, selectionCell) => {
          const leadPassenger = row.passengers[0];
          const seatNames = row.passengers
            .map((p) => p.seatName)
            .filter(Boolean)
            .join(", ");

          return (
            <tr key={row.id} className={rowTone(row)}>
              {selectionCell}
              <td>
                <Link
                  prefetch={false}
                  className="text-link"
                  href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                  style={{ fontWeight: 700 }}
                >
                  {row.pnr}
                </Link>
              </td>
              <td>
                <div style={{ display: "grid", gap: "2px" }}>
                  {leadPassenger ? (
                    leadPassenger.customerId ? (
                      <Link
                        prefetch={false}
                        className="text-link"
                        href={`/dashboard/customers/${encodeURIComponent(leadPassenger.customerId)}`}
                        style={{ fontWeight: 600 }}
                      >
                        {leadPassenger.firstName} {leadPassenger.lastName}
                      </Link>
                    ) : (
                      <strong>
                        {leadPassenger.firstName} {leadPassenger.lastName}
                      </strong>
                    )
                  ) : (
                    <span>—</span>
                  )}
                  {leadPassenger?.phone && (
                    <small style={{ color: "var(--muted, #64748b)" }}>{leadPassenger.phone}</small>
                  )}
                </div>
              </td>
              <td>
                <div style={{ display: "grid", gap: "2px" }}>
                  <strong>
                    {row.passengers.length}{" "}
                    {row.passengers.length === 1 ? "traveller" : "travellers"}
                  </strong>
                  {seatNames && (
                    <small style={{ color: "var(--muted, #64748b)" }}>
                      Seats: {seatNames}
                    </small>
                  )}
                </div>
              </td>
              <td>
                <div style={{ display: "grid", gap: "2px" }}>
                  <span>{row.boardingStop?.name ?? trip.route.source}</span>
                  <small style={{ color: "var(--muted, #64748b)" }}>
                    → {row.dropOffStop?.name ?? trip.route.destination}
                  </small>
                </div>
              </td>
              <td>
                <strong>
                  {row.currency} {formatDecimal(Number(row.totalAmount))}
                </strong>
              </td>
              <td>
                <Badge
                  className={
                    isCancelledBooking(row)
                      ? "booking-status-cancelled"
                      : "booking-status-confirmed"
                  }
                >
                  {isCancelledBooking(row) ? "CANCELLED" : row.status}
                </Badge>
              </td>
              <td className="data-table-actions-cell">
                <div className="table-actions" style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                  <Link
                    prefetch={false}
                    className="button button-secondary record-edit-link"
                    href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                  >
                    <Ticket size={15} aria-hidden="true" />
                    {t("View")}
                  </Link>
                  <button
                    type="button"
                    className="button button-secondary record-edit-link"
                    onClick={() => setShareBooking(row)}
                    title={t("Share ticket on WhatsApp or copy details")}
                  >
                    <Share2 size={15} aria-hidden="true" />
                    {t("Share")}
                  </button>
                  <button
                    type="button"
                    className="button button-secondary record-edit-link"
                    disabled={downloadingId !== null}
                    onClick={() => void downloadTicket(row)}
                  >
                    {downloadingId === row.id ? (
                      <LoaderCircle size={15} className="spin" aria-hidden="true" />
                    ) : (
                      <Download size={15} aria-hidden="true" />
                    )}
                    {downloadingId === row.id ? t("Downloading…") : t("Ticket")}
                  </button>
                  {row.status === "CONFIRMED" &&
                    (user?.role === "SUPER_ADMIN" ||
                      user?.permissions.includes("finance:cancel")) && (
                      <button
                        type="button"
                        className="button button-secondary record-edit-link"
                        style={{ color: "var(--danger, #dc2626)" }}
                        disabled={cancellingId === row.id}
                        onClick={() => void cancelSingleBooking(row)}
                        title="Cancel booking"
                      >
                        {cancellingId === row.id ? (
                          <LoaderCircle size={15} className="spin" aria-hidden="true" />
                        ) : (
                          <Ban size={15} aria-hidden="true" />
                        )}
                        {t("Cancel")}
                      </button>
                    )}
                </div>
              </td>
            </tr>
          );
        }}
      />
      {shareBooking && (
        <BookingShareModal
          booking={shareBooking}
          onClose={() => setShareBooking(null)}
        />
      )}
    </div>
  );
}
