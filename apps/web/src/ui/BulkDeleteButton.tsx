"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, LoaderCircle, Trash2, X } from "lucide-react";
import { deleteTransportRecord, getDeletionPreview, type DeletionPreview, type DeletionResource } from "../features/auth/services/api-client";
import "../styles/confirmation-modal.css";
import "../styles/delete-record.css";

export function BulkDeleteButton({ resource, ids, onComplete }: { resource: DeletionResource; ids: string[]; onComplete: () => void }) {
  const [plans, setPlans] = useState<DeletionPreview[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const open = plans.length > 0;
  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
    if (!open && element?.open) element.close();
  }, [open]);
  async function prepare() {
    setBusy(true); setError(""); setAcknowledged(false);
    try { setPlans(await Promise.all(ids.map((id) => getDeletionPreview(resource, id)))); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to review selected records"); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!plans.length || plans.some((plan) => plan.mode === "blocked") || (plans.some((plan) => plan.associations.length) && !acknowledged)) return;
    setBusy(true); setError("");
    try {
      for (const plan of plans) await deleteTransportRecord(resource, plan.id, plan.version);
      setPlans([]); onComplete();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Some selected records could not be deleted. Refresh and review the selection."); }
    finally { setBusy(false); }
  }
  return <>
    <button type="button" className="data-table-selection-action data-table-selection-danger" disabled={busy} onClick={() => void prepare()}>{busy && !open ? <LoaderCircle size={16} className="spin" /> : <Trash2 size={16} />} Delete</button>
    {error && !open && <span className="data-table-selection-error" role="alert">{error}</span>}
    <dialog ref={dialog} className="confirmation-modal delete-record-dialog" aria-modal="true" aria-labelledby="bulk-delete-title" onCancel={(event) => { event.preventDefault(); if (!busy) setPlans([]); }} onClick={(event) => { if (event.target === event.currentTarget && !busy) setPlans([]); }}>
      <div className="confirmation-modal-content">
        <button type="button" className="confirmation-modal-close" aria-label="Close" disabled={busy} onClick={() => setPlans([])}><X size={19} /></button>
        <span className="delete-record-icon"><AlertTriangle size={25} /></span>
        <p className="delete-record-eyebrow">BULK RECORD ACTION</p>
        <h2 id="bulk-delete-title">Review {plans.length} selected {plans.length === 1 ? "record" : "records"}</h2>
        <p>Records with linked data may be archived. Review the outcome for each item before continuing.</p>
        <ul className="bulk-delete-plan-list">{plans.map((plan) => <li key={plan.id}><strong>{plan.name}</strong><span>{plan.mode === "blocked" ? "Cannot be deleted" : plan.mode === "archive" ? "Will be archived" : "Will be deleted"}</span>{plan.associations.length > 0 && <small>{plan.associations.map((item) => `${item.count} ${item.label}: ${item.effect}`).join(" · ")}</small>}</li>)}</ul>
        {plans.some((plan) => plan.associations.length > 0) && <label className="delete-record-acknowledgement"><input type="checkbox" checked={acknowledged} disabled={busy} onChange={(event) => setAcknowledged(event.target.checked)} /><span>I have reviewed the linked record effects for all selected items.</span></label>}
        {error && <p className="delete-record-error" role="alert">{error}</p>}
        <div className="confirmation-modal-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={() => setPlans([])}>Cancel</button><button type="button" className="button button-destructive" disabled={busy || plans.some((plan) => plan.mode === "blocked") || (plans.some((plan) => plan.associations.length) && !acknowledged)} onClick={() => void remove()}>{busy ? "Processing…" : "Confirm selected action"}</button></div>
      </div>
    </dialog>
  </>;
}
