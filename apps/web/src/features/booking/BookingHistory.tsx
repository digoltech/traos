"use client";
import { DataTable } from "../../ui/DataTable";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import { fetchAllPages } from "../../ui/fetch-all-pages";
import { useTablePageSize } from "../../ui/useTablePageSize";
import { LocalizedValue } from "../../i18n/LocalizedValue";
import { localizeText } from "../../i18n/errors";
import { formatDecimal, getFormattingLocale } from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";
import { useTranslations } from "../../i18n/LocaleProvider";
import { useFormattingLocale } from "../../i18n/format-client";
import { useAgencyBranchesAndEmployees } from "../../ui/useAgencyBranchesAndEmployees";
import { createTicketDocument } from "@traos/shared/ticket";
import { downloadTicketPdf } from "./ticket-export";

import "../../styles/booking.css";
import "../../styles/record-ownership.css";

import { cn } from "../../lib/utils";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, LoaderCircle, Plus, Share2, X } from "lucide-react";
import { useAuth } from "../auth/components/AuthProvider";
import { EditRecordLink } from "../../ui/RecordPage";
import { SectionHeader } from "../../ui/SectionHeader";
import { Badge } from "../../ui/Badge";
import { BookingRecord, getBookingByPnr, getBookings } from "../auth/services/api-client";
import { cancelBookingFinance } from "../auth/services/api-client";
import { useConfirmation } from "../../ui/ConfirmationModal";
import { BookingShareModal } from "./BookingShareModal";

function todayInIndia() {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}

const initialTodayInIndia = todayInIndia();

