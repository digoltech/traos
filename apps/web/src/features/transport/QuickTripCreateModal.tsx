"use client";

import { X } from "lucide-react";
import type { Trip } from "../auth/services/api-client";
import { TripWizard } from "./TripWizard";
import "../../styles/trip-wizard.css";

export function QuickTripCreateModal({ type = "TRANSPORT", onClose, onCreated }: {
  type?: "TRANSPORT" | "TOUR";
  onClose: () => void;
  onCreated: (trip: Trip) => void;
}) {
  return <div className="trip-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="trip-modal trip-quick-create-modal" role="dialog" aria-modal="true" aria-label={`Add ${type === "TOUR" ? "tour" : "trip"}`}>
      <button type="button" className="trip-modal-close" aria-label="Close" onClick={onClose}><X size={18} /></button>
      <TripWizard initialType={type} onSaved={onCreated} onCancel={onClose} />
    </section>
  </div>;
}
