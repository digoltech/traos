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
      <header className="billing-public-nav">
        <Link href="/" className="billing-wordmark">
          Digol <span>TravelOS</span>
        </Link>
        <Link href="/auth/login">
          Sign in <ArrowRight size={16} />
        </Link>
      </header>
      <section className="billing-intro">
        <p className="eyebrow">ROOM FOR YOUR NEXT CHAPTER</p>
        <h1>
          {plansAvailable ? (
            <>
              One month to make
              <br />
              yourself at home.
            </>
          ) : (
            "Plans for your travel team."
          )}
        </h1>
        <p>
          {plansAvailable ? (
            <>
              Choose your plan and try your travel workspace free for one month.
              <br />
              Authorize payment now. Your subscription starts billing after the
              trial.
            </>
          ) : (
            "Explore Digol TravelOS for your agency. Plan availability and prices are shown below when published."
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
          <h2>Plans are being prepared</h2>
          <p>
            Our subscription plans will be available shortly. Contact us to
            learn more.
          </p>
          <Link href="/contact">Contact us</Link>
        </section>
      )}
      <div className="billing-plan-grid">
        {catalog?.plans.map((plan) => {
          const price = plan.prices.find(
            (price) => price.interval === interval,
          );
          return (
            <article
              key={plan.id}
              className={`billing-card ${plan.slug === "pro" ? "billing-featured" : ""}`}
            >
              <p className="eyebrow">
                {plan.slug === "pro" ? "GROW TOGETHER" : "YOUR WORKSPACE"}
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
                  "One month free for new agencies",
                  "All current workspace features",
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
                  Start one month free <ArrowRight size={16} />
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
    </main>
  );
}
