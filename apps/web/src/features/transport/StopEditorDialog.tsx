"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button } from "../../ui/Button";
import { LocationInput } from "../../ui/LocationInput";
import "../../styles/route-stops.css";

export type StopDraft = {
  name: string;
  city: string;
  estimatedMinutesToDestination: number | null;
};

export function StopEditorDialog({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (stop: StopDraft) => Promise<void> | void;
}) {
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [minutes, setMinutes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [busy, onClose]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!city.trim() || !name.trim()) {
      setError("Choose a city and enter a stop name.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSave({
        name: name.trim(),
        city: city.trim(),
        estimatedMinutesToDestination: minutes === "" ? null : Number(minutes),
      });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to add stop.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="route-stop-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section className="route-stop-dialog" role="dialog" aria-modal="true" aria-labelledby="route-stop-title">
        <header>
          <div><h2 id="route-stop-title">Add stop</h2><p>Add a place on this route. You can adjust its order in the stops table.</p></div>
          <button type="button" aria-label="Close" onClick={onClose} disabled={busy}><X size={18} /></button>
        </header>
        <form onSubmit={(event) => void submit(event)}>
          {error && <p className="state-message state-error" role="alert">{error}</p>}
          <label><span>City <b aria-hidden="true">*</b></span><LocationInput autoFocus required kind="city" maxLength={160} value={city} onValueChange={setCity} placeholder="Search city, state, or pincode" /></label>
          <label><span>Stop name <b aria-hidden="true">*</b></span><input required maxLength={160} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Central bus stand" /></label>
          <label><span>Approx. time to destination (optional)</span><input type="number" min="0" step="1" value={minutes} onChange={(event) => setMinutes(event.target.value)} placeholder="Minutes" /><small>Use this later when setting trip timings.</small></label>
          <footer><Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" loading={busy} disabled={!city.trim() || !name.trim()}>Add stop</Button></footer>
        </form>
      </section>
    </div>
  );
}
