"use client";
import Link from "next/link";
import { signupPlanOffers } from "@traos/shared";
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
  const availablePlans = catalog?.configured
    ? catalog.plans.filter((plan) => plan.enabled && plan.prices.length > 0)
    : [];
  if (!availablePlans.length)
    return (
      <div className="billing-plan-grid" role="status">
        <article className="billing-card billing-plan-card">
          <h2>Plans are being prepared</h2>
          <p>
            Online signup is temporarily unavailable. Contact us to arrange a
            demo.
          </p>
          <Link className="billing-primary" href="/contact">
            Contact sales <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </article>
      </div>
    );
  return (
    <div className="billing-plan-grid">
      {availablePlans.map((plan) => {
        const publishedPrice = plan.prices.find(
          (price) => price.interval === interval,
        );
        const amountPaise = publishedPrice?.amountPaise;
        const monthlyPrice = plan.prices.find(
          (price) => price.interval === "monthly",
        )?.amountPaise;
        const savingsPaise =
          monthlyPrice && amountPaise ? monthlyPrice * 12 - amountPaise : 0;
        const features =
          signupPlanOffers.find((offer) => offer.slug === plan.slug)
            ?.features ?? [];
        return (
          <article
            key={plan.slug}
            className={`billing-card billing-plan-card ${plan.slug === "pro" ? "billing-featured" : ""}${selectedSlug === plan.slug ? " billing-plan-selected" : ""}`}
          >
            <h2>{plan.name}</h2>
            <div className="billing-price">
              {amountPaise === undefined
                ? "Price unavailable"
                : formatPrice(amountPaise)}
              <small>
                {interval === "yearly"
                  ? "per year · billed annually"
                  : "per month"}
              </small>
            </div>
            <div className="billing-offer">
              {amountPaise !== undefined ? (
                <>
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
                </>
              ) : (
                <span>Choose another billing interval or contact sales.</span>
              )}
            </div>
            <ul>
              {features.map((item) => (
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
            ) : publishedPrice ? (
              <Link
                className="billing-primary"
                href={`/auth/register?plan=${plan.slug}&interval=${interval}`}
              >
                Choose plan <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ) : (
              <Link className="billing-primary" href="/contact">
                Contact sales <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
          </article>
        );
      })}
    </div>
  );
}
