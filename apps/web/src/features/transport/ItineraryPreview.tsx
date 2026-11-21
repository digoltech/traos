"use client";

import { useEffect, useRef } from "react";
import { Maximize2, X, Compass, MapPin, Calendar, Clock } from "lucide-react";
import { Button } from "../../ui/Button";
import { itineraryDays, type PreviewStop } from "./itinerary-preview";
import "../../styles/trip-wizard.css";

export function getKindLabel(kind?: string) {
  switch (kind) {
    case "HOTEL":
      return "Hotel / stay";
    case "ACTIVITY":
      return "Activity";
    case "MEAL":
      return "Meal";
    case "OTHER":
      return "Other";
    case "STOP":
    default:
      return "Travel stop";
  }
}

export function ItineraryPreview({
  departure,
  arrival,
  stops,
  onEnlarge,
}: {
  departure: string;
  arrival: string;
  stops: PreviewStop[];
  onEnlarge?: () => void;
}) {
  const entries = itineraryDays(departure, arrival, stops);
  return (
    <section className="trip-itinerary-preview" aria-label="Tour schedule preview">
      <div className="trip-itinerary-preview-header">
        <h3>Schedule preview</h3>
        {onEnlarge && (
          <button
            type="button"
            className="trip-preview-enlarge-btn"
            onClick={onEnlarge}
            title="Enlarge preview modal"
            aria-label="Enlarge schedule preview to modal"
          >
            <Maximize2 size={13} aria-hidden="true" />
            <span>Enlarge</span>
          </button>
        )}
      </div>
      {!stops.length ? (
        <div className="trip-preview-empty">
          <span className="trip-preview-empty-icon"><Compass size={22} aria-hidden="true" /></span>
          <div>
            <strong>No schedule stops yet</strong>
            <p>Add daily schedule stops to preview the journey here.</p>
          </div>
        </div>
      ) : (
        <ol className="trip-preview-days">
          {entries.map(({ day, date, stops: [stop], sequence }) => (
            <li key={sequence}>
              <span className="trip-preview-sequence">{sequence}</span>
              <div className="trip-preview-day-content">
                <div className="trip-preview-day-top">
                  <h4>{stop.title || stop.place || stop.city || `Schedule item ${sequence}`}</h4>
                  <span className="trip-preview-kind">{getKindLabel(stop.kind)}</span>
                </div>
                {(day || date) && <div className="trip-preview-meta">
                  {day ? <span>Day {day}</span> : null}
                  {date ? <span><Calendar size={13} aria-hidden="true" />{date}</span> : null}
                </div>}
                {(stop.city || stop.place || stop.arrivalTime || stop.departureTime) && <div className="trip-preview-details">
                  {(stop.city || stop.place) && <span><MapPin size={13} aria-hidden="true" />{[stop.place, stop.city].filter(Boolean).join(", ")}</span>}
                  {(stop.arrivalTime || stop.departureTime) && <span><Clock size={13} aria-hidden="true" />{stop.arrivalTime ? `Arrive ${stop.arrivalTime.slice(11)}` : ""}{stop.arrivalTime && stop.departureTime ? " · " : ""}{stop.departureTime ? `Depart ${stop.departureTime.slice(11)}` : ""}</span>}
                </div>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function ItinerarySidebarPreview({
  departure,
  arrival,
  stops,
  onEnlarge,
}: {
  departure: string;
  arrival: string;
  stops: PreviewStop[];
  onEnlarge: () => void;
}) {
  const entries = itineraryDays(departure, arrival, stops);

  return (
    <section className="trip-itinerary-sidebar-preview" aria-label="Tour schedule compact preview">
      <div className="trip-sidebar-preview-header">
        <div className="trip-sidebar-header-info">
          <h3>Schedule preview</h3>
          <span className="trip-sidebar-preview-count">
            {stops.length} {stops.length === 1 ? "stop" : "stops"}
          </span>
        </div>
        <button
          type="button"
          className="trip-preview-enlarge-btn"
          onClick={onEnlarge}
          title="Enlarge preview modal"
          aria-label="Enlarge preview modal"
        >
          <Maximize2 size={12} aria-hidden="true" />
          <span>Enlarge</span>
        </button>
      </div>

      {!stops.length ? (
        <div className="trip-sidebar-preview-empty">
          <div className="trip-sidebar-empty-icon">
            <Compass size={24} aria-hidden="true" />
          </div>
          <strong>No stops added yet</strong>
          <small>Stops you add on the left will preview here in sequence.</small>
        </div>
      ) : (
        <>
          <ol className="trip-sidebar-preview-list">
            {entries.map(({ day, date, stops: [stop], sequence }) => (
              <li
                key={sequence}
                className="trip-sidebar-preview-item"
                onClick={onEnlarge}
                title="Click to view full preview in modal"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onEnlarge();
                  }
                }}
              >
                <div className="trip-sidebar-item-header">
                  <span className="trip-sidebar-seq-badge">#{sequence}</span>
                  {day ? <span className="trip-sidebar-day-badge">Day {day}</span> : null}
                  <span className="trip-sidebar-kind-pill">{getKindLabel(stop.kind)}</span>
                </div>
                <div className="trip-sidebar-item-body">
                  <strong className="trip-sidebar-item-title">
                    {stop.title || stop.place || stop.city || `Schedule item ${sequence}`}
                  </strong>
                  {(stop.place || stop.city) && (
                    <div className="trip-sidebar-item-location">
                      <MapPin size={10} aria-hidden="true" />
                      <span>
                        {stop.place}
                        {stop.place && stop.city ? ", " : ""}
                        {stop.city}
                      </span>
                    </div>
                  )}
                  {(stop.arrivalTime || stop.departureTime || date) && (
                    <div className="trip-sidebar-item-time">
                      <Clock size={10} aria-hidden="true" />
                      <span>
                        {date ? `${date} ` : ""}
                        {stop.arrivalTime ? `Arr ${stop.arrivalTime.slice(11)}` : ""}
                        {stop.arrivalTime && stop.departureTime ? " · " : ""}
                        {stop.departureTime ? `Dep ${stop.departureTime.slice(11)}` : ""}
                      </span>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
          <button
            type="button"
            className="trip-sidebar-preview-expand-btn"
            onClick={onEnlarge}
            title="Open enlarged modal preview"
          >
            <Maximize2 size={12} aria-hidden="true" />
            <span>Enlarge full preview</span>
          </button>
        </>
      )}
    </section>
  );
}

export function ItineraryPreviewModal({
  departure,
  arrival,
  stops,
  durationDays,
  onClose,
}: {
  departure: string;
  arrival: string;
  stops: PreviewStop[];
  durationDays?: number;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const previousActive = document.activeElement as HTMLElement | null;
    const originalOverflow = document.body.style.overflow;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = originalOverflow;
      previousActive?.focus();
    };
  }, []);

  const entries = itineraryDays(departure, arrival, stops);

  return (
    <dialog
      ref={dialog}
      className="trip-itinerary-modal"
      aria-labelledby="itinerary-modal-title"
      aria-modal="true"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="trip-itinerary-modal-content">
        <div className="trip-itinerary-modal-header">
          <div>
            <div className="trip-itinerary-modal-eyebrow">TOUR ITINERARY PREVIEW</div>
            <h2 id="itinerary-modal-title">Tour schedule preview</h2>
            <div className="trip-itinerary-modal-meta">
              <span className="meta-chip">
                {stops.length} {stops.length === 1 ? "schedule item" : "schedule items"}
              </span>
              {durationDays ? (
                <span className="meta-chip">{durationDays} days duration</span>
              ) : null}
              {departure ? (
                <span className="meta-chip">
                  <Calendar size={12} aria-hidden="true" /> {departure}
                  {arrival ? ` to ${arrival}` : ""}
                </span>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            className="trip-itinerary-modal-close"
            onClick={onClose}
            aria-label="Close itinerary modal"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="trip-itinerary-modal-body">
          {!stops.length ? (
            <div className="trip-itinerary-modal-empty">
              <div className="empty-icon-wrap">
                <Compass size={36} aria-hidden="true" />
              </div>
              <p>No daily schedule entries added yet.</p>
              <small>Add stops to your tour package to see the complete detailed sequence here.</small>
            </div>
          ) : (
            <ol className="trip-itinerary-modal-timeline">
              {entries.map(({ day, date, stops: [stop], sequence }) => (
                <li key={sequence} className="trip-itinerary-modal-step">
                  <div className="trip-itinerary-modal-step-marker">
                    <span className="trip-itinerary-step-number">{sequence}</span>
                  </div>
                  <div className="trip-itinerary-modal-step-card">
                    <div className="trip-itinerary-modal-step-top">
                      <div className="trip-itinerary-modal-step-title-group">
                        <span className="trip-itinerary-badge-type">
                          {getKindLabel(stop.kind)}
                        </span>
                        {day ? (
                          <span className="trip-itinerary-badge-day">Day {day}</span>
                        ) : null}
                        {date ? (
                          <span className="trip-itinerary-badge-date">
                            <Calendar size={11} aria-hidden="true" /> {date}
                          </span>
                        ) : null}
                      </div>
                      {(stop.arrivalTime || stop.departureTime) && (
                        <div className="trip-itinerary-modal-step-timing">
                          {stop.arrivalTime && (
                            <span className="time-pill arrival">
                              <Clock size={11} aria-hidden="true" /> Arrive:{" "}
                              <strong>{stop.arrivalTime.slice(11)}</strong>
                            </span>
                          )}
                          {stop.departureTime && (
                            <span className="time-pill departure">
                              <Clock size={11} aria-hidden="true" /> Depart:{" "}
                              <strong>{stop.departureTime.slice(11)}</strong>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <h3 className="trip-itinerary-modal-stop-name">
                      {stop.title || stop.place || stop.city || `Schedule item ${sequence}`}
                    </h3>
                    <div className="trip-itinerary-modal-step-details">
                      {stop.place && (
                        <div className="detail-row">
                          <span className="detail-label">Place:</span>
                          <span className="detail-value">{stop.place}</span>
                        </div>
                      )}
                      {stop.city && (
                        <div className="detail-row">
                          <span className="detail-label">City:</span>
                          <span className="detail-value">{stop.city}</span>
                        </div>
                      )}
                      {stop.title && (stop.place || stop.city) && (
                        <div className="detail-row">
                          <span className="detail-label">Activity:</span>
                          <span className="detail-value">{stop.title}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="trip-itinerary-modal-footer">
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </dialog>
  );
}
