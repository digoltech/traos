"use client";

import { useEffect, useId, useRef, useState } from "react";
import { LoaderCircle, Trash2, X } from "lucide-react";
import "../styles/confirmation-modal.css";
import "../styles/delete-record.css";

export function BulkDeleteRecordsButton<T>({
  rows,
  getName,
  onDelete,
  onComplete,
  disabled = false,
}: {
  rows: T[];
  getName: (row: T) => string;
  onDelete: (row: T) => Promise<unknown>;
  onComplete: () => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
    if (!open && element?.open) element.close();
  }, [open]);
  async function remove() {
    setBusy(true);
    setError("");
    try {
      for (const row of rows) await onDelete(row);
      setOpen(false);
      onComplete();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Some selected items could not be deleted.");
    } finally {
      setBusy(false);
    }
  }
  return <>
    <button type="button" className="data-table-selection-action data-table-selection-danger" disabled={disabled || busy || rows.length === 0} onClick={() => { setError(""); setShowAll(false); setOpen(true); }}><Trash2 size={16} /> Delete</button>
    <dialog ref={dialog} className="confirmation-modal delete-record-dialog" aria-modal="true" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); if (!busy) setOpen(false); }} onClick={(event) => { if (event.target === event.currentTarget && !busy) setOpen(false); }}>
      <div className="confirmation-modal-content">
        <button type="button" className="confirmation-modal-close" aria-label="Close" disabled={busy} onClick={() => setOpen(false)}><X size={19} /></button>
        <span className="delete-record-icon"><Trash2 size={24} /></span>
        <p className="delete-record-eyebrow">BULK RECORD ACTION</p>
        <h2 id={titleId}>Delete {rows.length} selected {rows.length === 1 ? "item" : "items"}?</h2>
        <p>Review the selected items before confirming this action.</p>
        <ul className="bulk-delete-plan-list">{(showAll ? rows : rows.slice(0, 5)).map((row, index) => <li key={index}><strong>{getName(row)}</strong></li>)}</ul>
        {rows.length > 5 && <button type="button" className="bulk-delete-show-all" onClick={() => setShowAll((value) => !value)}>{showAll ? "Show fewer" : `Show all ${rows.length} selected items`}</button>}
        {error && <p className="delete-record-error" role="alert">{error}</p>}
        <div className="confirmation-modal-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={() => setOpen(false)}>Cancel</button><button type="button" className="button button-destructive" disabled={busy} onClick={() => void remove()}>{busy ? <><LoaderCircle size={16} className="spin" /> Deleting…</> : "Confirm delete"}</button></div>
      </div>
    </dialog>
  </>;
}
