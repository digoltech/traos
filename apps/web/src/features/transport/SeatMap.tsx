"use client";
import type { ReactNode } from "react";
import { CircleGauge } from "lucide-react";
import type { BusMapData } from "../auth/services/api-client";
import "../../styles/seat-map.css";

export type MapSeat = { name: string; type: string };

export function SeatGlyph({ type }: { type: string }) {
  const berth = type === "SLEEPER_LOWER" || type === "SLEEPER_UPPER";
  return (
    <span className={`seat-glyph ${berth ? "seat-glyph-berth" : "seat-glyph-chair"}`} aria-hidden="true">
      {berth ? (
        <svg viewBox="0 0 32 44" focusable="false">
          <rect x="4" y="2" width="24" height="40" rx="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <rect x="8" y="6" width="16" height="5" rx="2.5" fill="currentColor" opacity=".2" />
          <path d="M8 35h16" fill="none" stroke="currentColor" strokeWidth="1.4" opacity=".28" />
        </svg>
      ) : (
        <svg viewBox="0 0 36 28" focusable="false">
          <path d="M9 13V7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v6" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M6 13h24a2 2 0 0 1 2 2v5H4v-5a2 2 0 0 1 2-2Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          {type === "DOUBLE" ? (
            <>
              <rect x="7" y="15" width="9" height="3" rx="1.5" fill="currentColor" opacity=".2" />
              <rect x="20" y="15" width="9" height="3" rx="1.5" fill="currentColor" opacity=".2" />
            </>
          ) : (
            <rect x="9" y="15" width="18" height="3" rx="1.5" fill="currentColor" opacity=".2" />
          )}
          <path d="M7 20v3m22-3v3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )}
    </span>
  );
}

export function SeatMap({ seats, columns, mapData, renderSeat, onPlace, upperFirst = false, compact = false, fixedSeatWidth }: { seats: MapSeat[]; columns: number; mapData?: BusMapData; renderSeat: (seat: MapSeat) => ReactNode; onPlace?: (deck: "LOWER" | "UPPER", row: number) => void; upperFirst?: boolean; compact?: boolean; fixedSeatWidth?: number }) {
  const hasUpper = seats.some((seat) => seat.type === "SLEEPER_UPPER");
  const decks: Array<"LOWER" | "UPPER"> = hasUpper ? upperFirst ? ["UPPER", "LOWER"] : ["LOWER", "UPPER"] : ["LOWER"];
  const left = Math.min(columns - 1, Math.max(1, mapData?.leftSeats ?? Math.floor(columns / 2)));
  return <div className="bus-map-decks">{decks.map((deck) => {
    // Seats are stored in one ordered list, but each deck is a separate physical
    // floor. Re-index after filtering so one deck never inherits the other
    // deck's empty positions.
    const deckSeats = seats.filter((seat) => deck === "UPPER" ? seat.type === "SLEEPER_UPPER" : seat.type !== "SLEEPER_UPPER");
    const items = (mapData?.items ?? []).filter((item) => item.deck === deck);
    const rows = Math.max(
      deckSeats.length ? Math.ceil(deckSeats.length / columns) : 0,
      items.reduce((lastRow, item) => Math.max(lastRow, item.row), 0),
      onPlace && !deckSeats.length ? Math.ceil(seats.length / columns) : 0,
    );
    return <section key={deck} className="bus-map-deck" aria-label={`${deck === "LOWER" ? "Lower" : "Upper"} deck`}>
      <div className="bus-map-heading"><strong>{hasUpper ? `${deck === "LOWER" ? "Lower" : "Upper"} deck` : "Front of bus"}</strong>{deck === "LOWER" && <span aria-label="Driver on the right"><CircleGauge size={20} /> Driver</span>}</div>
      {columns >= 5 && <p className="bus-map-scroll-hint">Swipe sideways to see the whole map.</p>}
      <div className="bus-map-body" role={onPlace && columns >= 5 ? "region" : undefined} aria-label={onPlace && columns >= 5 ? `${deck === "LOWER" ? "Lower" : "Upper"} deck, scrollable seat map` : undefined} tabIndex={onPlace && columns >= 5 ? 0 : undefined}><div className={`bus-map-grid${compact ? " bus-map-grid-compact" : ""}${fixedSeatWidth ? " bus-map-grid-fixed" : ""}`} style={{ gridTemplateColumns: compact ? `repeat(${left}, 32px) 16px repeat(${columns - left}, 32px)` : fixedSeatWidth ? `repeat(${left}, ${fixedSeatWidth}px) ${onPlace ? 44 : 24}px repeat(${columns - left}, ${fixedSeatWidth}px)` : `repeat(${left}, minmax(${onPlace ? 44 : 0}px, 1fr)) ${onPlace ? 44 : 24}px repeat(${columns - left}, minmax(${onPlace ? 44 : 0}px, 1fr))` }}>
        {deckSeats.map((seat, index) => {
          const position = index % columns;
          return <div key={seat.name} className="bus-map-position" style={{ gridColumn: position + 1 + (position >= left ? 1 : 0), gridRow: Math.floor(index / columns) + 1 }}>{renderSeat(seat)}</div>;
        })}
        {onPlace && Array.from({ length: Math.max(1, rows) }, (_, index) => <button key={`place-${index}`} type="button" className="bus-map-place" style={{ gridRow: index + 1, gridColumn: left + 1 }} aria-label={`Place selected item on ${deck.toLowerCase()} deck, row ${index + 1}`} onClick={() => onPlace(deck, index + 1)}>+</button>)}
        {items.map((item) => <div key={item.id} className={`bus-map-marker bus-map-marker-${item.side.toLowerCase()}`} style={{ gridRow: item.row, gridColumn: item.side === "LEFT" ? 1 : item.side === "AISLE" ? left + 1 : columns + 1 }} title={`${item.type}, row ${item.row}, ${item.side.toLowerCase()}`}><span>{item.type}</span></div>)}
      </div>{items.length > 0 && <ul className="bus-map-items" aria-label="Layout items">{items.map((item) => <li key={item.id}>{item.type} · row {item.row} · {item.side.toLowerCase()}</li>)}</ul>}</div>
    </section>;
  })}</div>;
}