export function BookingHistory({
  compact = false,
  initialSearch = "",
  initialStatus = "",
  initialType = "",
}: {
  compact?: boolean;
  initialSearch?: string;
  initialStatus?: string;
  initialType?: string;
}) {
  const { user } = useAuth();
  const { branches, employees } = useAgencyBranchesAndEmployees();
  const t = useTranslations();
  const locale = useFormattingLocale();
  const confirm = useConfirmation();
  const preferredPageSize = useTablePageSize();
  const [pnr, setPnr] = useState(initialSearch);
  const [tripCode, setTripCode] = useState("");
  const [date, setDate] = useState("");
  const [status, setStatus] = useState(initialStatus);
  const [tripType, setTripType] = useState(initialType);
  const [branchFilter, setBranchFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [rows, setRows] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [bulkCancelling, setBulkCancelling] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [shareBooking, setShareBooking] = useState<BookingRecord | null>(null);
  const [today, setToday] = useState(initialTodayInIndia);
  const isPastBooking = (row: BookingRecord) => row.trip.travelDate.slice(0, 10) < today;
  const isCancelledBooking = (row: BookingRecord) => row.status === "CANCELLED" || row.trip.status === "CANCELLED";
  const rowTone = (row: BookingRecord) => isCancelledBooking(row) ? "booking-row-cancelled" : isPastBooking(row) ? "booking-row-past" : undefined;

  async function downloadTicket(row: BookingRecord) {
    if (downloadingId) return;
    if ((row.status === "CANCELLED" || row.trip.status === "CANCELLED") && !(await confirm({
      title: "Cancelled ticket",
      description: `This journey is cancelled. Ticket ${row.pnr} is not valid for travel. Continue only if you want a copy for your records.`,
      confirmLabel: "Continue to download",
      destructive: false,
    }))) return;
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
        ...(status ? { status } : {}),
        ...(tripType ? { type: tripType } : {}),
        ...(branchFilter ? { branchId: branchFilter } : {}),
        ...(employeeFilter ? { employee: employeeFilter } : {}),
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
  }, [branchFilter, compact, date, employeeFilter, page, pnr, preferredPageSize, status, tripCode, tripType]);

  async function cancelSelected(selectedRows: BookingRecord[], clearSelection: () => void) {
    const confirmedRows = selectedRows.filter((row) => row.status === "CONFIRMED");
    if (!confirmedRows.length || bulkCancelling) return;
    const accepted = await confirm({
      title: `Cancel ${confirmedRows.length} selected booking${confirmedRows.length === 1 ? "" : "s"}?`,
      description: `This cancels ${confirmedRows.map((row) => row.pnr).join(", ")}. Eligible refunds will be recorded automatically with no cancellation fee. Booking and payment history will be retained.`,
      confirmLabel: "Cancel selected bookings",
      destructive: true,
    });
    if (!accepted) return;
    setBulkCancelling(true);
    setError("");
    try {
      for (const row of confirmedRows) await cancelBookingFinance(row.id, "Cancelled from booking history");
      clearSelection();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Some selected bookings could not be cancelled. Refresh the list and review them.");
      await load();
    } finally { setBulkCancelling(false); }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 200);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => setToday(todayInIndia()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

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
        mobileCards
        compactCards
        className="ownership-table booking-ownership-table"
        exportRows={(scope) => fetchAllPages((nextPage) => getBookings({
          page: String(nextPage), limit: "100",
          search: scope === "filtered" ? pnr : "",
          tripCode: scope === "filtered" ? tripCode : "",
          date: scope === "filtered" ? date : "",
          ...(scope === "filtered" && status ? { status: status as "CONFIRMED" | "CANCELLED" | "PAST" | "DELAYED" } : {}),
          ...(scope === "filtered" && tripType ? { type: tripType as "TRANSPORT" | "TOUR" } : {}),
          ...(scope === "filtered" && branchFilter ? { branchId: branchFilter } : {}),
          ...(scope === "filtered" && employeeFilter ? { employee: employeeFilter } : {}),
        }))}
        title={compact ? "Recent bookings" : "Booking history"}
        data={rows}
        rowKey={(row) => row.id}
        rowClassName={rowTone}
        loading={loading}
        toolbarActions={
          <>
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
        onSearchChange={(val) => {
          setPnr(val);
          setPage(1);
        }}
        searchPlaceholder="Search PNR, passenger name, email or phone number"
        filters={
          compact
            ? []
            : [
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
                    { value: "PAST", label: "Past trip" },
                    { value: "DELAYED", label: "Delayed" },
                  ],
                },
                {
                  id: "tripType",
                  label: "Trip type",
                  allLabel: "All trip types",
                  value: tripType,
                  onChange: (val: string) => {
                    setTripType(val);
                    setPage(1);
                  },
                  options: [
                    { value: "TRANSPORT", label: "Normal trip" },
                    { value: "TOUR", label: "Tour package" },
                  ],
                },
                {
                  id: "trip",
                  label: "Trip code",
                  value: tripCode,
                  onChange: (val: string) => {
                    setTripCode(val);
                    setPage(1);
                  },
                },
                {
                  id: "date",
                  label: "Travel date",
                  type: "date",
                  value: date,
                  onChange: (val: string) => {
                    setDate(val);
                    setPage(1);
                  },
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
        selectionActions={(selectedRows, clearSelection) => {
          const cancellableCount = selectedRows.filter((row) => row.status === "CONFIRMED").length;
          return !compact && cancellableCount > 0 && user?.permissions.includes("finance:cancel") ? (
            <button type="button" className="data-table-selection-action data-table-selection-danger" disabled={bulkCancelling} onClick={() => void cancelSelected(selectedRows, clearSelection)}>
              {bulkCancelling ? <LoaderCircle size={16} className="spin" /> : <X size={16} />}
              {bulkCancelling ? "Cancelling…" : `Cancel ${cancellableCount} booking${cancellableCount === 1 ? "" : "s"}`}
            </button>
          ) : null;
        }}
        columns={[
          {
            id: "0",
            header: "PNR",
            sortValue: (row: BookingRecord) => row.pnr,
            render: (row: BookingRecord) => row.pnr,
          },
          {
            id: "1",
            header: "Trip · route · date",
            sortValue: (row: BookingRecord) => `${row.trip.travelDate} ${row.trip.tripCode}`,
            exportValue: (row: BookingRecord) => `${row.trip.tripCode} · ${row.trip.route.source} → ${row.trip.route.destination} · ${new Date(row.trip.travelDate).toLocaleDateString(getFormattingLocale())}`,
            render: (row: BookingRecord) => `${row.trip.tripCode} ${row.trip.route.source} ${row.trip.route.destination} ${new Date(row.trip.travelDate).toLocaleDateString(getFormattingLocale())}`,
          },
          {
            id: "2",
            header: "Customer · passengers · total",
            sortValue: (row: BookingRecord) => `${row.passengers[0]?.firstName ?? ""} ${row.passengers[0]?.lastName ?? ""}`,
            exportValue: (row: BookingRecord) => `${row.passengers[0]?.firstName ?? ""} ${row.passengers[0]?.lastName ?? ""} · ${row.passengers.length} passengers · ${row.currency} ${formatDecimal(Number(row.totalAmount))}`,
            render: (row: BookingRecord) => `${row.passengers.length} passengers · ${row.currency} ${formatDecimal(Number(row.totalAmount))}`,
          },
          {
            id: "3",
            header: "Status",
            sortValue: (row: BookingRecord) => `${isCancelledBooking(row) ? "CANCELLED" : isPastBooking(row) ? "PAST" : row.status} ${row.trip.type}`,
            exportValue: (row: BookingRecord) => `${isCancelledBooking(row) ? "CANCELLED" : row.status}${isPastBooking(row) && !isCancelledBooking(row) ? " · Past trip" : ""} · ${row.trip.type === "TOUR" ? "Tour package" : "Normal trip"}`,
            render: (row: BookingRecord) => `${isCancelledBooking(row) ? "CANCELLED" : row.status}${isPastBooking(row) && !isCancelledBooking(row) ? " · Past trip" : ""} · ${row.trip.type === "TOUR" ? "Tour package" : "Normal trip"}`,
          },
          { id: "ownership", header: "Branch · added by", exportValue: (row: BookingRecord) => `${(row.branchNames ?? [row.branchId]).join(", ")} · ${row.addedBy ?? "Unknown"}` },
          { id: "4", header: "Actions", sortable: false },
        ]}
        renderRow={(row, selectionCell) => (
          <tr key={row.id} className={rowTone(row)}>
            {selectionCell}
            <td>
              <Link
                prefetch={false}
                className="text-link"
                href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
              >
                {row.pnr}
              </Link>
            </td>
            <td>
              <div className="booking-history-journey">
                <Link prefetch={false} className="text-link" href={`/dashboard/trips/${encodeURIComponent(row.trip.id)}`}><strong>{row.trip.tripCode}</strong></Link>
                <span>{row.trip.route.source} → {row.trip.route.destination}</span>
                <small>{new Date(row.trip.travelDate).toLocaleDateString(getFormattingLocale())}</small>
              </div>
            </td>
            <td>
              <div className="booking-history-total">
                {row.passengers[0] && <div className="booking-history-customer">{row.passengers[0].customerId ? <Link prefetch={false} className="text-link" href={`/dashboard/customers/${encodeURIComponent(row.passengers[0].customerId)}`}>{row.passengers[0].firstName} {row.passengers[0].lastName}</Link> : <strong>{row.passengers[0].firstName} {row.passengers[0].lastName}</strong>}</div>}
                <strong>{row.passengers.length} {row.passengers.length === 1 ? "passenger" : "passengers"}</strong><span>{row.currency} {formatDecimal(Number(row.totalAmount))}</span>
              </div>
            </td>
            <td>
              <div className="booking-history-status">
                <Badge className={isCancelledBooking(row) ? "booking-status-cancelled" : "booking-status-confirmed"}>{isCancelledBooking(row) ? "CANCELLED" : row.status}</Badge>
                {isPastBooking(row) && !isCancelledBooking(row) && <Badge className="booking-status-past">PAST TRIP</Badge>}
                <span><Translate text={row.trip.type === "TOUR" ? "Tour package" : "Normal trip"} /></span>
              </div>
            </td>
            <td><RecordOwnershipCell branchNames={row.branchNames ?? [row.branchId]} addedBy={row.addedBy} /></td>
            <td className="data-table-actions-cell">
              <div className="table-actions">
                <EditRecordLink
                  href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}/edit`}
                />
                <button
                  type="button"
                  className="button button-secondary record-edit-link"
                  onClick={() => setShareBooking(row)}
                  title={t("Share ticket on WhatsApp or copy details")}
                >
                  <Share2 size={15} aria-hidden="true" />
                  {t("Share")}
                </button>
                <button type="button" className="button button-secondary record-edit-link" disabled={downloadingId !== null} onClick={() => void downloadTicket(row)}>
                  {downloadingId === row.id ? <LoaderCircle size={15} className="spin" aria-hidden="true" /> : <Download size={15} aria-hidden="true" />}
                  {downloadingId === row.id ? t("Downloading…") : t("Download")}
                </button>
              </div>
            </td>
          </tr>
        )}
      />
      {shareBooking && (
        <BookingShareModal
          booking={shareBooking}
          onClose={() => setShareBooking(null)}
        />
      )}
    </section>
  );
}
