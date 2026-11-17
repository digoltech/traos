"use client";
import { LocalizedValue } from "../../i18n/LocalizedValue";
import { Translate } from "../../i18n/Translate";

import "../../styles/transport.css";

import { useConfirmation } from "../../ui/ConfirmationModal";
import { useEffect, useState } from "react";
import { Accessibility, Armchair, Bed, Venus, X } from "lucide-react";
import { Badge } from "../../ui/Badge";
import { Card } from "../../ui/Card";
import { SectionHeader } from "../../ui/SectionHeader";
import { SeatGlyph, SeatMap } from "./SeatMap";
import type { BusMapData } from "../auth/services/api-client";
import { cn } from "../../lib/utils";

export type SeatLayoutData = {
  rows: number;
  columns: number;
  mapData?: BusMapData;
  disabledSeats: string[];
  seatDetails: Record<string, { type: string; restriction: string }>;
};

type SeatType = "SINGLE" | "DOUBLE" | "SLEEPER_LOWER" | "SLEEPER_UPPER";
type Restriction = "ALL" | "FEMALE" | "MALE" | "SENIOR";
const defaultDetail = {
  type: "SINGLE" as SeatType,
  restriction: "ALL" as Restriction,
};
const typeNames: Record<SeatType, string> = {
  SINGLE: "Single seat",
  DOUBLE: "Double seat",
  SLEEPER_LOWER: "Lower berth",
  SLEEPER_UPPER: "Upper berth",
};

function seatName(index: number, columns: number) {
  return `${String.fromCharCode(65 + Math.floor(index / columns))}${(index % columns) + 1}`;
}

export function createDefaultSeatLayout(totalSeats: number): SeatLayoutData {
  const columns = 4;
  return {
    rows: Math.max(1, Math.ceil(totalSeats / columns)),
    columns,
    disabledSeats: [],
    seatDetails: {},
  };
}

