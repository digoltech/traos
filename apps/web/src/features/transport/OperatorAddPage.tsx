"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BusFront, Plus } from "lucide-react";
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
  const [form, setForm] = useState({ name: "", contactPhone: "", email: "", address: "", gstin: "" });
  const [operator, setOperator] = useState<Operator | null>(null);
  const [busCount, setBusCount] = useState(0);
  const [showBusModal, setShowBusModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user?.role !== "SUPER_ADMIN") return;
    getAgencies().then((rows) => setAgencies(rows as { id: string; name: string }[])).catch(() => setError("Unable to load agencies."));
  }, [user?.role]);

  const canCreate = user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:create");
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !form.name.trim()) return;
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
          <p className="operator-add-intro">Add the company or owner responsible for the buses. Only the name is required.</p>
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
              <span>Contact phone</span>
              <input type="tel" maxLength={30} value={form.contactPhone} onChange={(event) => setForm({ ...form, contactPhone: event.target.value })} placeholder="Phone number" />
            </label>
            <label>
              <span>Email</span>
              <input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="operator@example.com" />
            </label>
            <label>
              <span>GSTIN</span>
              <input maxLength={15} value={form.gstin} onChange={(event) => setForm({ ...form, gstin: event.target.value.toUpperCase() })} placeholder="GST registration number" />
            </label>
            <label className="operator-add-wide">
              <span>Address</span>
              <textarea rows={3} maxLength={500} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} placeholder="Office or billing address" />
            </label>
            <div className="operator-add-actions">
              <Link className="button button-secondary" href="/dashboard/operators">Cancel</Link>
              <Button type="submit" loading={saving} disabled={!form.name.trim() || (user?.role === "SUPER_ADMIN" && !agencyId)}>Save operator</Button>
            </div>
          </ValidatedForm>
        </RecordSection>
      ) : (
        <RecordSection title="Operator created">
          <div className="operator-add-success">
            <span className="operator-success-mark">✓</span>
            <h2>{operator.name} is ready</h2>
            <p>Operator saved. {busCount ? `${busCount} bus${busCount === 1 ? "" : "es"} added.` : "Add their first bus now or return to the directory."}</p>
            <div className="operator-add-actions"><Button onClick={() => setShowBusModal(true)}><Plus size={16} /> Add new bus</Button><Link className="button button-secondary" href={`/dashboard/operators/buses?operatorId=${operator.id}`}><BusFront size={16} /> Manage buses</Link><Link className="text-link" href={`/dashboard/operators/${operator.id}`}>View operator</Link></div>
          </div>
        </RecordSection>
      )}
      {operator && showBusModal && <QuickTripResourceModal resource="bus" agencyId={operator.agencyId} branchId={user?.branchId || ""} initialOperatorId={operator.id} onClose={() => setShowBusModal(false)} onCreated={() => { setBusCount((count) => count + 1); setShowBusModal(false); }} />}
    </RecordPage>
  );
}
