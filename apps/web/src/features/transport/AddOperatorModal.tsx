"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { useAuth } from "../auth/components/AuthProvider";
import { createOperator, getAgencies, type Operator } from "../auth/services/api-client";
import { Button } from "../../ui/Button";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { useTranslations } from "../../i18n/LocaleProvider";
import "../../styles/operator-create-modal.css";

type OperatorForm = {
  name: string;
  contactPhone: string;
  contactPerson: string;
  alternatePhone: string;
  email: string;
  address: string;
  gstin: string;
  pan: string;
  website: string;
  notes: string;
};

const emptyForm: OperatorForm = {
  name: "",
  contactPhone: "",
  contactPerson: "",
  alternatePhone: "",
  email: "",
  address: "",
  gstin: "",
  pan: "",
  website: "",
  notes: "",
};

export function AddOperatorModal({
  initialAgencyId,
  onClose,
  onCreated,
}: {
  initialAgencyId: string;
  onClose: () => void;
  onCreated: (operator: Operator) => void;
}) {
  const t = useTranslations();
  const { user } = useAuth();
  const isSuperAdmin = user?.role === "SUPER_ADMIN";
  const [agencies, setAgencies] = useState<{ id: string; name: string }[]>([]);
  const [agencyId, setAgencyId] = useState(initialAgencyId);
  const [form, setForm] = useState<OperatorForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isSuperAdmin) return;
    let active = true;
    getAgencies()
      .then((rows) => {
        if (active) setAgencies(rows as { id: string; name: string }[]);
      })
      .catch((cause) => {
        if (active)
          setError(cause instanceof Error ? cause.message : t("Unable to load agencies."));
      });
    return () => {
      active = false;
    };
  }, [isSuperAdmin, t]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const operator = await createOperator({
        ...form,
        name: form.name.trim(),
        contactPhone: form.contactPhone.trim(),
        ...(isSuperAdmin ? { agencyId } : {}),
      });
      onCreated(operator);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Unable to add operator."));
    } finally {
      setSaving(false);
    }
  }

  function update<K extends keyof OperatorForm>(key: K, value: OperatorForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  return (
    <div
      className="trip-modal-backdrop operator-create-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="trip-modal operator-create-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="operator-create-title"
      >
        <button
          type="button"
          className="trip-modal-close"
          aria-label={t("Close")}
          onClick={onClose}
        >
          <X size={19} />
        </button>
        <header className="operator-create-heading">
          <span>{t("OPERATORS")}</span>
          <h2 id="operator-create-title">{t("Add operator")}</h2>
          <p>{t("Create an operator, then add buses to their fleet.")}</p>
        </header>
        {error && <div className="state-message state-error" role="alert">{error}</div>}
        <ValidatedForm onSubmit={(event) => void save(event)} className="operator-add-form">
          {isSuperAdmin && (
            <label className="operator-add-wide">
              <span>{t("Agency")} <span className="record-required" aria-hidden="true">*</span></span>
              <select required value={agencyId} onChange={(event) => setAgencyId(event.target.value)}>
                <option value="">{t("Select agency")}</option>
                {agencies.map((agency) => <option key={agency.id} value={agency.id}>{agency.name}</option>)}
              </select>
            </label>
          )}
          <label>
            <span>{t("Operator name")} <span className="record-required" aria-hidden="true">*</span></span>
            <input required maxLength={160} value={form.name} onChange={(event) => update("name", event.target.value)} placeholder={t("Company or owner name")} />
          </label>
          <label>
            <span>{t("Contact phone")} <span className="record-required" aria-hidden="true">*</span></span>
            <input type="tel" required minLength={7} maxLength={30} pattern="[+()0-9 .-]{7,30}" autoComplete="tel" value={form.contactPhone} onChange={(event) => update("contactPhone", event.target.value)} placeholder={t("Primary phone number")} />
          </label>
          <label>
            <span>{t("Contact person")}</span>
            <input maxLength={120} autoComplete="name" value={form.contactPerson} onChange={(event) => update("contactPerson", event.target.value)} placeholder={t("Owner or fleet manager")} />
          </label>
          <label>
            <span>{t("Alternate phone")}</span>
            <input type="tel" maxLength={30} value={form.alternatePhone} onChange={(event) => update("alternatePhone", event.target.value)} placeholder={t("Backup contact number")} />
          </label>
          <label>
            <span>{t("Email")}</span>
            <input type="email" maxLength={254} autoComplete="email" value={form.email} onChange={(event) => update("email", event.target.value)} placeholder="operator@example.com" />
          </label>
          <label>
            <span>GSTIN</span>
            <input maxLength={15} value={form.gstin} onChange={(event) => update("gstin", event.target.value.toUpperCase())} placeholder={t("GST registration number")} />
          </label>
          <label>
            <span>PAN</span>
            <input maxLength={10} autoCapitalize="characters" value={form.pan} onChange={(event) => update("pan", event.target.value.toUpperCase())} placeholder={t("Business PAN")} />
          </label>
          <label>
            <span>{t("Website")}</span>
            <input type="url" maxLength={200} autoComplete="url" value={form.website} onChange={(event) => update("website", event.target.value)} placeholder="https://example.com" />
          </label>
          <label className="operator-add-wide">
            <span>{t("Registered or billing address")}</span>
            <textarea rows={3} maxLength={500} autoComplete="street-address" value={form.address} onChange={(event) => update("address", event.target.value)} placeholder={t("Office or billing address")} />
          </label>
          <label className="operator-add-wide">
            <span>{t("Internal notes")}</span>
            <textarea rows={3} maxLength={1000} value={form.notes} onChange={(event) => update("notes", event.target.value)} placeholder={t("Payment terms, preferred contact hours, or other useful details")} />
          </label>
          <div className="operator-add-actions">
            <Button type="button" variant="secondary" onClick={onClose}>{t("Cancel")}</Button>
            <Button type="submit" loading={saving} disabled={!form.name.trim() || !form.contactPhone.trim() || (isSuperAdmin && !agencyId)}>{t("Save operator")}</Button>
          </div>
        </ValidatedForm>
      </section>
    </div>
  );
}
