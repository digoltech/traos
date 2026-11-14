import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { TourPricingEditor, tourCategoryLabel, type TourBusType, type TourSeatType, type TourPriceDraft } from "../src/features/transport/TourPricingEditor";

const renderEditor = (bus: TourBusType[], seat: TourSeatType[]) => renderToStaticMarkup(
  <TourPricingEditor prices={[]} setPrices={() => {}} selectedBusTypes={bus} setSelectedBusTypes={() => {}} selectedSeatTypes={seat} setSelectedSeatTypes={() => {}} errors={{}} setErrors={() => {}} />,
);

describe("tour package pricing", () => {
  test("starts with seat and berth choices unavailable until a bus is chosen", () => {
    const html = renderEditor([], []);
    expect(html).toMatch(/aria-label="Seat type"[\s\S]*?disabled=""[\s\S]*?Seater/);
    expect(html).toMatch(/aria-label="Berth type"[\s\S]*?disabled=""[\s\S]*?Lower/);
  });
  test("seater shows its category and disables berth choices", () => {
    const html = renderEditor(["AC"], ["SEATER"]);
    expect(html).toContain("AC · Seater");
    expect(html).toMatch(/aria-label="Berth type"[\s\S]*?disabled=""[\s\S]*?Lower/);
    expect(html).toContain("Not needed for seater");
  });
  test("sleeper needs a berth before the price field is enabled", () => {
    const html = renderEditor(["NON_AC"], ["SLEEPER"]);
    expect(html).toContain("Complete the choices above");
    expect(html).toMatch(/Price per person \(₹\)[\s\S]*?disabled=""/);
    expect(tourCategoryLabel("NON_AC", "SLEEPER", "LOWER")).toBe("Non AC · Sleeper · Lower berth");
    expect(tourCategoryLabel("NON_AC", "SLEEPER", "UPPER")).toBe("Non AC · Sleeper · Upper berth");
  });
  test("live prices render separately from the builder", () => {
    const price: TourPriceDraft = { kind: "PRICE", label: "AC · Seater", amount: "850", amountType: "FIXED", basis: "PERSON", audience: "", details: "", busType: "AC", seatType: "SEATER", berthType: null, isDefault: true };
    const html = renderToStaticMarkup(<TourPricingEditor prices={[price]} setPrices={() => {}} selectedBusTypes={[]} setSelectedBusTypes={() => {}} selectedSeatTypes={[]} setSelectedSeatTypes={() => {}} errors={{}} setErrors={() => {}} />);
    expect(html).toContain("tour-pricing-main");
    expect(html).toContain("tour-pricing-live");
    expect(html).toContain("₹850");
  });
});
