"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ArrowRight } from "lucide-react";
import { getCatalog, money, type Catalog, type Interval } from "./api";
import "../../styles/billing.css";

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
  const [error, setError] = useState("");
  const plansAvailable = Boolean(catalog?.configured && catalog.plans.length);
  useEffect(() => {
    let active = true;
    getCatalog()
      .then((data) => {
        if (active) setCatalog(data);
      })
      .catch((cause) => {
        if (active) setError(cause.message);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <main className="billing-public">
      <section className="billing-intro" data-intro-root>
        <p className="eyebrow" data-intro="eyebrow">
          PLANS FOR BUS OPERATORS & TRAVEL AGENCIES
        </p>
        <h1 data-intro="line">
          <span>
            {plansAvailable ? (
              <>
                Try TravelOS free
                <br />
                for one month.
              </>
            ) : (
              "Plans for your travel business."
            )}
          </span>
        </h1>
        <p data-intro="copy">
          {plansAvailable ? (
            <>
              Choose a monthly or yearly plan. Your first month is free.
              <br />
              Authorize payment now — billing starts after the free month.
            </>
          ) : (
            "Digol TravelOS plans for agencies and operators running scheduled transport. Prices are published below as soon as they are live."
          )}
        </p>
        {plansAvailable && (
          <IntervalToggle value={interval} onChange={setInterval} />
        )}
      </section>
      {error && (
        <p role="alert" className="billing-notice">
          {error}
        </p>
      )}
      {!catalog && !error && <p role="status">Loading plans…</p>}
      {catalog && !catalog.plans.length && (
        <section className="billing-card billing-empty">
          <h2>Pricing is not available yet</h2>
          <p>Contact sales for plan details.</p>
          <Link href="/contact">Contact sales</Link>
        </section>
      )}
      <div className="billing-plan-grid" data-reveal-stagger>
        {catalog?.plans.map((plan) => {
          const price = plan.prices.find(
            (price) => price.interval === interval,
          );
          return (
            <article
              key={plan.id}
              data-reveal-item
              className={`billing-card ${plan.slug === "pro" ? "billing-featured" : ""}`}
            >
              <p className="eyebrow">
                {plan.slug === "pro"
                  ? "FOR GROWING AGENCIES"
                  : "FOR YOUR FIRST BRANCH"}
              </p>
              <h2>{plan.name}</h2>
              <p>{plan.description}</p>
              <div className="billing-price">
                {price ? money(price.amountPaise) : "Coming soon"}
                <small>
                  {price
                    ? `per ${interval === "yearly" ? "year, billed annually" : "month"}`
                    : "Pricing will be announced soon"}
                </small>
              </div>
              <ul>
                {[
                  "First month free for new agencies",
                  "Routes, bookings, branches and finance in one workspace",
                  "Cancel renewal any time",
                ].map((item) => (
                  <li key={item}>
                    <Check size={16} />
                    {item}
                  </li>
                ))}
              </ul>
              {price && catalog.configured ? (
                <Link
                  className="billing-primary"
                  href={`/auth/register?plan=${encodeURIComponent(plan.slug)}&interval=${interval}`}
                >
                  Start your free month <ArrowRight size={16} />
                </Link>
              ) : (
                <button className="billing-primary" disabled>
                  Available soon
                </button>
              )}
            </article>
          );
        })}
      </div>
      {plansAvailable && (
        <p className="billing-footnote">
          Prices are in INR and show the full amount charged. Yearly plans bill
          once a year after the free month.
          <br />
          Razorpay may require an authorization transaction to set up automatic
          payments.
        </p>
      )}
      <section className="billing-public-foot" data-reveal>
        <p className="eyebrow">PLAN QUESTIONS</p>
        <h2>Contact sales</h2>
        <p>Ask about pricing, features or setting up your agency.</p>
        <Link href="/contact">Book a demo</Link>
      </section>
    </main>
  );
}