export function SeatLayoutEditor({
  totalSeats,
  busType,
  value,
  onChange,
  showGeometryControls = true,
}: {
  totalSeats: number;
  busType: string;
  value: SeatLayoutData;
  onChange: (layout: SeatLayoutData) => void;
  showGeometryControls?: boolean;
}) {
  const confirm = useConfirmation();
  const [selectedSeat, setSelectedSeat] = useState("");
  useEffect(() => {
    if (!selectedSeat) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setSelectedSeat(""); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [selectedSeat]);
  const update = (changes: Partial<SeatLayoutData>) =>
    onChange({ ...value, ...changes });
  const seatCount = Math.max(1, totalSeats || value.rows * value.columns);
  const selectedDetail = selectedSeat
    ? { ...defaultDetail, ...value.seatDetails[selectedSeat] }
    : defaultDetail;
  const showTypeSelector = busType === "SLEEPER" || (busType === "SEATER_SLEEPER" && selectedDetail.type.startsWith("SLEEPER"));

  function setSeatDetail(
    changes: Partial<{ type: SeatType; restriction: Restriction }>,
  ) {
    if (!selectedSeat) return;
    update({
      seatDetails: {
        ...value.seatDetails,
        [selectedSeat]: { ...selectedDetail, ...changes },
      },
    });
  }

  async function confirmReset() {
    if (!Object.keys(value.seatDetails).length && !value.disabledSeats.length)
      return true;
    return confirm({
      title: "Change the seat arrangement?",
      description:
        "Changing the layout will reset seat types, restrictions and unavailable seats. Save the bus to apply the new arrangement.",
      confirmLabel: "Change layout",
    });
  }
  async function selectSleeperLayout() {
    if (!(await confirmReset())) return;
    setSelectedSeat("");
    update({
      disabledSeats: [],
      seatDetails: Object.fromEntries(
        Array.from({ length: seatCount }, (_, index) => [
          seatName(index, value.columns),
          {
            ...defaultDetail,
            type: index % 2 === 0 ? "SLEEPER_LOWER" : "SLEEPER_UPPER",
          },
        ]),
      ),
    });
  }

  return (
    <div className="seat-layout-editor-style-82">
      {showGeometryControls && <Card className="layout-setup-card">
        <SectionHeader
          eyebrow={<Translate text={"LAYOUT SETUP"} />}
          title={<Translate text={"Plan the passenger seats"} />}
          action={
            <span className={cn("layout-seat-count")}>
              {seatCount} <Translate text={"seats"} />
            </span>
          }
        />
        {showGeometryControls && <>
        <div className={cn("form-grid")}>
          <label>
            <Translate text={"Rows"} />
            <input
              type="number"
              min="1"
              max="26"
              value={Math.ceil(seatCount / value.columns)}
              readOnly
              title="Rows follow the bus seat count and seats per row"
            />
          </label>
          <label>
            <Translate text={"Seats per row"} />
            <input
              type="number"
              min="1"
              max="8"
              value={value.columns}
              onChange={(event) => {
                const columns = Math.max(
                  1,
                  Math.min(8, Number(event.target.value)),
                );
                void confirmReset().then((approved) => {
                  if (approved) {
                    update({
                      columns,
                      rows: Math.ceil(seatCount / columns),
                      seatDetails: {},
                      disabledSeats: [],
                    });
                    setSelectedSeat("");
                  }
                });
              }}
            />
          </label>
        </div>
        <div className={cn("seat-layout-controls")}>
          <div
            className={cn("layout-mode-switch")}
            role="group"
            aria-label="Bus layout type"
          >
            <button
              type="button"
              className={cn(value.columns === 4 ? "active" : "")}
              onClick={() => {
                void confirmReset().then((approved) => {
                  if (approved) {
                    update({
                      columns: 4,
                      rows: Math.ceil(seatCount / 4),
                      seatDetails: {},
                      disabledSeats: [],
                    });
                    setSelectedSeat("");
                  }
                });
              }}
            >
              <Armchair size={15} /> <Translate text={"Seater"} />
            </button>
            {busType !== "SEATER" && <button
              type="button"
              className={cn(value.columns === 2 ? "active" : "")}
              onClick={() => void selectSleeperLayout()}
            >
              <Bed size={15} /> <Translate text={"Sleeper coach"} />
            </button>}
          </div>
          <span className={cn("muted")}>
            <Translate
              text={
                "Select seats to edit their type, passenger rules, or availability."
              }
            />
          </span>
        </div>
        </>}
      </Card>}

      <Card className="seat-layout-card">
        <SectionHeader
          eyebrow={<Translate text={"BUS SEAT MAP · FRONT"} />}
          title={<Translate text={"Seat plan"} />}
          action={
            <Badge>
              {seatCount - value.disabledSeats.length}{" "}
              <Translate text={"available"} />
            </Badge>
          }
        />
        <div className={cn("bus-editor")}>
          <div
            className={cn("bus-outline")}
            role="region"
            aria-label="Seat map"
            tabIndex={0}
          >
            <SeatMap columns={value.columns} mapData={value.mapData} fixedSeatWidth={80} seats={Array.from({ length: seatCount }, (_, index) => { const name = seatName(index, value.columns); return { name, type: value.seatDetails[name]?.type ?? "SINGLE" }; })} renderSeat={({ name }) => {
                const unavailable = value.disabledSeats.includes(name);
                const detail = { ...defaultDetail, ...value.seatDetails[name] };
                const type = detail.type as SeatType;
                const selected = selectedSeat === name;
                return (
                  <div
                    key={name}
                    className={cn(
                      `seat-unit ${unavailable ? "seat-unit-disabled" : ""} ${selected ? "seat-unit-selected" : ""}`,
                    )}
                  >
                    <button
                      type="button"
                      className={cn(
                        `seat-button seat-${type.toLowerCase().replaceAll("_", "-")} ${unavailable ? "seat-unavailable" : ""} ${detail.restriction === "FEMALE" ? "seat-female-only" : ""} ${detail.restriction === "SENIOR" ? "seat-senior-only" : ""} ${selected ? "is-selected" : ""}`,
                      )}
                      aria-pressed={selected}
                      aria-label={`${name}, ${typeNames[type]}`}
                      onClick={() => setSelectedSeat(name)}
                    >
                      <SeatGlyph type={type} />
                      <div className="seat-top-row" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "4px" }}>
                        <b>{name}</b>
                        {type === "SLEEPER_UPPER" && (
                          <span className="seat-berth-badge berth-upper" title="Upper berth (U)">U</span>
                        )}
                        {type === "SLEEPER_LOWER" && (
                          <span className="seat-berth-badge berth-lower" title="Lower berth (B)">B</span>
                        )}
                        {detail.restriction === "FEMALE" && <Venus size={13} className="seat-restriction-icon" aria-label="Female only" />}
                        {detail.restriction === "SENIOR" && <Accessibility size={13} className="seat-restriction-icon" aria-label="Senior only" />}
                      </div>
                      <small>
                        <LocalizedValue
                          value={
                            detail.restriction !== "ALL"
                              ? detail.restriction === "SENIOR"
                                ? "Senior"
                                : `${detail.restriction.toLowerCase()} only`
                              : type.startsWith("SLEEPER")
                                ? type.includes("LOWER")
                                  ? "Lower (B)"
                                  : "Upper (U)"
                                : type === "DOUBLE"
                                  ? "Double"
                                  : "Seat"
                          }
                        />
                      </small>
                    </button>
                  </div>
                );
            }} />
          </div>
          {selectedSeat && <div className="seat-editor-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedSeat(""); }}><section className={cn("seat-inspector", "seat-editor-modal")} role="dialog" aria-modal="true" aria-labelledby="seat-editor-title" aria-describedby="seat-editor-description">
            <button type="button" className="seat-editor-close" aria-label="Close seat editor" onClick={() => setSelectedSeat("")}><X size={18} /></button>
            {selectedSeat ? (
              <>
                <div className="seat-editor-heading">
                  <span className="seat-editor-heading-icon"><SeatGlyph type={selectedDetail.type} /></span>
                  <div>
                    <span className="seat-editor-eyebrow"><Translate text={"EDIT SEAT"} /></span>
                    <h3 id="seat-editor-title">Seat {selectedSeat}</h3>
                    <p id="seat-editor-description">{showTypeSelector ? "Choose the seat or berth type and who can book it." : "Choose who can book this seat."}</p>
                  </div>
                </div>
                <div className="seat-editor-fields">
                {showTypeSelector && <label>
                  <Translate text={"Seat or berth type"} />
                  <select
                    value={selectedDetail.type}
                    onChange={(event) =>
                      setSeatDetail({ type: event.target.value as SeatType })
                    }
                  >
                    {busType === "SLEEPER" && <option value="SINGLE">
                      <Translate text={"Single seat"} />
                    </option>}
                    <option value="SLEEPER_LOWER">
                      <Translate text={"Lower berth"} />
                    </option>
                    <option value="SLEEPER_UPPER">
                      <Translate text={"Upper berth"} />
                    </option>
                  </select>
                </label>}
                <label>
                  <Translate text={"Passenger eligibility"} />
                  <select
                    value={selectedDetail.restriction}
                    onChange={(event) =>
                      setSeatDetail({
                        restriction: event.target.value as Restriction,
                      })
                    }
                  >
                    <option value="ALL">
                      <Translate text={"Open to all"} />
                    </option>
                    <option value="FEMALE">
                      <Translate text={"Female only"} />
                    </option>
                    <option value="MALE">
                      <Translate text={"Male only"} />
                    </option>
                    <option value="SENIOR">
                      <Translate text={"Senior only"} />
                    </option>
                  </select>
                </label>
                </div>
                <div className="seat-editor-actions">
                <button
                  type="button"
                  className={cn("seat-inspector-disable")}
                  onClick={async () => {
                    const restoring =
                      value.disabledSeats.includes(selectedSeat);
                    if (
                      !(await confirm({
                        title: restoring
                          ? "Restore seat?"
                          : "Mark seat unavailable?",
                        description: `${selectedSeat}: ${restoring ? "make this seat available" : "mark this seat unavailable"} in the layout. Save the layout to apply this change.`,
                        confirmLabel: restoring
                          ? "Restore this seat"
                          : "Mark unavailable",
                        destructive: !restoring,
                      }))
                    )
                      return;
                    update({
                      disabledSeats: restoring
                        ? value.disabledSeats.filter(
                            (name) => name !== selectedSeat,
                          )
                        : [...value.disabledSeats, selectedSeat],
                    });
                  }}
                >
                  <LocalizedValue
                    value={
                      value.disabledSeats.includes(selectedSeat)
                        ? "Restore this seat"
                        : "Mark unavailable"
                    }
                  />
                </button>
                <button type="button" className="seat-editor-done" onClick={() => setSelectedSeat("")}>Done</button>
                </div>
              </>
            ) : (
              <div className={cn("seat-inspector-empty")}>
                <Armchair size={23} />
                <strong>
                  <Translate text={"Select a seat"} />
                </strong>
                <span>
                  <Translate
                    text={
                      "Choose any position on the map to edit its settings."
                    }
                  />
                </span>
              </div>
            )}
          </section></div>}
        </div>
        <div className={cn("seat-legend")}>
          <span>
            <i /> <Translate text={"Available"} />
          </span>
          <span>
            <i className={cn("seat-legend-unavailable")} />{" "}
            <Translate text={"Unavailable"} />
          </span>
          <span>
            <span className="seat-berth-badge berth-upper" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "18px", height: "18px", borderRadius: "4px", background: "#6366f1", color: "#fff", fontSize: "10px", fontWeight: 800 }}>U</span>{" "}
            <Translate text={"Upper berth (U)"} />
          </span>
          <span>
            <span className="seat-berth-badge berth-lower" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "18px", height: "18px", borderRadius: "4px", background: "#0284c7", color: "#fff", fontSize: "10px", fontWeight: 800 }}>B</span>{" "}
            <Translate text={"Lower berth (B)"} />
          </span>
          <span>
            <i className={cn("legend-seat-female")} />{" "}
            <Translate text={"Female only"} />
          </span>
          <span>
            <i className={cn("legend-seat-senior")} />{" "}
            <Translate text={"Senior only"} />
          </span>
        </div>
      </Card>
    </div>
  );
}
