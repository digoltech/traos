"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { deleteCustomer, getCustomer, type CustomerRecord } from "../auth/services/api-client";
import { RecordFields, RecordPage, RecordSection } from "../../ui/RecordPage";
import { useTranslations } from "../../i18n/LocaleProvider";
import { RecordSkeleton } from "../../ui/Skeleton";
import { useConfirmation } from "../../ui/ConfirmationModal";
import { useAuth } from "../auth/components/AuthProvider";
import { CustomerBookingsTab, CustomerStatsTab } from "./CustomerDetailTabs";
import "../../styles/customer-detail.css";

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
        <Link className="button button-secondary" href="/dashboard/customers/new"><Plus size={15} /> Add</Link>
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
            <div className="customer-detail-tabs" role="tablist" aria-label="Customer sections">
              {([ ["info", "Info"], ["bookings", "Bookings"], ["stats", "Stats"] ] as const).map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}>{label}</button>)}
            </div>
            {tab === "bookings" && <CustomerBookingsTab id={customerId} />}
            {tab === "stats" && <CustomerStatsTab id={customerId} />}
            {tab === "info" && <>
            <RecordSection title="Contact information">
              <RecordFields
                fields={[
                  {
                    label: "Name",
                    value: `${customer.firstName} ${customer.lastName}`,
                  },
                  { label: "Phone", value: customer.phone },
                  { label: "Email", value: customer.email },
                  { label: "Bookings", value: customer.bookings },
                ]}
              />
            </RecordSection>
            <RecordSection title="Lead information">
              <RecordFields
                fields={[
                  {
                    label: "Lead source",
                    value:
                      customer.leadSource?.replaceAll("_", " ").toLowerCase() ??
                      "Booking",
                  },
                  { label: "Lead details", value: customer.leadDetails },
                  { label: "Address", value: customer.address },
                  { label: "Notes", value: customer.notes },
                ]}
              />
            </RecordSection>
            {customer.trip && (
              <RecordSection title="Interested trip">
                <Link
                  className="record-related-link"
                  href={`/dashboard/trips/${customer.trip.id}`}
                >
                  {customer.trip.tripCode}
                </Link>
                <p className="record-help">
                  {customer.trip.route} ·{" "}
                  {customer.trip.travelDate.slice(0, 10)}
                </p>
                <p className="record-help">
                  Trip interest only; this does not reserve seats or create a
                  booking.
                </p>
              </RecordSection>
            )}
            <RecordSection title="Latest booking">
              {customer.latestBooking ? (
                <>
                  <Link
                    className="record-related-link"
                    href={`/dashboard/bookings/${encodeURIComponent(customer.latestBooking.pnr)}`}
                  >
                    {customer.latestBooking.pnr}
                  </Link>
                  <p className="record-help">{customer.latestBooking.route}</p>
                </>
              ) : (
                <p>{t("No bookings found")}</p>
              )}
            </RecordSection>
            </>}
          </>
        )
      )}
    </RecordPage>
  );
}
