"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BusFront, Plus, Users } from "lucide-react";
import { createOperator, getAgencies, type Operator } from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { Card } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { RecordPage, RecordSection } from "../../ui/RecordPage";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { QuickTripResourceModal } from "./QuickTripResourceModal";
import "../../styles/transport.css";

export function OperatorAddPage() {
  const { user } = useAuth();
  const [agencies, setAgencies] = useState<{ id: string; name: string }[]>([]);
  const [agencyId, setAgencyId] = useState("");
  const [form, setForm] = useState({ name: "", contactPhone: "", contactPerson: "", alternatePhone: "", email: "", address: "", gstin: "", pan: "", website: "", notes: "" });
  const [operator, setOperator] = useState<Operator | null>(null);
  const [busCount, setBusCount] = useState(0);
  const [driverCount, setDriverCount] = useState(0);
  const [quickResource, setQuickResource] = useState<"bus" | "driver" | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user?.role !== "SUPER_ADMIN") return;
    getAgencies().then((rows) => setAgencies(rows as { id: string; name: string }[])).catch(() => setError("Unable to load agencies."));
  }, [user?.role]);

  const canCreate = user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:create");
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !form.name.trim() || !form.contactPhone.trim()) return;
    setSaving(true);
    setError("");
    try {
      const saved = await createOperator({
        ...form,
        name: form.name.trim(),
        ...(user?.role === "SUPER_ADMIN" ? { agencyId } : {}),
      });
      setOperator(saved);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to add operator.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <RecordPage
      title="Add operator"
      eyebrow="OPERATORS"
      description="Create an operator, then add buses to their fleet."
      backHref="/dashboard/operators"
      backLabel="Back to operators"
    >
      {error && <div className="state-message state-error" role="alert">{error}</div>}
      {!canCreate ? (
        <Card><p>You do not have permission to add operators.</p></Card>
      ) : !operator ? (
        <RecordSection title="Operator details">
          <p className="operator-add-intro">Add the company or owner responsible for the fleet. Name and a primary contact phone are required; the remaining details help with billing and day-to-day coordination.</p>
          <ValidatedForm onSubmit={(event) => void save(event)} className="operator-add-form">
            {user?.role === "SUPER_ADMIN" && (
              <label className="operator-add-wide">
                <span>Agency <span className="record-required" aria-hidden="true">*</span></span>
                <select required value={agencyId} onChange={(event) => setAgencyId(event.target.value)}>
                  <option value="">Select agency</option>
                  {agencies.map((agency) => <option key={agency.id} value={agency.id}>{agency.name}</option>)}
                </select>
              </label>
            )}
            <label>
              <span>Operator name <span className="record-required" aria-hidden="true">*</span></span>
              <input required maxLength={160} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Company or owner name" />
            </label>
            <label>
              <span>Contact phone <span className="record-required" aria-hidden="true">*</span></span>
              <input type="tel" required minLength={7} maxLength={30} pattern="[+()0-9 .-]{7,30}" autoComplete="tel" value={form.contactPhone} onChange={(event) => setForm({ ...form, contactPhone: event.target.value })} placeholder="Primary phone number" />
            </label>
            <label>
              <span>Contact person</span>
              <input maxLength={120} autoComplete="name" value={form.contactPerson} onChange={(event) => setForm({ ...form, contactPerson: event.target.value })} placeholder="Owner or fleet manager" />
            </label>
            <label>
              <span>Alternate phone</span>
              <input type="tel" maxLength={30} value={form.alternatePhone} onChange={(event) => setForm({ ...form, alternatePhone: event.target.value })} placeholder="Backup contact number" />
            </label>
            <label>
              <span>Email</span>
              <input type="email" maxLength={254} autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="operator@example.com" />
            </label>
            <label>
              <span>GSTIN</span>
              <input maxLength={15} value={form.gstin} onChange={(event) => setForm({ ...form, gstin: event.target.value.toUpperCase() })} placeholder="GST registration number" />
            </label>
            <label>
              <span>PAN</span>
              <input maxLength={10} autoCapitalize="characters" value={form.pan} onChange={(event) => setForm({ ...form, pan: event.target.value.toUpperCase() })} placeholder="Business PAN" />
            </label>
            <label>
              <span>Website</span>
              <input type="url" maxLength={200} autoComplete="url" value={form.website} onChange={(event) => setForm({ ...form, website: event.target.value })} placeholder="https://example.com" />
            </label>
            <label className="operator-add-wide">
              <span>Registered or billing address</span>
              <textarea rows={3} maxLength={500} autoComplete="street-address" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} placeholder="Office or billing address" />
            </label>
            <label className="operator-add-wide">
              <span>Internal notes</span>
              <textarea rows={3} maxLength={1000} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Payment terms, preferred contact hours, or other useful details" />
            </label>
            <div className="operator-add-actions">
              <Link className="button button-secondary" href="/dashboard/operators">Cancel</Link>
              <Button type="submit" loading={saving} disabled={!form.name.trim() || !form.contactPhone.trim() || (user?.role === "SUPER_ADMIN" && !agencyId)}>Save operator</Button>
            </div>
          </ValidatedForm>
        </RecordSection>
      ) : (
        <RecordSection title="Operator created">
          <div className="operator-add-success">
            <span className="operator-success-mark">✓</span>
            <h2>{operator.name} is ready</h2>
            <p>Operator saved. {busCount || driverCount ? `${busCount} buses and ${driverCount} drivers added.` : "Add their first bus or driver now."}</p>
            <div className="operator-add-actions"><Button onClick={() => setQuickResource("bus")}><Plus size={16} /> Add new bus</Button>{(user?.role === "SUPER_ADMIN" || user?.permissions.includes("driver:create")) && <Button variant="secondary" onClick={() => setQuickResource("driver")}><Users size={16} /> Add driver</Button>}<Link className="button button-secondary" href={`/dashboard/operators/buses?operatorId=${operator.id}`}><BusFront size={16} /> Manage buses</Link><Link className="text-link" href={`/dashboard/operators/${operator.id}`}>View operator</Link></div>
          </div>
        </RecordSection>
      )}
      {operator && quickResource && <QuickTripResourceModal resource={quickResource} agencyId={operator.agencyId} branchId={user?.branchId || ""} initialOperatorId={operator.id} onClose={() => setQuickResource(null)} onCreated={() => { if (quickResource === "bus") setBusCount((count) => count + 1); else setDriverCount((count) => count + 1); setQuickResource(null); }} />}
    </RecordPage>
  );
}
