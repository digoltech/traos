"use client";

import { useEffect, useId, useRef } from "react";
import { ArrowDownRight, ArrowUpRight, CalendarDays, IndianRupee, X } from "lucide-react";
import type { Trip } from "../auth/services/api-client";
import { Button } from "../../ui/Button";

export function TripPriceDialog({
  trip,
  locale,
  onClose,
}: {
  trip: Trip;
  locale: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const rules = trip.prices ?? [];
  const money = (value: number | string) =>
    Number(value).toLocaleString(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previous = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="trip-price-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <header className="trip-price-dialog-header">
        <div>
          <span className="trip-price-eyebrow">TRIP PRICING</span>
          <h2 id={titleId}>{trip.route.source} → {trip.route.destination || "Multiple destinations"}</h2>
          <p>
            <span>{trip.tripCode}</span>
            <span aria-hidden="true">·</span>
            <CalendarDays size={14} aria-hidden="true" />
            {new Date(trip.travelDate).toLocaleDateString(locale, {
              day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
            })}
          </p>
        </div>
        <button type="button" className="trip-price-dialog-close" aria-label="Close pricing" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <div className="trip-price-dialog-content">
        <div className="trip-price-base">
          <span className="trip-price-base-icon"><IndianRupee size={22} aria-hidden="true" /></span>
          <div>
            <span>Base fare</span>
            <strong>₹{money(trip.fare)}</strong>
            <small>per {trip.type === "TOUR" ? "person" : "seat"}</small>
          </div>
          <span className="trip-price-type">{trip.type === "TOUR" ? "Tour package" : "Regular trip"}</span>
        </div>

        <section className="trip-price-rules" aria-label="Additional pricing rules">
          <div className="trip-price-rules-heading">
            <div>
              <h3>Additional pricing rules</h3>
              <p>{rules.length ? "These prices or discounts may apply to this trip." : "No additional prices or discounts are set for this trip."}</p>
            </div>
            {rules.length > 0 && <span>{rules.length} {rules.length === 1 ? "rule" : "rules"}</span>}
          </div>
          {rules.length > 0 && (
            <ul>
              {rules.map((price, index) => (
                <li key={price.id ?? index}>
                  <span className={`trip-price-rule-icon ${price.kind === "DISCOUNT" ? "is-discount" : ""}`}>
                    {price.kind === "DISCOUNT" ? <ArrowDownRight size={17} aria-hidden="true" /> : <ArrowUpRight size={17} aria-hidden="true" />}
                  </span>
                  <div className="trip-price-rule-copy">
                    <strong>{price.label}</strong>
                    <span>{price.kind === "DISCOUNT" ? "Discount" : "Price"} · {price.basis.replaceAll("_", " ").toLowerCase()}{price.audience ? ` · ${price.audience}` : ""}</span>
                    {price.details && <p>{price.details}</p>}
                  </div>
                  <strong className={`trip-price-rule-value ${price.kind === "DISCOUNT" ? "is-discount" : ""}`}>
                    {price.kind === "DISCOUNT" ? "−" : ""}{price.amountType === "PERCENTAGE" ? `${price.amount}%` : `₹${money(price.amount)}`}
                  </strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <footer className="trip-price-dialog-footer">
        <span>Final fare depends on the selected booking details.</span>
        <Button variant="secondary" onClick={onClose}>Close</Button>
      </footer>
    </dialog>
  );
}
