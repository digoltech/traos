"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { Armchair, BedDouble, BusFront, CircleHelp, Pencil, Percent, Plus, Tag, Trash2 } from "lucide-react";
import "../../styles/tour-pricing-editor.css";

export type TourBusType = "AC" | "NON_AC";
export type TourSeatType = "SLEEPER" | "SEATER" | "UPPER" | "LOWER";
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
  isDefault?: boolean;
};

const busTypes: TourBusType[] = ["AC", "NON_AC"];
const seatTypes: TourSeatType[] = ["SLEEPER", "SEATER", "UPPER", "LOWER"];
const busLabel = (value: TourBusType) => value === "AC" ? "AC" : "Non AC";
const seatLabel = (value: TourSeatType) => value[0] + value.slice(1).toLowerCase();
const categoryLabel = (bus: TourBusType, seat: TourSeatType) => `${busLabel(bus)} — ${seatLabel(seat)}`;

export function TourPricingEditor({
  prices,
  setPrices,
  selectedBusTypes,
  setSelectedBusTypes,
  selectedSeatTypes,
  setSelectedSeatTypes,
  errors,
  setErrors,
}: {
  prices: TourPriceDraft[];
  setPrices: Dispatch<SetStateAction<TourPriceDraft[]>>;
  selectedBusTypes: TourBusType[];
  setSelectedBusTypes: Dispatch<SetStateAction<TourBusType[]>>;
  selectedSeatTypes: TourSeatType[];
  setSelectedSeatTypes: Dispatch<SetStateAction<TourSeatType[]>>;
  errors: Record<string, string>;
  setErrors: Dispatch<SetStateAction<Record<string, string>>>;
}) {
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [addError, setAddError] = useState("");
  const [editingPrice, setEditingPrice] = useState<number | null>(null);
  const [editingDiscount, setEditingDiscount] = useState<number | null>(null);
  const categories = prices.filter((price) => price.kind === "PRICE");
  const discounts = prices.filter((price) => price.kind === "DISCOUNT");
  const availableCategories = selectedBusTypes.flatMap((bus) =>
    selectedSeatTypes
      .filter((seat) => !categories.some((price) => price.busType === bus && price.seatType === seat))
      .map((seat) => ({ value: `${bus}:${seat}`, label: categoryLabel(bus, seat) })),
  );

  function clearPricingErrors() {
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== "categories" && !key.startsWith("price-"))));
  }

  function updatePrice(index: number, patch: Partial<TourPriceDraft>) {
    clearPricingErrors();
    setPrices((rows) => rows.map((row, position) => position === index ? { ...row, ...patch } : row));
  }
  function addPrice() {
    const selected = availableCategories.find((option) => option.value === category);
    if (!selected) { setAddError("Choose an available category."); return; }
    if (!amount.trim() || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      setAddError("Enter a base price greater than zero.");
      return;
    }
    const [busType, seatType] = category.split(":") as [TourBusType, TourSeatType];
    setPrices((rows) => [...rows, {
      kind: "PRICE", label: categoryLabel(busType, seatType), amount,
      amountType: "FIXED", basis: "PERSON", audience: "", details: "",
      busType, seatType, isDefault: !rows.some((row) => row.kind === "PRICE"),
    }]);
    setCategory("");
    setAmount("");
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
  function addDiscount() {
    const audience = (["COUPLE", "CHILD"] as const).find((value) => !discounts.some((price) => price.audience === value));
    if (!audience) return;
    clearPricingErrors();
    setPrices((rows) => [...rows, {
      kind: "DISCOUNT", label: audience === "COUPLE" ? "Couple discount" : "Children discount",
      amount: "", amountType: "PERCENTAGE", basis: "PERSON", audience, details: "",
    }]);
  }
  function setDefault(index: number) {
    clearPricingErrors();
    setPrices((rows) => rows.map((row, position) => row.kind === "PRICE" ? { ...row, isDefault: position === index } : row));
  }

  return <div className="tour-pricing-editor">
    <p className="tour-pricing-intro">Set prices for different bus categories and add optional discounts.</p>

    <section className="tour-pricing-panel" aria-labelledby="tour-categories-title">
      <div className="tour-pricing-panel-heading">
        <span className="tour-pricing-panel-icon"><BusFront size={19} /></span>
        <div><h3 id="tour-categories-title">Select bus categories</h3><p>Choose the bus types and seat types for which you want to set prices.</p></div>
      </div>
      <div className="tour-pricing-choice-row"><strong>Bus type</strong><div className="tour-pricing-choices">
        {busTypes.map((bus) => {
          const selected = selectedBusTypes.includes(bus);
          const hasPrice = categories.some((price) => price.busType === bus);
          return <label key={bus} className={selected ? "selected" : ""} title={hasPrice ? "Remove its prices before deselecting this bus type" : undefined}>
            <input type="checkbox" checked={selected} disabled={hasPrice} onChange={(event) => { setSelectedBusTypes((current) => event.target.checked ? [...current, bus] : current.filter((value) => value !== bus)); clearPricingErrors(); }} />
            <BusFront size={17} aria-hidden="true" /> {busLabel(bus)}
          </label>;
        })}
      </div></div>
      <div className="tour-pricing-choice-row"><strong>Seat type</strong><div className="tour-pricing-choices">
        {seatTypes.map((seat) => {
          const selected = selectedSeatTypes.includes(seat);
          const hasPrice = categories.some((price) => price.seatType === seat);
          const Icon = seat === "SEATER" ? Armchair : BedDouble;
          return <label key={seat} className={selected ? "selected" : ""} title={hasPrice ? "Remove its prices before deselecting this seat type" : undefined}>
            <input type="checkbox" checked={selected} disabled={hasPrice} onChange={(event) => { setSelectedSeatTypes((current) => event.target.checked ? [...current, seat] : current.filter((value) => value !== seat)); clearPricingErrors(); }} />
            <Icon size={17} aria-hidden="true" /> {seatLabel(seat)}
          </label>;
        })}
      </div></div>
    </section>

    <section className="tour-pricing-panel" aria-labelledby="tour-add-price-title">
      <div className="tour-pricing-panel-heading">
        <span className="tour-pricing-panel-icon"><Tag size={19} /></span>
        <div><h3 id="tour-add-price-title">Add price</h3><p>Set a price for a selected category.</p></div>
      </div>
      <div className="tour-pricing-add-grid">
        <label><span className="tour-pricing-field-label">Category <b aria-hidden="true">*</b></span>
          <select value={category} onChange={(event) => { setCategory(event.target.value); setAddError(""); }}>
            <option value="">Select category</option>
            {availableCategories.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label><span className="tour-pricing-field-label">Base price (₹) <b aria-hidden="true">*</b></span>
          <input type="number" min="0.01" step="0.01" value={amount} onChange={(event) => { setAmount(event.target.value); setAddError(""); }} placeholder="Enter amount" />
        </label>
        <label><span className="tour-pricing-field-label">Price basis <CircleHelp size={13} aria-label="Prices are charged per person" /></span>
          <select value="PERSON" disabled><option value="PERSON">Per Person</option></select>
        </label>
        <button type="button" className="tour-pricing-add-button" onClick={addPrice} disabled={!availableCategories.length}><Plus size={16} /> Add price</button>
      </div>
      {addError && <p className="tour-pricing-error" role="alert">{addError}</p>}
      {errors.categories && <p className="tour-pricing-error" role="alert">{errors.categories}</p>}
    </section>

    <section className="tour-pricing-panel" aria-labelledby="tour-price-list-title">
      <div className="tour-pricing-panel-heading">
        <span className="tour-pricing-panel-icon"><Tag size={19} /></span>
        <div><h3 id="tour-price-list-title">Price list</h3><p>Prices you’ve added for this trip.</p></div>
      </div>
      {categories.length ? <div className="tour-pricing-table-scroll"><table className="tour-pricing-table"><thead><tr><th>Category</th><th>Base Price (₹)</th><th>Price Basis</th><th>Actions</th></tr></thead><tbody>
        {categories.map((price) => {
          const index = prices.indexOf(price);
          const editing = editingPrice === index;
          return <tr key={`${price.busType}-${price.seatType}`}>
            <td><div className="tour-pricing-category-cell"><BusFront size={17} aria-hidden="true" /><span>{price.label}</span>{price.isDefault && <small>Default</small>}</div>{editing && !price.isDefault && <button type="button" className="tour-pricing-default-button" onClick={() => setDefault(index)}>Make default</button>}</td>
            <td>{editing ? <input aria-label={`Base price for ${price.label}`} type="number" min="0.01" step="0.01" value={price.amount} onChange={(event) => updatePrice(index, { amount: event.target.value })} /> : Number(price.amount).toLocaleString("en-IN")}{errors[`price-${index}`] && <small className="tour-pricing-error">{errors[`price-${index}`]}</small>}</td>
            <td>Per Person</td>
            <td><div className="tour-pricing-row-actions"><button type="button" aria-label={editing ? `Finish editing ${price.label}` : `Edit ${price.label}`} onClick={() => setEditingPrice(editing ? null : index)}><Pencil size={16} /></button><button type="button" aria-label={`Remove ${price.label}`} onClick={() => removePrice(index)}><Trash2 size={16} /></button></div></td>
          </tr>;
        })}
      </tbody></table></div> : <p className="tour-pricing-empty">Choose a bus and seat type, then add your first price.</p>}
    </section>

    <section className="tour-pricing-panel" aria-labelledby="tour-discounts-title">
      <div className="tour-pricing-panel-heading tour-pricing-discounts-heading">
        <span className="tour-pricing-panel-icon"><Percent size={19} /></span>
        <div><h3 id="tour-discounts-title">Discounts (optional)</h3><p>Add couple offers or child fares.</p></div>
        <button type="button" className="tour-pricing-outline-button" onClick={addDiscount} disabled={discounts.length >= 2}><Plus size={15} /> Add discount</button>
      </div>
      {discounts.length > 0 && <div className="tour-pricing-table-scroll"><table className="tour-pricing-table tour-pricing-discount-table"><thead><tr><th>Discount name</th><th>Applies to</th><th>Type</th><th>Value</th><th>Actions</th></tr></thead><tbody>
        {discounts.map((price) => {
          const index = prices.indexOf(price);
          const editing = editingDiscount === index;
          return <tr key={`${price.audience}-${index}`}>
            <td>{editing ? <input aria-label="Discount name" value={price.label} onChange={(event) => updatePrice(index, { label: event.target.value })} /> : <strong>{price.label}</strong>}</td>
            <td><select aria-label={`Applies to for ${price.label}`} value={price.audience} onChange={(event) => updatePrice(index, { audience: event.target.value, label: event.target.value === "CHILD" ? "Children discount" : "Couple discount" })}><option value="COUPLE" disabled={discounts.some((other) => other !== price && other.audience === "COUPLE")}>Couples</option><option value="CHILD" disabled={discounts.some((other) => other !== price && other.audience === "CHILD")}>Children (0–12 years)</option></select></td>
            <td><select aria-label={`Discount type for ${price.label}`} value={price.amountType} onChange={(event) => updatePrice(index, { amountType: event.target.value as "FIXED" | "PERCENTAGE" })}><option value="PERCENTAGE">Percentage (%)</option><option value="FIXED">Fixed Amount (₹)</option></select></td>
            <td><div className="tour-pricing-value"><input aria-label={`Discount value for ${price.label}`} type="number" min="0.01" max={price.amountType === "PERCENTAGE" ? 100 : undefined} step="0.01" value={price.amount} onChange={(event) => updatePrice(index, { amount: event.target.value })} /><span>{price.amountType === "PERCENTAGE" ? "%" : "₹"}</span></div>{errors[`price-${index}`] && <small className="tour-pricing-error">{errors[`price-${index}`]}</small>}</td>
            <td><div className="tour-pricing-row-actions"><button type="button" aria-label={editing ? `Finish editing ${price.label}` : `Edit ${price.label}`} onClick={() => setEditingDiscount(editing ? null : index)}><Pencil size={16} /></button><button type="button" aria-label={`Remove ${price.label}`} onClick={() => { clearPricingErrors(); setPrices((rows) => rows.filter((_, position) => position !== index)); setEditingDiscount(null); }}><Trash2 size={16} /></button></div></td>
          </tr>;
        })}
      </tbody></table></div>}
    </section>
  </div>;
}
