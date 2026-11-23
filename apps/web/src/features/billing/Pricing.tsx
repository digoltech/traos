"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { getCatalog, type Catalog, type Interval } from "./api";
import "../../styles/billing.css";
import { PlanCards } from "./PlanCards";

export function IntervalToggle({
  value,
  onChange,
}: {
  value: Interval;
  onChange: (value: Interval) => void;
}) {
  return (
    <div className="billing-toggle" role="group" aria-label="Billing interval">
      {(["monthly", "yearly"] as const).map((interval) => (
        <button
          key={interval}
          type="button"
          aria-pressed={value === interval}
          onClick={() => onChange(interval)}
        >
          {interval === "monthly" ? "Monthly" : "Yearly"}
        </button>
      ))}
    </div>
  );
}
export function Pricing({ embedded = false }: { embedded?: boolean }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [interval, setInterval] = useState<Interval>("monthly");
  useEffect(() => {
    let active = true;
    getCatalog()
      .then((data) => {
        if (active) setCatalog(data);
      })
      .catch(() => {
        if (active) setCatalog(null);
      });
    return () => {
      active = false;
    };
  }, []);
  const pricingContent = (
    <>
      <section className="billing-intro" data-intro-root>
        {embedded ? (
          <h2 data-intro="line">
            <span>Plans that grow with your operation</span>
          </h2>
        ) : (
          <h1 data-intro="line">
            <span>Plans that grow with your operation.</span>
          </h1>
        )}
        <p>
          {catalog?.configured && catalog.plans.length
            ? "1 month free. Cancel anytime. Choose monthly or yearly billing; subscription charges begin after your introductory free month."
            : "Online plans are being prepared. Contact us to discuss your agency's needs."}
        </p>
        <IntervalToggle value={interval} onChange={setInterval} />
        <p className="billing-interval-note" aria-live="polite">
          {!catalog?.configured || !catalog.plans.length
            ? "Published prices will appear here when online signup opens."
            : interval === "yearly"
              ? "Annual savings are separate from your introductory free month. The full annual amount is billed after the trial."
              : "Your first month is free; billing starts after the trial."}
        </p>
      </section>
      <PlanCards catalog={catalog} interval={interval} />
      <section className="billing-public-foot" data-reveal>
        <h2>Contact sales</h2>
        <Link href="/contact">Book a demo</Link>
      </section>
    </>
  );
  if (embedded) {
    return (
      <section
        className="billing-public billing-home ops-container"
        id="home-pricing"
        aria-label="Pricing plans"
      >
        {pricingContent}
      </section>
    );
  }
  return <main className="billing-public">{pricingContent}</main>;
}
