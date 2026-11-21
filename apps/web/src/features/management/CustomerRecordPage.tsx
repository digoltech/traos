"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Pencil,
  Trash2,
  UserRound,
  Ticket,
  BarChart3,
  Phone,
  Mail,
  MapPin,
  Compass,
  FileText,
  ArrowUpRight,
  Bus,
} from "lucide-react";
import { deleteCustomer, getCustomer, type CustomerRecord } from "../auth/services/api-client";
import { RecordPage } from "../../ui/RecordPage";
import { useTranslations } from "../../i18n/LocaleProvider";
import { RecordSkeleton } from "../../ui/Skeleton";
import { useConfirmation } from "../../ui/ConfirmationModal";
import { useAuth } from "../auth/components/AuthProvider";
import { CustomerBookingsTab, CustomerStatsTab } from "./CustomerDetailTabs";
import "../../styles/customer-detail.css";

function formatLeadSource(source?: string | null): string {
  if (!source) return "Booking";
  const cleaned = source.replaceAll("_", " ").toLowerCase();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function CustomerRecordPage({ id }: { id: string }) {
  let customerId = id;
  if (id.includes("%")) { try { customerId = decodeURIComponent(id); } catch { /* Keep literal ID. */ } }
  const t = useTranslations();
  const router = useRouter();
  const confirm = useConfirmation();
  const { user } = useAuth();
  const canManage = Boolean(user?.agencyId && user.permissions.includes("booking:create"));
  const [tab, setTab] = useState<"info" | "bookings" | "stats">("info");
  const [deleting, setDeleting] = useState(false);
  const [customer, setCustomer] = useState<CustomerRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    async function load() {
      const result = await getCustomer(customerId);
      if (active) setCustomer(result);
    }
    void load()
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error ? cause.message : "Unable to load customer",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [customerId]);
  async function remove() {
    if (!customer || deleting) return;
    const approved = await confirm({ title: "Delete customer profile?", description: `Remove ${customer.firstName} ${customer.lastName} from the customer list? Existing bookings will remain intact.`, confirmLabel: "Delete customer", destructive: true });
    if (!approved) return;
    setDeleting(true);
    try { await deleteCustomer(customer.id); router.push("/dashboard/customers"); router.refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to delete customer"); setDeleting(false); }
  }
  return (
    <RecordPage
      title={
        customer
          ? `${customer.firstName} ${customer.lastName}`
          : "Customer details"
      }
      description="Customer contact details, lead information and booking history."
      backHref="/dashboard/customers"
      backLabel="Back to list"
      eyebrow="CUSTOMER DETAILS"
      actions={canManage ? <div className="customer-detail-actions">
        {customer && <Link className="button button-secondary" href={`/dashboard/customers/${encodeURIComponent(customer.id)}/edit`}><Pencil size={15} /> Edit</Link>}
        {customer && <button type="button" className="button button-secondary" disabled={deleting} onClick={() => void remove()}><Trash2 size={15} /> {deleting ? "Deleting…" : "Delete"}</button>}
      </div> : undefined}
      summary={
        customer
          ? [
              { label: "Bookings", value: customer.bookings },
              { label: "Phone", value: customer.phone || "—" },
              {
                label: "Latest booking",
                value: customer.latestBooking?.pnr ?? "—",
                ...(customer.latestBooking
                  ? {
                      href: `/dashboard/bookings/${encodeURIComponent(customer.latestBooking.pnr)}`,
                    }
                  : {}),
              },
            ]
          : undefined
      }
    >
      {error && (
        <div className="state-message state-error" role="alert">
          {t(error)}
        </div>
      )}
      {loading ? (
        <RecordSkeleton />
      ) : (
        customer && (
          <>
            <div className="workspace-tabs customer-workspace-tabs" role="tablist" aria-label="Customer sections">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "info"}
                onClick={() => setTab("info")}
              >
                <UserRound size={16} />
                <span>{t("Info")}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "bookings"}
                onClick={() => setTab("bookings")}
              >
                <Ticket size={16} />
                <span>{t("Bookings")}</span>
                <span className="customer-tab-pill">{customer.bookings}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "stats"}
                onClick={() => setTab("stats")}
              >
                <BarChart3 size={16} />
                <span>{t("Stats")}</span>
              </button>
            </div>

            {tab === "bookings" && <CustomerBookingsTab id={customerId} />}
            {tab === "stats" && <CustomerStatsTab id={customerId} />}
            {tab === "info" && (
              <div className="customer-info-layout">
                {/* 1. Contact information card */}
                <div className="customer-card">
                  <div className="customer-card-header">
                    <div className="customer-card-title">
                      <div className="customer-card-icon red">
                        <UserRound size={20} />
                      </div>
                      <div>
                        <h3>{t("Contact information")}</h3>
                        <p>{t("Customer identity, phone number, and communication details")}</p>
                      </div>
                    </div>
                  </div>
                  <div className="customer-card-body">
                    <div className="customer-fields-grid">
                      <div className="customer-field-item">
                        <span className="customer-field-label">{t("Full name")}</span>
                        <div className="customer-field-value customer-name-row">
                          <span className="customer-avatar-badge">
                            {customer.firstName[0]?.toUpperCase() ?? ""}
                            {customer.lastName[0]?.toUpperCase() ?? ""}
                          </span>
                          <div className="customer-name-meta">
                            <strong>
                              {customer.firstName} {customer.lastName}
                            </strong>
                            <span className="customer-tag-pill">
                              {customer.bookings > 1
                                ? t("Repeat customer")
                                : customer.bookings === 1
                                  ? t("Active customer")
                                  : t("Lead")}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="customer-field-item">
                        <span className="customer-field-label">{t("Phone number")}</span>
                        <div className="customer-field-value">
                          {customer.phone ? (
                            <div className="customer-interactive-value">
                              <a
                                href={`tel:${customer.phone}`}
                                className="customer-action-link"
                                title={t("Call phone number")}
                              >
                                <Phone size={14} />
                                <span>{customer.phone}</span>
                              </a>
                            </div>
                          ) : (
                            <span className="customer-empty-text">{t("No phone number")}</span>
                          )}
                        </div>
                      </div>

                      <div className="customer-field-item">
                        <span className="customer-field-label">{t("Email address")}</span>
                        <div className="customer-field-value">
                          {customer.email ? (
                            <div className="customer-interactive-value">
                              <a
                                href={`mailto:${customer.email}`}
                                className="customer-action-link"
                                title={t("Send email")}
                              >
                                <Mail size={14} />
                                <span>{customer.email}</span>
                              </a>
                            </div>
                          ) : (
                            <span className="customer-empty-text">{t("No email provided")}</span>
                          )}
                        </div>
                      </div>

                      <div className="customer-field-item">
                        <span className="customer-field-label">{t("Booking summary")}</span>
                        <div className="customer-field-value customer-bookings-field">
                          <div className="customer-bookings-stat">
                            <Ticket size={16} className="text-red-600" />
                            <strong>{customer.bookings}</strong>
                            <span>{customer.bookings === 1 ? t("booking") : t("bookings")}</span>
                          </div>
                          {customer.bookings > 0 && (
                            <button
                              type="button"
                              className="button button-secondary button-sm customer-view-bookings-btn"
                              onClick={() => setTab("bookings")}
                            >
                              <span>{t("View bookings")}</span>
                              <ArrowUpRight size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Lead & Attribution card */}
                <div className="customer-card">
                  <div className="customer-card-header">
                    <div className="customer-card-title">
                      <div className="customer-card-icon blue">
                        <Compass size={20} />
                      </div>
                      <div>
                        <h3>{t("Lead information")}</h3>
                        <p>{t("Origin channel, lead attributes, address, and notes")}</p>
                      </div>
                    </div>
                  </div>
                  <div className="customer-card-body">
                    <div className="customer-fields-grid">
                      <div className="customer-field-item">
                        <span className="customer-field-label">{t("Lead source")}</span>
                        <div className="customer-field-value">
                          <span className="customer-source-badge">
                            <Compass size={13} />
                            {formatLeadSource(customer.leadSource)}
                          </span>
                        </div>
                      </div>

                      <div className="customer-field-item">
                        <span className="customer-field-label">{t("Lead details")}</span>
                        <div className="customer-field-value">
                          {customer.leadDetails ? (
                            <span>{customer.leadDetails}</span>
                          ) : (
                            <span className="customer-empty-text">—</span>
                          )}
                        </div>
                      </div>

                      <div className="customer-field-item customer-field-full">
                        <span className="customer-field-label">{t("Address")}</span>
                        <div className="customer-field-value">
                          {customer.address ? (
                            <div className="customer-address-row">
                              <MapPin size={15} className="shrink-0 text-slate-400 mt-0.5" />
                              <span>{customer.address}</span>
                            </div>
                          ) : (
                            <span className="customer-empty-text">{t("No address recorded")}</span>
                          )}
                        </div>
                      </div>

                      <div className="customer-field-item customer-field-full">
                        <span className="customer-field-label">{t("Notes")}</span>
                        <div className="customer-field-value">
                          {customer.notes ? (
                            <div className="customer-notes-box">
                              <FileText size={15} className="shrink-0 text-slate-400 mt-0.5" />
                              <p>{customer.notes}</p>
                            </div>
                          ) : (
                            <span className="customer-empty-text">{t("No notes recorded")}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Latest booking preview card */}
                {customer.latestBooking && (
                  <div className="customer-card customer-highlight-card">
                    <div className="customer-card-header">
                      <div className="customer-card-title">
                        <div className="customer-card-icon emerald">
                          <Ticket size={20} />
                        </div>
                        <div>
                          <h3>{t("Latest booking")}</h3>
                          <p>{t("Most recent reservation for this customer")}</p>
                        </div>
                      </div>
                      <Link
                        className="button button-primary button-sm"
                        href={`/dashboard/bookings/${encodeURIComponent(customer.latestBooking.pnr)}`}
                      >
                        <span>{t("Open booking")}</span>
                        <ArrowUpRight size={14} />
                      </Link>
                    </div>
                    <div className="customer-card-body">
                      <div className="customer-booking-preview-grid">
                        <div className="customer-booking-preview-item">
                          <span className="customer-field-label">{t("PNR number")}</span>
                          <span className="customer-pnr-pill">{customer.latestBooking.pnr}</span>
                        </div>
                        <div className="customer-booking-preview-item">
                          <span className="customer-field-label">{t("Route")}</span>
                          <strong>{customer.latestBooking.route}</strong>
                        </div>
                        <div className="customer-booking-preview-item">
                          <span className="customer-field-label">{t("Status")}</span>
                          <span className={`customer-booking-status ${customer.latestBooking.status.toLowerCase()}`}>
                            <span className="customer-status-dot" />
                            {customer.latestBooking.status}
                          </span>
                        </div>
                        <div className="customer-booking-preview-item">
                          <span className="customer-field-label">{t("Booked on")}</span>
                          <span>{new Date(customer.latestBooking.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. Interested trip card */}
                {customer.trip && (
                  <div className="customer-card customer-trip-card">
                    <div className="customer-card-header">
                      <div className="customer-card-title">
                        <div className="customer-card-icon amber">
                          <Bus size={20} />
                        </div>
                        <div>
                          <h3>{t("Interested trip")}</h3>
                          <p>{t("Customer expressed interest in this upcoming trip")}</p>
                        </div>
                      </div>
                      <Link
                        className="button button-secondary button-sm"
                        href={`/dashboard/trips/${customer.trip.id}`}
                      >
                        <span>{t("View trip")}</span>
                        <ArrowUpRight size={14} />
                      </Link>
                    </div>
                    <div className="customer-card-body">
                      <div className="customer-booking-preview-grid">
                        <div className="customer-booking-preview-item">
                          <span className="customer-field-label">{t("Trip code")}</span>
                          <span className="font-semibold text-slate-800">{customer.trip.tripCode}</span>
                        </div>
                        <div className="customer-booking-preview-item">
                          <span className="customer-field-label">{t("Route")}</span>
                          <span>{customer.trip.route}</span>
                        </div>
                        <div className="customer-booking-preview-item">
                          <span className="customer-field-label">{t("Travel date")}</span>
                          <span>{customer.trip.travelDate.slice(0, 10)}</span>
                        </div>
                      </div>
                      <small className="customer-trip-disclaimer">
                        {t("Trip interest only; this does not reserve seats or create a confirmed booking.")}
                      </small>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )
      )}
    </RecordPage>
  );
}
