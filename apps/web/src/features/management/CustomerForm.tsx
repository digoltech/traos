"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Save, Route, UserRound, Megaphone } from "lucide-react";
import { addCustomer, getCustomer, updateCustomer, getTrips, type Trip } from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { RecordPage, RecordSection } from "../../ui/RecordPage";
import { Input } from "../../ui/Input";
import { Button } from "../../ui/Button";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { RequiredMark } from "../../ui/RequiredMark";
import { QuickAddOption } from "../../ui/QuickAddOption";
import { QuickTripCreateModal } from "../transport/QuickTripCreateModal";
import "../../styles/customer-form.css";

export const leadSources = [
  { value: "WEBSITE", label: "Website" },
  { value: "REFERRAL", label: "Referral" },
  { value: "WALK_IN", label: "Walk-in" },
  { value: "PHONE", label: "Phone enquiry" },
  { value: "SOCIAL_MEDIA", label: "Social media" },
  { value: "OTHER", label: "Other" },
];
export function CustomerForm({ customerId }: { customerId?: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    phone: "",
    email: "",
    leadSource: "",
    leadDetails: "",
    address: "",
    notes: "",
  });
  const [linkTrip, setLinkTrip] = useState(false);
  const [tripId, setTripId] = useState("");
  const [tripSearch, setTripSearch] = useState("");
  const [trips, setTrips] = useState<Trip[]>([]);
  const [tripLoading, setTripLoading] = useState(false);
  const [tripError, setTripError] = useState("");
  const [quickTripType, setQuickTripType] = useState<"TRANSPORT" | "TOUR" | null>(null);
  const [docType, setDocType] = useState("");
  const [docRef, setDocRef] = useState("");
  const [docFileName, setDocFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [identityLocked, setIdentityLocked] = useState(false);
  const canLinkTrip = user?.permissions.includes("trip:read");
  useEffect(() => {
    if (!customerId) return;
    let active = true;
    void getCustomer(customerId).then((customer) => {
      if (!active) return;
      setIdentityLocked(customer.bookings > 0);
      setForm({ firstName: customer.firstName, lastName: customer.lastName, phone: customer.phone,
        email: customer.email ?? "", leadSource: !customer.leadSource || customer.leadSource === "BOOKING" ? "OTHER" : customer.leadSource,
        leadDetails: customer.leadDetails ?? "", address: customer.address ?? "", notes: customer.notes ?? "" });
      if (customer.trip) { setLinkTrip(true); setTripId(customer.trip.id); }
    }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load customer"); });
    return () => { active = false; };
  }, [customerId]);
  useEffect(() => {
    if (!linkTrip) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setTripLoading(true);
      setTripError("");
      getTrips({ search: tripSearch, limit: "20", status: "SCHEDULED" })
        .then((result) => {
          if (active) setTrips(result.data);
        })
        .catch((cause) => {
          if (active) setTripError(cause.message);
        })
        .finally(() => {
          if (active) setTripLoading(false);
        });
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [linkTrip, tripSearch]);
  function field(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !/^[+0-9() .-]{7,25}$/.test(form.phone.trim()) ||
      form.phone.replace(/\D/g, "").length < 7
    ) {
      setError("Enter a valid phone number with at least 7 digits.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const payload = {
        ...form,
        notes: [
          form.notes,
          docType ? `Document: ${docType}${docRef ? ` (${docRef})` : ""}` : "",
          docFileName ? `Attachment: ${docFileName}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        ...(linkTrip && tripId ? { tripId } : {}),
      };
      const result = customerId ? await updateCustomer(customerId, payload) : await addCustomer(payload);
      router.push(
        `/dashboard/customers/${encodeURIComponent(result.id)}?created=1`,
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to add customer",
      );
      setBusy(false);
    }
  }
  return (
    <RecordPage
      title={customerId ? "Edit customer" : "Add customer"}
      eyebrow="CUSTOMERS"
      description="Save a customer or enquiry before they book. A trip connection is optional."
      backHref={customerId ? `/dashboard/customers/${encodeURIComponent(customerId)}` : "/dashboard/customers"}
    >
      <ValidatedForm onSubmit={submit} className="customer-form">
        {error && (
          <p className="state-message state-error" role="alert">
            {error}
          </p>
        )}
        <fieldset disabled={busy} className="customer-form-fields">
          <legend className="visually-hidden">Customer details</legend>
          <RecordSection title="Contact details">
            <p className="customer-form-help">
              <UserRound size={16} aria-hidden="true" /> First name and phone
              number are required. Add other details when available.
            </p>
            {identityLocked && <p className="customer-form-help">Name and phone are locked because existing bookings use them to identify this customer.</p>}
            <div className="customer-field-grid">
              <Input
                label="First name"
                value={form.firstName}
                disabled={identityLocked}
                onChange={(e) => field("firstName", e.target.value)}
                required
                maxLength={80}
                autoComplete="given-name"
              />
              <Input
                label="Last name"
                value={form.lastName}
                disabled={identityLocked}
                onChange={(e) => field("lastName", e.target.value)}
                maxLength={80}
                autoComplete="family-name"
              />
              <Input
                label="Phone number"
                type="tel"
                value={form.phone}
                disabled={identityLocked}
                onChange={(e) => field("phone", e.target.value)}
                required
                minLength={7}
                maxLength={25}
                autoComplete="tel"
              />
              <Input
                label="Email address"
                type="email"
                value={form.email}
                onChange={(e) => field("email", e.target.value)}
                autoComplete="email"
              />
              <label className="field-label customer-field-full">
                Address{" "}
                <textarea
                  value={form.address}
                  onChange={(e) => field("address", e.target.value)}
                  maxLength={500}
                  rows={2}
                  autoComplete="street-address"
                />
              </label>
            </div>
          </RecordSection>
          <RecordSection title="Lead information">
            <p className="customer-form-help">
              <Megaphone size={16} aria-hidden="true" /> Record how the customer
              found your agency.
            </p>
            <div className="customer-field-grid">
              <label className="field-label">
                <span>
                  Lead source <RequiredMark required />
                </span>
                <select
                  value={form.leadSource}
                  onChange={(e) => field("leadSource", e.target.value)}
                  required
                >
                  <option value="">Select a source</option>
                  {leadSources.map((source) => (
                    <option key={source.value} value={source.value}>
                      {source.label}
                    </option>
                  ))}
                </select>
              </label>
              <Input
                label="Lead details"
                placeholder="Referrer name, campaign or enquiry details"
                value={form.leadDetails}
                onChange={(e) => field("leadDetails", e.target.value)}
                maxLength={250}
              />
              <label className="field-label customer-field-full">
                Notes{" "}
                <textarea
                  value={form.notes}
                  onChange={(e) => field("notes", e.target.value)}
                  maxLength={2000}
                  rows={4}
                  placeholder="Travel preferences, follow-up details or other relevant notes"
                />
              </label>
            </div>
          </RecordSection>
          <RecordSection title="Customer identity documents · optional">
            <p className="customer-form-help">
              Upload customer identification like Aadhaar Card, PAN Card, or Passport. All documents are optional.
            </p>
            <div className="customer-field-grid">
              <label className="field-label">
                Document type
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                >
                  <option value="">No document</option>
                  <option value="Aadhaar Card">Aadhaar Card</option>
                  <option value="PAN Card">PAN Card</option>
                  <option value="Passport">Passport</option>
                  <option value="Voter ID">Voter ID</option>
                  <option value="Driving Licence">Driving Licence</option>
                  <option value="Other">Other</option>
                </select>
              </label>
              <Input
                label="Document number (Optional)"
                placeholder="e.g. 12-digit Aadhaar / 10-char PAN"
                value={docRef}
                onChange={(e) => setDocRef(e.target.value)}
              />
              <label className="field-label customer-field-full">
                Upload document photo / scan (Optional)
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setDocFileName(file.name);
                      if (!docType) setDocType("Aadhaar Card");
                      if (!docRef) setDocRef(file.name);
                    }
                  }}
                />
                {docFileName && (
                  <small style={{ color: "#16a34a", marginTop: "4px", display: "block" }}>
                    Selected file: {docFileName}
                  </small>
                )}
              </label>
            </div>
          </RecordSection>
          {canLinkTrip && (
            <RecordSection title="Trip interest · optional">
              <p className="customer-form-help">
                <Route size={16} aria-hidden="true" /> Link a trip they are
                interested in. This does not create a booking or reserve seats.
              </p>
              <label className="customer-trip-toggle">
                <input
                  type="checkbox"
                  checked={linkTrip}
                  onChange={(e) => {
                    setLinkTrip(e.target.checked);
                    setTripId("");
                  }}
                />{" "}
                Link this customer to a trip
              </label>
              {linkTrip && (
                <div className="customer-field-grid">
                  <Input
                    label="Find a trip"
                    value={tripSearch}
                    onChange={(e) => {
                      setTripSearch(e.target.value);
                      setTripId("");
                    }}
                    placeholder="Search trip code or route"
                  />
                  <label className="field-label">
                    Interested normal trip or tour package
                    <select
                      value={tripId}
                      onChange={(e) => { if (e.target.value === "__add_trip__" || e.target.value === "__add_tour__") { setQuickTripType(e.target.value === "__add_tour__" ? "TOUR" : "TRANSPORT"); return; } setTripId(e.target.value); }}
                      disabled={tripLoading}
                    >
                      <option value="">
                        {tripLoading ? "Loading normal trips and tour packages…" : "None selected"}
                      </option>
                      {trips.map((trip) => (
                        <option key={trip.id} value={trip.id}>
                          {trip.type === "TOUR" ? "Tour package" : "Normal trip"} · {trip.tripCode} · {trip.route.source} →{" "}
                          {trip.route.destination} ·{" "}
                          {trip.travelDate.slice(0, 10)}
                        </option>
                      ))}
                      {(user?.role === "SUPER_ADMIN" || user?.permissions.includes("trip:create")) && <><QuickAddOption resource="trip" /><QuickAddOption resource="tour" /></>}
                    </select>
                  </label>
                  {tripError && (
                    <p role="alert" className="state-message state-error">
                      {tripError} You can save this customer without linking a
                      trip.
                    </p>
                  )}
                </div>
              )}
            </RecordSection>
          )}
        </fieldset>
        <div className="customer-form-actions">
          <Link className="button button-secondary" href={customerId ? `/dashboard/customers/${encodeURIComponent(customerId)}` : "/dashboard/customers"}>
            Cancel
          </Link>
          <Button type="submit" loading={busy} loadingLabel="Saving customer…">
            <Save size={16} aria-hidden="true" /> Save customer
          </Button>
        </div>
      </ValidatedForm>
      {quickTripType && <QuickTripCreateModal type={quickTripType} onClose={() => setQuickTripType(null)} onCreated={(trip) => { setTrips((rows) => [trip, ...rows]); setTripId(trip.id); setQuickTripType(null); }} />}
    </RecordPage>
  );
}
