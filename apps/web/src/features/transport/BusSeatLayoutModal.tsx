"use client";

import { useEffect, useRef, useState } from "react";
import { Armchair, X } from "lucide-react";
import { getSeatLayout, type Bus, type BusMapData } from "../auth/services/api-client";
import { SeatMap, SeatGlyph } from "./SeatMap";
import { cn } from "../../lib/utils";

function getSeatGridName(index: number, columns: number) {
  const row = String.fromCharCode(65 + Math.floor(index / columns));
  const col = (index % columns) + 1;
  return `${row}${col}`;
}

export function BusSeatLayoutModal({
  bus,
  onClose,
}: {
  bus: Bus;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [layout, setLayout] = useState<{
    rows: number;
    columns: number;
    mapData?: BusMapData;
    disabledSeats: string[];
    seatDetails?: Record<string, { type: string; restriction: string }>;
  } | null>(null);

  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getSeatLayout(bus.id)
      .then((data) => {
        if (!active) return;
        setLayout(data);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Unable to load seat layout");
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [bus.id]);

  const cols = layout?.columns || 4;
  const rows = layout?.rows || Math.ceil(bus.totalSeats / cols);
  const totalSlots = Math.max(bus.totalSeats, rows * cols);

  return (
    <div
      className="trip-resource-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="trip-resource-modal bus-seat-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bus-seat-modal-title"
        style={{
          width: "min(100%, 560px)",
          maxHeight: "90vh",
          overflowY: "auto",
        }}
      >
        <button
          ref={closeRef}
          className="trip-resource-modal-close"
          type="button"
          onClick={onClose}
          aria-label="Close"
        >
          <X size={19} />
        </button>

        <span className="eyebrow">Seat layout</span>
        <h2 id="bus-seat-modal-title" style={{ marginBottom: "6px" }}>
          {bus.busNumber}
        </h2>

        <div
          className="bus-seat-modal-meta flex items-center gap-2"
          style={{ marginBottom: "18px", flexWrap: "wrap" }}
        >
          <span
            className={cn(
              "bus-climate-pill",
              bus.climate === "AC" ? "is-ac" : "is-non-ac",
            )}
          >
            {bus.climate === "AC" ? "AC" : "Non-AC"}
          </span>
          <span className="font-semibold text-xs text-slate-700">
            {bus.totalSeats} seats
          </span>
          <span className="text-xs text-slate-500">
            · {bus.busType.replaceAll("_", " ")}
          </span>
          {bus.operator?.name && (
            <span className="text-xs text-slate-500">
              · {bus.operator.name}
            </span>
          )}
        </div>

        {loading ? (
          <div style={{ textAlign: "center", padding: "40px 0" }}>
            <p className="trip-resource-loading">Loading seat layout…</p>
          </div>
        ) : error ? (
          <p className="state-message state-error" role="alert">
            {error}
          </p>
        ) : bus.totalSeats === 0 ? (
          <div style={{ textAlign: "center", padding: "30px 10px" }}>
            <Armchair
              size={36}
              color="var(--muted)"
              style={{ margin: "0 auto 10px" }}
            />
            <h4>No seats configured</h4>
            <p className="text-xs text-slate-500">
              This bus does not have any seats or berths configured yet.
            </p>
          </div>
        ) : (
          <div className="fleet-seatmap-box" style={{ marginTop: "10px" }}>
            <SeatMap
              columns={cols}
              mapData={layout?.mapData}
              fixedSeatWidth={60}
              seats={Array.from({ length: totalSlots }, (_, index) => {
                const name = getSeatGridName(index, cols);
                return {
                  name,
                  type: layout?.seatDetails?.[name]?.type ?? "SINGLE",
                };
              })}
              renderSeat={({ name }) => {
                const unavailable = layout?.disabledSeats?.includes(name);
                const detail = layout?.seatDetails?.[name] ?? {
                  type: "SINGLE",
                  restriction: "ALL",
                };
                const seatType = (detail.type || "SINGLE")
                  .toLowerCase()
                  .replaceAll("_", "-");
                return (
                  <div
                    key={name}
                    className={`seat-unit ${unavailable ? "seat-unit-disabled" : ""}`}
                    title={`${name} · ${detail.type || "Seat"}`}
                  >
                    <div className={`seat-button seat-${seatType}`}>
                      <SeatGlyph type={detail.type || "SINGLE"} />
                      <b>{name}</b>
                    </div>
                  </div>
                );
              }}
            />
          </div>
        )}
      </section>
    </div>
  );
}
