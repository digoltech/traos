"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { getOperator, updateOperator, type Operator } from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { RecordPage, RecordSection } from "../../ui/RecordPage";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { Button } from "../../ui/Button";
import { useTranslations } from "../../i18n/LocaleProvider";
import "../../styles/transport.css";

type OperatorFields = { name: string; contactPhone: string; contactPerson: string; alternatePhone: string; email: string; address: string; gstin: string; pan: string; website: string; notes: string };
const emptyFields: OperatorFields = { name: "", contactPhone: "", contactPerson: "", alternatePhone: "", email: "", address: "", gstin: "", pan: "", website: "", notes: "" };

export function OperatorEditPage({ id }: { id: string }) {
  const router = useRouter();
  const t = useTranslations();
  const { user } = useAuth();
  const [operator, setOperator] = useState<Operator | null>(null);
  const [fields, setFields] = useState<OperatorFields>(emptyFields);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const allowed = user?.role === "SUPER_ADMIN" || user?.role === "AGENCY_ADMIN";

  useEffect(() => {
    if (id.toLowerCase() === "self") {
      router.replace("/dashboard/operators/self");
      return;
    }
    let active = true;
    void getOperator(id).then((row) => {
      if (!active) return;
      setOperator(row);
      setFields({ name: row.name, contactPhone: row.contactPhone ?? "", contactPerson: row.contactPerson ?? "", alternatePhone: row.alternatePhone ?? "", email: row.email ?? "", address: row.address ?? "", gstin: row.gstin ?? "", pan: row.pan ?? "", website: row.website ?? "", notes: row.notes ?? "" });
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Unable to load operator.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !fields.name.trim() || !fields.contactPhone.trim()) return;
    setSaving(true);
    setError("");
    try {
      await updateOperator(id, { ...fields, name: fields.name.trim() });
      router.push(`/dashboard/operators/${encodeURIComponent(id)}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update operator.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <RecordPage title={operator?.name ?? "Edit operator"} eyebrow="OPERATORS" description="Update the operator's contact and business details." backHref={`/dashboard/operators/${encodeURIComponent(id)}`} backLabel="Back to operator">
      {error && <div className="state-message state-error" role="alert">{t(error)}</div>}
      {!loading && !allowed ? <RecordSection title="Access denied"><p>You do not have permission to edit this operator.</p></RecordSection> : (
        <RecordSection title="Operator details">
          <ValidatedForm onSubmit={(event) => void save(event)} className="operator-add-form">
            <label><span>Operator name <span className="record-required" aria-hidden="true">*</span></span><input required maxLength={160} value={fields.name} onChange={(event) => setFields({ ...fields, name: event.target.value })} /></label>
            <label><span>Contact phone <span className="record-required" aria-hidden="true">*</span></span><input type="tel" required minLength={7} maxLength={30} pattern="[+()0-9 .-]{7,30}" autoComplete="tel" value={fields.contactPhone} onChange={(event) => setFields({ ...fields, contactPhone: event.target.value })} /></label>
            <label><span>Contact person</span><input maxLength={120} autoComplete="name" value={fields.contactPerson} onChange={(event) => setFields({ ...fields, contactPerson: event.target.value })} /></label>
            <label><span>Alternate phone</span><input type="tel" maxLength={30} value={fields.alternatePhone} onChange={(event) => setFields({ ...fields, alternatePhone: event.target.value })} /></label>
            <label><span>Email</span><input type="email" maxLength={254} autoComplete="email" value={fields.email} onChange={(event) => setFields({ ...fields, email: event.target.value })} /></label>
            <label><span>GSTIN</span><input maxLength={15} value={fields.gstin} onChange={(event) => setFields({ ...fields, gstin: event.target.value.toUpperCase() })} /></label>
            <label><span>PAN</span><input maxLength={10} autoCapitalize="characters" value={fields.pan} onChange={(event) => setFields({ ...fields, pan: event.target.value.toUpperCase() })} /></label>
            <label><span>Website</span><input type="url" maxLength={200} autoComplete="url" value={fields.website} onChange={(event) => setFields({ ...fields, website: event.target.value })} /></label>
            <label className="operator-add-wide"><span>Registered or billing address</span><textarea rows={3} maxLength={500} autoComplete="street-address" value={fields.address} onChange={(event) => setFields({ ...fields, address: event.target.value })} /></label>
            <label className="operator-add-wide"><span>Internal notes</span><textarea rows={3} maxLength={1000} value={fields.notes} onChange={(event) => setFields({ ...fields, notes: event.target.value })} /></label>
            <div className="operator-add-actions">
              <button type="button" className="button button-secondary" onClick={() => router.push(`/dashboard/operators/${encodeURIComponent(id)}`)}>Cancel</button>
              <Button type="submit" loading={saving} disabled={loading || !fields.name.trim() || !fields.contactPhone.trim()}>Save changes</Button>
            </div>
          </ValidatedForm>
        </RecordSection>
      )}
    </RecordPage>
  );
}
