"use client";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { useId, useState, type FormEvent } from "react";
import { Search, Share2, Ticket } from "lucide-react";
import Link from "next/link";
import { getBookings, type BookingRecord } from "../auth/services/api-client";
import { useFormattingLocale } from "../../i18n/format-client";
import { useTranslations } from "../../i18n/LocaleProvider";
import { Button } from "../../ui/Button";
import { DataTable } from "../../ui/DataTable";
import { useAgencyBranchesAndEmployees } from "../../ui/useAgencyBranchesAndEmployees";
import { fetchAllPages } from "../../ui/fetch-all-pages";
import { useTablePageSize } from "../../ui/useTablePageSize";
import { BookingShareModal } from "./BookingShareModal";
import "../../styles/ticket.css";
import "../../styles/booking-flow.css";
export function TicketLookup() {
  const t = useTranslations();
  const locale = useFormattingLocale();
  const pageSize = useTablePageSize();
  const { branches, employees } = useAgencyBranchesAndEmployees();
  const id = useId();
  const [pnr, setPnr] = useState("");
  const [matches, setMatches] = useState<BookingRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [travelDate, setTravelDate] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState("desc");
  const [shareBooking, setShareBooking] = useState<BookingRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function search(event: FormEvent) {
    event.preventDefault();
    await loadPage(1);
  }
  async function loadPage(nextPage: number) {
    if (busy) return;
    const value = pnr.trim();
    setPnr(value);
    setError("");
    setBusy(true);
    setMatches([]);
    try {
      const result = await getBookings({
        search: value,
        limit: String(pageSize),
        page: String(nextPage),
        status,
        date: travelDate,
        ...(branchFilter ? { branchId: branchFilter } : {}),
        ...(employeeFilter ? { employee: employeeFilter } : {}),
        sortBy,
        sortOrder,
      });
      setTotal(result.meta.total);
      setPage(nextPage);
      if (!result.data.length) setError("No tickets found for this search.");
      else setMatches(result.data);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to find tickets",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="ticket-lookup" aria-labelledby={`${id}-title`}>
      <div className="ticket-lookup-heading">
        <span className="ticket-lookup-icon">
          <Ticket size={25} />
        </span>
        <div>
          <h2 id={`${id}-title`}>{t("Find a ticket")}</h2>
          <p>{t("Search with a PNR, passenger email or phone number.")}</p>
        </div>
      </div>
      <ValidatedForm onSubmit={search}>
        <label htmlFor={id}>{t("PNR, email or phone number")}</label>
        <div className="ticket-lookup-controls">
          <input
            id={id}
            value={pnr}
            onChange={(e) => setPnr(e.target.value)}
            required
            maxLength={200}
            autoComplete="off"
            spellCheck={false}
            placeholder={t("Enter PNR, email or phone number")}
            aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}
            aria-invalid={!!error}
          />
          <Button type="submit" loading={busy} disabled={!pnr.trim() || busy}>
            <Search size={17} />
            {t("Find ticket")}
          </Button>
        </div>
        <div className="ticket-lookup-filters">
          <label>
            {t("Status")}
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">{t("All statuses")}</option>
              <option value="CONFIRMED">{t("Confirmed")}</option>
              <option value="CANCELLED">{t("Cancelled")}</option>
            </select>
          </label>
          <label>
            {t("Travel date")}
            <input
              type="date"
              value={travelDate}
              onChange={(event) => setTravelDate(event.target.value)}
            />
          </label>
          <label>
            {t("Sort by")}
            <select
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
            >
              <option value="createdAt">{t("Booked date")}</option>
              <option value="travelDate">{t("Travel date")}</option>
              <option value="pnr">{t("PNR")}</option>
              <option value="totalAmount">{t("Total")}</option>
              <option value="status">{t("Status")}</option>
            </select>
          </label>
          <label>
            {t("Order by")}
            <select
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
            >
              <option value="desc">{t("Descending")}</option>
              <option value="asc">{t("Ascending")}</option>
            </select>
          </label>
        </div>
        <p id={`${id}-help`} className="ticket-lookup-help">
          {t("Enter any of these details to find matching passenger tickets.")}
        </p>
        {error && (
          <p
            id={`${id}-error`}
            className="state-message state-error"
            role="alert"
          >
            {t(error)}
          </p>
        )}
      </ValidatedForm>
      {matches.length > 0 && (
        <div className="ticket-search-results" aria-live="polite">
          <p>
            {total} {t("matching tickets")}
          </p>
          <DataTable
            mobileCards
            title="Matching tickets"
            exportRows={(scope) => fetchAllPages((nextPage) => getBookings({
              page: String(nextPage), limit: "100",
              search: scope === "filtered" ? pnr.trim() : "",
              status: scope === "filtered" ? status : "",
              date: scope === "filtered" ? travelDate : "",
              ...(scope === "filtered" && branchFilter ? { branchId: branchFilter } : {}),
              ...(scope === "filtered" && employeeFilter ? { employee: employeeFilter } : {}),
              sortBy, sortOrder,
            }))}
            externalFiltersActive={Boolean(pnr.trim() || status || travelDate || branchFilter || employeeFilter)}
            data={matches}
            rowKey={(booking) => booking.id}
            hideSearch
            filters={[
              {
                id: "branch",
                label: "Branch",
                allLabel: "All branches",
                value: branchFilter,
                onChange: (val) => {
                  setBranchFilter(val);
                  void loadPage(1);
                },
                options: branches.map((b) => ({ value: b.id, label: b.name })),
              },
              {
                id: "employee",
                label: "Employee name",
                allLabel: "All employees",
                value: employeeFilter,
                onChange: (val) => {
                  setEmployeeFilter(val);
                  void loadPage(1);
                },
                options: employees.map((e) => ({ value: e.name, label: e.name })),
              },
            ]}
            pagination={{
              page,
              pageSize,
              total,
              totalPages: Math.max(1, Math.ceil(total / pageSize)),
              onPageChange: (next) => void loadPage(next),
            }}
            columns={[
              {
                id: "pnr",
                header: "PNR",
                sortValue: (row) => row.pnr,
                render: (row) => (
                  <Link
                    href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                  >
                    {row.pnr}
                  </Link>
                ),
              },
              {
                id: "passenger",
                header: "Passengers",
                sortValue: (row) =>
                  row.passengers
                    .map(
                      (passenger) =>
                        `${passenger.firstName} ${passenger.lastName}`,
                    )
                    .join(", "),
                render: (row) =>
                  row.passengers
                    .map(
                      (passenger) =>
                        `${passenger.firstName} ${passenger.lastName}`,
                    )
                    .join(", "),
              },
              {
                id: "route",
                header: "Journey",
                sortValue: (row) =>
                  `${row.trip.route.source} ${row.trip.route.destination}`,
                render: (row) =>
                  `${row.trip.route.source} → ${row.trip.route.destination}`,
              },
              {
                id: "date",
                header: "Travel date",
                sortValue: (row) => row.trip.travelDate,
                render: (row) =>
                  new Date(row.trip.travelDate).toLocaleDateString(locale, {
                    timeZone: "UTC",
                  }),
              },
              {
                id: "status",
                header: "Status",
                sortValue: (row) => row.status,
                filterValue: (row) => row.status,
                render: (row) => t(row.status),
              },
              {
                id: "actions",
                header: "Actions",
                sortable: false,
                render: (row) => (
                  <button
                    type="button"
                    className="table-share-btn"
                    onClick={() => setShareBooking(row)}
                    title={t("Share ticket on WhatsApp")}
                  >
                    <Share2 size={13} aria-hidden="true" />
                    {t("Share")}
                  </button>
                ),
              },
            ]}
          />
        </div>
      )}
      {shareBooking && (
        <BookingShareModal
          booking={shareBooking}
          onClose={() => setShareBooking(null)}
        />
      )}
    </section>
  );
}
