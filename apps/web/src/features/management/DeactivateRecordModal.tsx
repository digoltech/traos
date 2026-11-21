"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowUpRight, Ban, Calendar, LoaderCircle, MapPin, X } from "lucide-react";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import {
  getBuses,
  getDeletionPreview,
  getRouteStops,
  getTrips,
  type DeletionPreview,
  type DeletionResource,
  type Stop,
  type Trip,
} from "../auth/services/api-client";
import "../../styles/confirmation-modal.css";
import "../../styles/deactivate-modal.css";

export function DeactivateRecordModal({
  open,
  resource,
  id,
  recordName,
  onClose,
  onConfirm,
}: {
  open: boolean;
  resource: string;
  id: string;
  recordName: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descId = useId();

  const [loading, setLoading] = useState(false);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [stops, setStops] = useState<Stop[]>([]);
  const [preview, setPreview] = useState<DeletionPreview | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    closeBtn.current?.focus();

    let active = true;
    setLoading(true);
    setAcknowledged(false);
    setError("");

    async function loadAssociations() {
      try {
        const promises: Promise<unknown>[] = [];

        // Fetch linked trips
        if (resource === "routes") {
          promises.push(
            getTrips({ routeId: id, limit: "50" })
              .then((res) => { if (active) setTrips(res.data); })
              .catch(() => { if (active) setTrips([]); })
          );
          promises.push(
            getRouteStops(id)
              .then((res) => { if (active) setStops(res); })
              .catch(() => { if (active) setStops([]); })
          );
        } else if (resource === "buses") {
          promises.push(
            getTrips({ busId: id, limit: "50" })
              .then((res) => { if (active) setTrips(res.data); })
              .catch(() => { if (active) setTrips([]); })
          );
        } else if (resource === "drivers") {
          promises.push(
            getTrips({ driverId: id, limit: "50" })
              .then((res) => { if (active) setTrips(res.data); })
              .catch(() => { if (active) setTrips([]); })
          );
        } else if (resource === "operators") {
          promises.push(
            getBuses({ operatorId: id, limit: "100" })
              .then(async (res) => {
                const tripResults = await Promise.all(
                  res.data.map((bus) => getTrips({ busId: bus.id, limit: "50" }).catch(() => ({ data: [] })))
                );
                if (active) {
                  const allTrips = tripResults.flatMap((r) => r.data);
                  const tripMap = new Map(allTrips.map((t) => [t.id, t]));
                  setTrips(Array.from(tripMap.values()));
                }
              })
              .catch(() => { if (active) setTrips([]); })
          );
        }

        // Fetch association preview
        if (["routes", "buses", "drivers", "stops", "operators"].includes(resource)) {
          promises.push(
            getDeletionPreview(resource as DeletionResource, id)
              .then((res) => { if (active) setPreview(res); })
              .catch(() => { if (active) setPreview(null); })
          );
        }

        await Promise.all(promises);
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadAssociations();

    return () => {
      active = false;
      element?.close();
    };
  }, [open, resource, id]);

  if (!open) return null;

  async function handleConfirm() {
    setSubmitting(true);
    setError("");
    try {
      await onConfirm();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to deactivate record.");
    } finally {
      setSubmitting(false);
    }
  }

  const hasTrips = trips.length > 0;
  const hasStops = stops.length > 0;
  const hasLinked = hasTrips || hasStops || (preview?.associations && preview.associations.length > 0);

  return (
    <dialog
      ref={dialog}
      className="deactivate-record-dialog"
      aria-labelledby={titleId}
      aria-describedby={descId}
      aria-modal="true"
      onCancel={(event) => {
        event.preventDefault();
        if (!submitting) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <div className="deactivate-modal-content">
        <button
          type="button"
          ref={closeBtn}
          className="deactivate-modal-close"
          aria-label="Close modal"
          disabled={submitting}
          onClick={onClose}
        >
          <X size={18} />
        </button>

        <span className="deactivate-icon" aria-hidden="true">
          <Ban size={24} />
        </span>

        <p className="deactivate-eyebrow">Deactivate Record</p>
        <h2 id={titleId}>Deactivate {recordName}?</h2>

        <div className="deactivate-record-name">{recordName}</div>

        <p id={descId} className="deactivate-modal-description">
          Deactivating this record sets its status to <strong>INACTIVE</strong>. It will no longer be available for scheduling new operations, but all existing data and history remain accessible for reference.
        </p>

        {loading ? (
          <div className="deactivate-loading-state" role="status">
            <LoaderCircle size={18} className="spin" /> Checking linked records…
          </div>
        ) : (
          <>
            {/* Associations summary badges */}
            {preview && preview.associations.length > 0 && (
              <div className="deactivate-summary-badges">
                {preview.associations.map((assoc) => (
                  <span key={assoc.label} className="deactivate-summary-badge">
                    <strong>{assoc.count}</strong> {assoc.label}
                  </span>
                ))}
              </div>
            )}

            {/* Linked Records Container */}
            <div className="deactivate-linked-container">
              {/* Linked Trips */}
              {hasTrips && (
                <div className="deactivate-linked-section">
                  <h4>
                    <span>Linked Trips ({trips.length})</span>
                    <small className="deactivate-linked-hint">Click a trip to open its details</small>
                  </h4>
                  <div className="deactivate-linked-list">
                    {trips.map((trip) => (
                      <Link
                        key={trip.id}
                        href={`/dashboard/trips/${trip.id}`}
                        className="deactivate-linked-item"
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Open trip ${trip.tripCode || trip.id} in new tab`}
                      >
                        <div className="deactivate-linked-item-main">
                          <strong>{trip.tripCode || trip.id}</strong>
                          <span>
                            {trip.type === "TOUR" ? "Tour package" : "Normal trip"}
                            {trip.travelDate ? ` · ${new Date(trip.travelDate).toLocaleDateString()}` : ""}
                          </span>
                        </div>
                        <div className="deactivate-linked-item-side">
                          <Badge>{trip.status}</Badge>
                          <ArrowUpRight size={15} className="deactivate-linked-arrow" aria-hidden="true" />
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Route Stops */}
              {hasStops && (
                <div className="deactivate-linked-section">
                  <h4>
                    <span>Route Stops ({stops.length})</span>
                  </h4>
                  <div className="deactivate-linked-stops">
                    {stops.map((stop, index) => (
                      <div key={stop.id} className="deactivate-linked-stop-item">
                        <span className="stop-order">#{index + 1}</span>
                        <span className="stop-name">{stop.name}</span>
                        {stop.city && <span className="stop-city">({stop.city})</span>}
                        <Badge>{stop.status}</Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {!hasLinked && (
                <p className="deactivate-no-records">
                  No linked trips or active dependencies are linked to this record.
                </p>
              )}
            </div>

            {/* Acknowledgement for active linked trips */}
            {hasTrips && (
              <label className="deactivate-acknowledgement">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  disabled={submitting}
                  onChange={(event) => setAcknowledged(event.target.checked)}
                />
                <span>
                  I understand that this record is linked to {trips.length} trip(s). Deactivating it will prevent future operations while preserving existing schedules.
                </span>
              </label>
            )}
          </>
        )}

        {error && (
          <div className="state-message state-error" role="alert" style={{ marginTop: "14px" }}>
            {error}
          </div>
        )}

        <div className="deactivate-modal-actions">
          <button
            type="button"
            className="button button-secondary"
            disabled={submitting}
            onClick={onClose}
          >
            Keep active
          </button>
          <Button
            variant="destructive"
            disabled={submitting || loading || (hasTrips && !acknowledged)}
            loading={submitting}
            loadingLabel="Deactivating…"
            onClick={() => void handleConfirm()}
          >
            <Ban size={15} />
            Deactivate
          </Button>
        </div>
      </div>
    </dialog>
  );
}
