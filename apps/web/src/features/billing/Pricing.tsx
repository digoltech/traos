"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ArrowRight } from "lucide-react";
import { getCatalog, type Catalog, type Interval } from "./api";
import "../../styles/billing.css";

const formatPrice = (paise: number) =>
  `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;

const plans = [
  {
    slug: "plus",
    name: "Plus",
    monthlyPaise: 99_900,
    yearlyPaise: 999_000,
    features: [
      "Routes, buses, trips and seat layouts",
      "Bookings, passenger records and ticket lookup",
      "Branches, staff roles and access controls",
      "Collections, cancellations and finance reports",
    ],
  },
  {
    slug: "pro",
    name: "Pro",
    monthlyPaise: 199_900,
    yearlyPaise: 1_999_000,
    features: [
      "Everything in Plus",
      "AI integration for operational insights",
      "Advanced finance and performance reporting",
      "Priority onboarding and support",
    ],
  },
] as const;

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
export function Pricing() {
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
  return (
    <main className="billing-public">
      <section className="billing-intro" data-intro-root>
        <h1 data-intro="line">
          <span>Plans that grow with your operation.</span>
        </h1>
        <p>
          Every plan starts with one month free. Pay yearly to save two more
          months.
        </p>
        <IntervalToggle value={interval} onChange={setInterval} />
        <p className="billing-interval-note" aria-live="polite">
          {interval === "yearly"
            ? "Annual billing is 10 months’ price for 12 months of access."
            : "Your first month is free; billing starts after the trial."}
        </p>
      </section>
      <div className="billing-plan-grid" data-reveal-stagger>
        {plans.map((plan) => {
          const amountPaise =
            interval === "yearly" ? plan.yearlyPaise : plan.monthlyPaise;
          const catalogPlan = catalog?.plans.find(
            (candidate) => candidate.slug === plan.slug,
          );
          const publishedPrice = catalogPlan?.prices.find(
            (price) =>
              price.interval === interval && price.amountPaise === amountPaise,
          );
          const checkoutAvailable = Boolean(
            catalog?.configured && publishedPrice,
          );
          const savingsPaise = plan.monthlyPaise * 12 - plan.yearlyPaise;
          return (
            <article
              key={plan.slug}
              data-reveal-item
              className={`billing-card billing-plan-card ${plan.slug === "pro" ? "billing-featured" : ""}`}
            >
              <h2>{plan.name}</h2>
              <div className="billing-price">
                {formatPrice(amountPaise)}
                <small>
                  {interval === "yearly"
                    ? "per year · billed annually"
                    : "per month"}
                </small>
              </div>
              <div className="billing-offer">
                <strong>
                  {interval === "yearly" ? "2 months free" : "1 month free"}
                </strong>
                <span>
                  {interval === "yearly"
                    ? `Then ${formatPrice(plan.yearlyPaise)} yearly · save ${formatPrice(savingsPaise)} vs monthly.`
                    : `Then ${formatPrice(plan.monthlyPaise)} every month.`}
                </span>
              </div>
              <ul>
                {plan.features.map((item) => (
                  <li key={item}>
                    <Check size={17} aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
              {checkoutAvailable ? (
                <Link
                  className="billing-primary"
                  href={`/auth/register?plan=${plan.slug}&interval=${interval}`}
                >
                  Start free month <ArrowRight size={16} aria-hidden="true" />
                </Link>
              ) : (
                <Link
                  className="billing-primary billing-primary-contact"
                  href="/contact"
                >
                  Contact to activate <ArrowRight size={16} aria-hidden="true" />
                </Link>
              )}
            </article>
          );
        })}
      </div>
      <section className="billing-public-foot" data-reveal>
        <h2>Contact sales</h2>
        <Link href="/contact">Book a demo</Link>
      </section>
    </main>
  );
}
