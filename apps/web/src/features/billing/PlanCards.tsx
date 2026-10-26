"use client";
import Link from "next/link";
import { signupPlanOffers as plans } from "@a-one-tours/shared";
import { Check, ArrowRight } from "lucide-react";
import type { Catalog, Interval } from "./api";
import "../../styles/billing.css";
import "../../styles/public-experience.css";
const formatPrice = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export function PlanCards({
  catalog,
  interval,
  onSelect,
  introductoryOffer = true,
  selectedSlug,
}: {
  catalog: Catalog | null;
  interval: Interval;
  onSelect?: (slug: string) => void;
  introductoryOffer?: boolean;
  selectedSlug?: string;
}) {
  return (
    <div className="billing-plan-grid">
      {plans.map((plan) => {
        const catalogPlan = catalog?.plans.find(
          (candidate) => candidate.slug === plan.slug,
        );
        const publishedPrice = catalogPlan?.prices.find(
          (price) => price.interval === interval,
        );
        const amountPaise =
          publishedPrice?.amountPaise ??
          (interval === "yearly" ? plan.yearlyPaise : plan.monthlyPaise);
        const monthlyPrice =
          catalogPlan?.prices.find((price) => price.interval === "monthly")
            ?.amountPaise ?? (catalogPlan ? 0 : plan.monthlyPaise);
        const savingsPaise = monthlyPrice ? monthlyPrice * 12 - amountPaise : 0;
        return (
          <article
            key={plan.slug}
            className={`billing-card billing-plan-card ${plan.slug === "pro" ? "billing-featured" : ""}${selectedSlug === plan.slug ? " billing-plan-selected" : ""}`}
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
                {introductoryOffer
                  ? "1 month free. Cancel anytime."
                  : "Cancel automatic renewal anytime."}
              </strong>
              <span>
                {interval === "yearly"
                  ? `${introductoryOffer ? "Then " : ""}${formatPrice(amountPaise)} yearly.${savingsPaise > 0 ? ` Save ${formatPrice(savingsPaise)} vs monthly.` : ""}`
                  : `${introductoryOffer ? "Then " : ""}${formatPrice(amountPaise)} every month.`}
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
            {onSelect ? (
              <button
                type="button"
                className="billing-primary"
                disabled={!publishedPrice}
                aria-pressed={
                  selectedSlug ? selectedSlug === plan.slug : undefined
                }
                onClick={() => onSelect(plan.slug)}
                aria-label={`Choose ${plan.name} ${interval} plan`}
              >
                {selectedSlug === plan.slug
                  ? "Selected"
                  : `Choose ${plan.name}`}{" "}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            ) : (
              <Link
                className="billing-primary"
                href={`/auth/register?plan=${plan.slug}&interval=${interval}`}
              >
                Choose plan <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
          </article>
        );
      })}
    </div>
  );
}
