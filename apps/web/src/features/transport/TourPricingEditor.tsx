"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { Armchair, BedDouble, BusFront, Pencil, Percent, Plus, Trash2 } from "lucide-react";
import "../../styles/tour-pricing-editor.css";

export type TourBusType = "AC" | "NON_AC";
export type TourSeatType = "SEATER" | "SLEEPER";
export type TourBerthType = "LOWER" | "UPPER";
export type TourPriceDraft = {
  kind: "PRICE" | "DISCOUNT";
  label: string;
  amount: string;
  amountType: "FIXED" | "PERCENTAGE";
  basis: string;
  audience: string;
  details: string;
  busType?: TourBusType;
  seatType?: TourSeatType;
  berthType?: TourBerthType | null;
  isDefault?: boolean;
};

const busTypes: TourBusType[] = ["AC", "NON_AC"];
const seatTypes: TourSeatType[] = ["SEATER", "SLEEPER"];
const berthTypes: TourBerthType[] = ["LOWER", "UPPER"];
export const tourCategoryLabel = (bus: TourBusType, seat: TourSeatType, berth?: TourBerthType | null) =>
  `${bus === "AC" ? "AC" : "Non AC"} · ${seat === "SEATER" ? "Seater" : "Sleeper"}${berth ? ` · ${berth === "LOWER" ? "Lower" : "Upper"} berth` : ""}`;

