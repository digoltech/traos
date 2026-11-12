"use client";

import { useState } from "react";

export function RestoreRecordButton({ deletedAt, purgeAt, onRestore }: {
  deletedAt?: string | null;
  purgeAt?: string | null;
  onRestore: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <span className="table-restore-control">
    {deletedAt && <small>Deleted {new Date(deletedAt).toLocaleDateString()}</small>}
    {purgeAt && <small>Auto deleted {new Date(purgeAt).toLocaleDateString()}</small>}
    <button type="button" className="button button-secondary" disabled={busy}
      onClick={async () => {
        setBusy(true); setError("");
        try { await onRestore(); }
        catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to restore record"); }
        finally { setBusy(false); }
      }}>{busy ? "Restoring…" : "Restore"}</button>
    {error && <small role="alert">{error}</small>}
  </span>;
}
