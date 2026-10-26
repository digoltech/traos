"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getCustomer, type CustomerRecord } from "../auth/services/api-client";
import { RecordFields, RecordPage, RecordSection } from "../../ui/RecordPage";
import { useTranslations } from "../../i18n/LocaleProvider";
import { RecordSkeleton } from "../../ui/Skeleton";

export function CustomerRecordPage({ id }: { id: string }) {
  const customerId = id;
  const t = useTranslations();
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
      eyebrow="Customer profile"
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
          </>
        )
      )}
    </RecordPage>
  );
}