export function TourPricingEditor({ prices, setPrices, selectedBusTypes, setSelectedBusTypes, selectedSeatTypes, setSelectedSeatTypes, errors, setErrors, mode = "tour" }: {
  prices: TourPriceDraft[];
  setPrices: Dispatch<SetStateAction<TourPriceDraft[]>>;
  selectedBusTypes: TourBusType[];
  setSelectedBusTypes: Dispatch<SetStateAction<TourBusType[]>>;
  selectedSeatTypes: TourSeatType[];
  setSelectedSeatTypes: Dispatch<SetStateAction<TourSeatType[]>>;
  errors: Record<string, string>;
  setErrors: Dispatch<SetStateAction<Record<string, string>>>;
  mode?: "tour" | "transport";
}) {
  const [berthType, setBerthType] = useState<TourBerthType | null>(null);
  const [amount, setAmount] = useState("");
  const [addError, setAddError] = useState("");
  const [editingPrice, setEditingPrice] = useState<number | null>(null);
  const [editingDiscount, setEditingDiscount] = useState<number | null>(null);
  const busType = selectedBusTypes[0];
  const seatType = selectedSeatTypes[0];
  const chosenBerth = berthType;
  const ready = Boolean(busType && seatType);
  const category = ready ? tourCategoryLabel(busType!, seatType!, chosenBerth) : "Complete the choices above";
  const categories = prices.filter((price) => price.kind === "PRICE");
  const discounts = prices.filter((price) => price.kind === "DISCOUNT");
  const duplicate = ready && categories.some((price) => price.busType === busType && price.seatType === seatType && (price.berthType ?? null) === chosenBerth);

  function clearPricingErrors() {
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== "categories" && !key.startsWith("price-"))));
  }
  function updatePrice(index: number, patch: Partial<TourPriceDraft>) {
    clearPricingErrors();
    setPrices((rows) => rows.map((row, position) => position === index ? { ...row, ...patch } : row));
  }
  function addPrice() {
    if (!ready || !busType || !seatType) { setAddError("Choose a bus type and seat type first."); return; }
    if (duplicate) { setAddError("This category already has a price. Edit it in the live price list."); return; }
    if (!amount.trim() || !Number.isFinite(Number(amount)) || Number(amount) < (mode === "transport" ? 0 : 0.01)) { setAddError(mode === "transport" ? "Enter a fare of zero or more." : "Enter a price greater than zero."); return; }
    setPrices((rows) => [...rows, { kind: "PRICE", label: category, amount, amountType: "FIXED", basis: "PERSON", audience: "", details: "", busType, seatType, berthType: chosenBerth, isDefault: !rows.some((row) => row.kind === "PRICE") }]);
    setAmount("");
    setBerthType(null);
    setAddError("");
    clearPricingErrors();
  }
  function removePrice(index: number) {
    clearPricingErrors();
    setPrices((rows) => {
      const next = rows.filter((_, position) => position !== index);
      if (!next.some((row) => row.kind === "PRICE" && row.isDefault)) {
        const first = next.findIndex((row) => row.kind === "PRICE");
        if (first >= 0) next[first] = { ...next[first], isDefault: true };
      }
      return next;
    });
    setEditingPrice(null);
  }
  function setDefault(index: number) {
    clearPricingErrors();
    setPrices((rows) => rows.map((row, position) => row.kind === "PRICE" ? { ...row, isDefault: position === index } : row));
  }
  function addDiscount() {
    const audience = (["COUPLE", "CHILD", "CUSTOM"] as const).find((value) => !discounts.some((price) => price.audience === value));
    if (!audience) return;
    setPrices((rows) => [...rows, { kind: "DISCOUNT", label: audience === "COUPLE" ? "Couple discount" : audience === "CHILD" ? "Children discount" : "", amount: "", amountType: "PERCENTAGE", basis: "PERSON", audience, details: "" }]);
    clearPricingErrors();
  }

  return <div className="tour-pricing-editor">
    <div className="tour-pricing-main">
      <header className="tour-pricing-intro"><p>{mode === "transport" ? "Set fares by bus and seat type. The default fare applies when a seat has no matching category." : "Build one category at a time. Add a price, then choose the next combination."}</p></header>
      <section className="tour-pricing-panel" aria-labelledby="tour-category-builder-title">
        <div className="tour-pricing-panel-heading"><span className="tour-pricing-panel-icon"><BusFront size={19} /></span><div><h3 id="tour-category-builder-title">New price</h3><p>Choose each detail in order.</p></div></div>
        <div className="tour-pricing-builder-step"><div className="tour-pricing-step-title"><span>1</span><strong>Bus type</strong></div><div className="tour-pricing-choices" role="group" aria-label="Bus type">
          {busTypes.map((bus) => <button key={bus} type="button" aria-pressed={busType === bus} className={busType === bus ? "selected" : ""} onClick={() => { setSelectedBusTypes([bus]); setSelectedSeatTypes([]); setBerthType(null); setAddError(""); }}><BusFront size={17} aria-hidden="true" />{bus === "AC" ? "AC" : "Non AC"}</button>)}
        </div></div>
        <div className="tour-pricing-builder-step"><div className="tour-pricing-step-title"><span>2</span><strong>Seat type</strong></div><div className="tour-pricing-choices" role="group" aria-label="Seat type">
          {seatTypes.map((seat) => { const Icon = seat === "SEATER" ? Armchair : BedDouble; return <button key={seat} type="button" aria-pressed={seatType === seat} disabled={!busType} className={seatType === seat ? "selected" : ""} onClick={() => { setSelectedSeatTypes([seat]); setBerthType(null); setAddError(""); }}><Icon size={17} aria-hidden="true" />{seat === "SEATER" ? "Seater" : "Sleeper"}</button>; })}
        </div></div>
        <div className="tour-pricing-builder-step">
          <div className="tour-pricing-step-title">
            <span>3</span>
            <strong>Berth type</strong>
          </div>
          <div className="tour-pricing-step-content">
            <div className="tour-pricing-choices" role="group" aria-label="Berth type">
              {seatType === "SEATER" && (
                <button
                  type="button"
                  aria-pressed={chosenBerth === null}
                  disabled={!seatType}
                  className={chosenBerth === null ? "selected" : ""}
                  onClick={() => {
                    setBerthType(null);
                    setAddError("");
                  }}
                >
                  Normal
                </button>
              )}
              {berthTypes.map((berth) => (
                <button
                  key={berth}
                  type="button"
                  aria-pressed={chosenBerth === berth}
                  disabled={!seatType}
                  className={chosenBerth === berth ? "selected" : ""}
                  onClick={() => {
                    setBerthType(chosenBerth === berth ? null : berth);
                    setAddError("");
                  }}
                >
                  <span className="tour-berth-icon" aria-hidden="true">
                    {berth === "LOWER" ? "L" : "U"}
                  </span>
                  {berth === "LOWER" ? "Lower" : "Upper"}
                </button>
              ))}
            </div>
            <span className="tour-pricing-optional-badge">Optional</span>
          </div>
        </div>
        <div className="tour-pricing-price-entry"><div className="tour-pricing-category-preview"><span>Category</span><strong>{category}</strong></div><label><span>Price per person (₹)</span><input type="number" min={mode === "transport" ? "0" : "0.01"} step="0.01" inputMode="decimal" value={amount} disabled={!ready} onChange={(event) => { setAmount(event.target.value); setAddError(""); }} placeholder="Enter amount" /></label><button type="button" className="tour-pricing-add-button" onClick={addPrice} disabled={!ready || duplicate}><Plus size={16} /> Add price</button></div>
        {duplicate && <p className="tour-pricing-error" role="status">This category is already priced. Choose another combination or edit its price on the right.</p>}
        {addError && <p className="tour-pricing-error" role="alert">{addError}</p>}
        {errors.categories && <p className="tour-pricing-error" role="alert">{errors.categories}</p>}
      </section>
      <section className="tour-pricing-panel" aria-labelledby="tour-discounts-title">
        <div className="tour-pricing-panel-heading tour-pricing-discounts-heading">
          <span className="tour-pricing-panel-icon"><Percent size={19} /></span>
          <div><h3 id="tour-discounts-title">Discounts (optional)</h3></div>
          <button type="button" className="tour-pricing-outline-button" onClick={addDiscount} disabled={discounts.length >= 3}><Plus size={15} /> Add discount</button>
        </div>
        {discounts.map((price) => {
          const index = prices.indexOf(price);
          const editing = editingDiscount === index;
          const custom = price.audience === "CUSTOM";
          return (
            <div className="tour-pricing-discount-row" key={index}>
              <div className="tour-pricing-discount-name">
                <strong>{custom || editing
                  ? <input aria-label="Discount name" maxLength={80} value={price.label} onChange={(event) => updatePrice(index, { label: event.target.value })} placeholder="Discount name" />
                  : price.label}</strong>
              </div>
              <select
                aria-label={`Applies to for ${price.label || "custom discount"}`}
                value={price.audience}
                onChange={(event) => updatePrice(index, {
                  audience: event.target.value,
                  label: event.target.value === "CHILD" ? "Children discount" : event.target.value === "COUPLE" ? "Couple discount" : "",
                })}
              >
                <option value="COUPLE" disabled={discounts.some((other) => other !== price && other.audience === "COUPLE")}>Couples</option>
                <option value="CHILD" disabled={discounts.some((other) => other !== price && other.audience === "CHILD")}>Children</option>
                <option value="CUSTOM" disabled={discounts.some((other) => other !== price && other.audience === "CUSTOM")}>Custom</option>
              </select>
              <select aria-label={`Discount type for ${price.label || "custom discount"}`} value={price.amountType} onChange={(event) => updatePrice(index, { amountType: event.target.value as "FIXED" | "PERCENTAGE" })}>
                <option value="PERCENTAGE">% off</option>
                <option value="FIXED">₹ off</option>
              </select>
              <input aria-label={`Discount value for ${price.label || "custom discount"}`} type="number" min="0.01" max={price.amountType === "PERCENTAGE" ? 100 : undefined} step="0.01" value={price.amount} onChange={(event) => updatePrice(index, { amount: event.target.value })} placeholder="Value" />
              <div className="tour-pricing-row-actions">
                {!custom && <button type="button" aria-label={editing ? `Finish editing ${price.label}` : `Edit ${price.label}`} onClick={() => setEditingDiscount(editing ? null : index)}><Pencil size={16} /></button>}
                <button type="button" aria-label={`Remove ${price.label || "custom discount"}`} onClick={() => { clearPricingErrors(); setPrices((rows) => rows.filter((_, position) => position !== index)); setEditingDiscount(null); }}><Trash2 size={16} /></button>
              </div>
              {errors[`price-${index}`] && <small className="tour-pricing-error">{errors[`price-${index}`]}</small>}
            </div>
          );
        })}
      </section>
    </div>
    <aside className="tour-pricing-panel tour-pricing-live" aria-labelledby="tour-price-list-title"><div className="tour-pricing-panel-heading"><span className="tour-pricing-panel-icon"><BedDouble size={19} /></span><div><h3 id="tour-price-list-title">Live prices</h3><p aria-live="polite">{categories.length} {categories.length === 1 ? "category" : "categories"} added</p></div></div>
      {categories.length ? <div className="tour-pricing-live-list">{categories.map((price) => { const index = prices.indexOf(price); const editing = editingPrice === index; return <div className="tour-pricing-live-item" key={`${price.busType}-${price.seatType}-${price.berthType ?? ""}`}><div className="tour-pricing-live-item-head"><strong>{price.label}</strong>{price.isDefault && <span>Default</span>}</div><div className="tour-pricing-live-item-body"><div>{editing ? <input aria-label={`Price for ${price.label}`} type="number" min={mode === "transport" ? "0" : "0.01"} step="0.01" value={price.amount} onChange={(event) => updatePrice(index, { amount: event.target.value })} /> : <strong>₹{Number(price.amount).toLocaleString("en-IN")}</strong>}<small>per person</small></div><div className="tour-pricing-row-actions"><button type="button" aria-label={editing ? `Finish editing ${price.label}` : `Edit ${price.label}`} onClick={() => setEditingPrice(editing ? null : index)}><Pencil size={16} /></button><button type="button" aria-label={`Remove ${price.label}`} onClick={() => removePrice(index)}><Trash2 size={16} /></button></div></div>{!price.isDefault && <button type="button" className="tour-pricing-default-button" onClick={() => setDefault(index)}>Make default</button>}{errors[`price-${index}`] && <small className="tour-pricing-error">{errors[`price-${index}`]}</small>}</div>; })}</div> : <p className="tour-pricing-empty">Your prices will appear here as you add them.</p>}
    </aside>
  </div>;
}
