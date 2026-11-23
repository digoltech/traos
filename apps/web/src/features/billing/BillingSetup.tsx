"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Gift,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { signupPlanOffers } from "@traos/shared";
import { useAuth } from "../auth/components/AuthProvider";
import {
  authorizeCheckout,
  billingRequest,
  dateLabel,
  getCatalog,
  money,
  type BillingSummary,
  type Catalog,
  type Checkout,
  type Interval,
} from "./api";
import { useStepFocus } from "../../ui/useStepFocus";
import { trackLaunchEvent } from "../../lib/launch-analytics";
import "../../styles/billing-setup.css";

export function BillingSetup({
  previewEndsAt,
  daysLeft = 0,
  onExplore,
}: {
  previewEndsAt?: string | null;
  daysLeft?: number;
  onExplore?: () => void;
}) {
  const { user, refreshUser } = useAuth();
  const [catalog, setCatalog] = useState<Catalog>({
    configured: false,
    plans: [],
  });
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [interval, setInterval] = useState<Interval>("monthly");
  const [selected, setSelected] = useState("plus");
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [step, setStep] = useState(0);
  const panelRef = useStepFocus(step);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const owner = user?.role === "AGENCY_ADMIN";
  const freeAccess = user?.billingAccess === "PREVIEW";
  const active =
    summary &&
    !["PREVIEW", "SETUP_REQUIRED", "RESTRICTED"].includes(summary.access);
  const deadline =
    previewEndsAt ?? summary?.previewEndsAt ?? user?.billingPreviewEndsAt;
  const selectedPlan = catalog.plans.find((plan) => plan.slug === selected);
  const price = selectedPlan?.prices.find(
    (entry) => entry.interval === interval,
  );

  useEffect(() => {
    if (!owner) return;
    let current = true;
    Promise.all([getCatalog(), billingRequest<BillingSummary>("/billing")])
      .then(([plans, billing]) => {
        if (!current) return;
        setCatalog(plans);
        setSummary(billing);
        setInterval(billing.subscription.billingInterval);
        setSelected(billing.subscription.selectedPlanSlug || "plus");
        if (billing.pending?.authorizedAt) setStep(4);
      })
      .catch((cause) => {
        if (current) setError(cause.message);
      });
    return () => {
      current = false;
    };
  }, [owner]);

  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  function explore() {
    if (onExplore) onExplore();
    else window.location.assign("/dashboard/home");
  }
  async function selectPlan() {
    if (!summary?.configured || !price) return;
    await perform(async () => {
      setCheckout(
        await billingRequest<Checkout>("/billing/checkout", {
          planSlug: selected,
          interval,
        }),
      );
      setAgreed(false);
      setStep(2);
    });
  }
  async function confirm() {
    if (!checkout || !agreed) return;
    await perform(async () => {
      const authorization = await authorizeCheckout(checkout);
      const next = await billingRequest<BillingSummary>("/billing/verify", {
        attemptId: checkout.attemptId,
        ...authorization,
      });
      setSummary(next);
      if (next.current?.authorizedAt || next.pending?.authorizedAt)
        trackLaunchEvent("Subscription Authorized");
      setStep(4);
      await refreshUser();
    });
  }
  async function refresh() {
    await perform(async () => {
      const next = await billingRequest<BillingSummary>(
        "/billing/reconcile",
        {},
      );
      setSummary(next);
      if (["PREVIEW", "SETUP_REQUIRED", "RESTRICTED"].includes(next.access))
        setNotice("Confirmation is on its way. Check again in a moment.");
      await refreshUser();
    });
  }

  return (
    <section
      className="billing-welcome"
      aria-labelledby="billing-setup-title"
      aria-busy={busy}
    >
      <aside
        className="billing-welcome-art"
        aria-label="A welcome gift from Traos"
      >
        <span className="billing-welcome-brand">
          traos<span>by DigolTech</span>
        </span>
        <div className="billing-gift-art" aria-hidden="true">
          <span className="billing-gift-spark spark-one">
            <Sparkles size={24} />
          </span>
          <span className="billing-gift-spark spark-two">
            <Sparkles size={16} />
          </span>
          <div className="billing-gift-box">
            <Gift strokeWidth={1.25} />
          </div>
        </div>
        <div className="billing-welcome-art-copy">
          <span className="billing-welcome-tag">
            A LITTLE SOMETHING FROM US
          </span>
          <h2>
            Your next chapter.
            <br />
            Our treat.
          </h2>
          <p>
            More journeys. Less busywork.
            <br />
            Make yourself at home.
          </p>
        </div>
        <span className="billing-welcome-art-footer">
          <ShieldCheck size={14} /> Built for your travel business
        </span>
      </aside>
      <div className="billing-welcome-content">
        <header className="billing-welcome-header">
          <span className="billing-welcome-tag">
            {active
              ? "YOU’RE ALL SET"
              : step === 0 && freeAccess
                ? "WELCOME TO YOUR WORKSPACE"
                : "YOUR NEXT STEP"}
          </span>
          <h1 id="billing-setup-title">
            {active
              ? "Ready for the road ahead."
              : step === 0
                ? freeAccess
                  ? "A month on us."
                  : "Find your perfect plan."
                : step === 1
                  ? "A plan for your journey."
                  : step === 2
                    ? "Make it official."
                    : step === 3
                      ? "You’re in control."
                      : "Nearly there."}
          </h1>
          <p id="billing-setup-description">
            {active
              ? "Your subscription is confirmed. Let’s get back to business."
              : step === 0 && freeAccess
                ? "Our welcome gift to your agency: one month of free workspace access. No card needed."
                : step === 1
                  ? "Simple pricing. Room to grow. Choose what works for your team."
                  : step === 2
                    ? "Review your renewal details before secure authorization."
                    : step === 3
                      ? "Authorize your subscription when you’re ready."
                      : step === 4
                        ? "We’re checking your subscription confirmation."
                        : "Keep your bookings, trips, and team moving together."}
          </p>
        </header>
        <div ref={panelRef} className="billing-welcome-panel">
          {active ? (
            <div className="billing-welcome-success">
              <ShieldCheck size={40} />
              <h2>Welcome aboard</h2>
              <p>Your {summary.subscription.planName} plan is ready.</p>
              <button className="billing-welcome-primary" onClick={explore}>
                Go to dashboard <ArrowRight size={17} />
              </button>
            </div>
          ) : step === 0 ? (
            <>
              {freeAccess ? (
                <div className="billing-gift-ticket">
                  <div>
                    <span className="billing-welcome-tag">
                      YOUR WELCOME GIFT
                    </span>
                    <strong>
                      1 month <em>free</em>
                    </strong>
                    <p>Full workspace access · No card required</p>
                  </div>
                  <Gift size={35} strokeWidth={1.4} aria-hidden="true" />
                  {deadline && (
                    <small>
                      {daysLeft > 0 && daysLeft < 28
                        ? `${daysLeft} days remaining · `
                        : ""}
                      Yours until {dateLabel(deadline)}
                    </small>
                  )}
                </div>
              ) : (
                <div className="billing-welcome-summary">
                  <Sparkles size={24} />
                  <h2>Good things ahead</h2>
                  <p>
                    Find the right subscription for your agency and continue
                    your journey.
                  </p>
                </div>
              )}
              <ul className="billing-gift-benefits">
                <li>
                  <Check size={16} /> Manage trips & bookings
                </li>
                <li>
                  <Check size={16} /> Bring your team together
                </li>
                <li>
                  <Check size={16} /> Keep track of your business
                </li>
              </ul>
              {freeAccess && (
                <button className="billing-welcome-primary" onClick={explore}>
                  Enjoy my free month <Gift size={17} />
                </button>
              )}
              {owner ? (
                <button
                  className={
                    freeAccess
                      ? "billing-welcome-text-button"
                      : "billing-welcome-primary"
                  }
                  onClick={() => setStep(1)}
                >
                  {freeAccess ? "Explore plans first" : "Explore plans"}{" "}
                  <ArrowRight size={16} />
                </button>
              ) : (
                <p className="billing-welcome-footnote">
                  Your agency owner manages subscriptions for your team.
                </p>
              )}
            </>
          ) : step === 1 ? (
            <>
              <div className="billing-welcome-plan-toolbar">
                <h2>Choose your plan</h2>
                <div
                  className="billing-welcome-interval"
                  aria-label="Billing interval"
                >
                  {(["monthly", "yearly"] as const).map((value) => (
                    <button
                      key={value}
                      aria-pressed={interval === value}
                      disabled={busy}
                      onClick={() => setInterval(value)}
                    >
                      {value === "monthly" ? "Monthly" : "Yearly"}
                    </button>
                  ))}
                </div>
              </div>
              <div
                className="billing-welcome-plans"
                aria-label="Subscription plans"
              >
                {signupPlanOffers.map((offer) => {
                  const plan = catalog.plans.find(
                    (entry) => entry.slug === offer.slug,
                  );
                  const amount = plan?.prices.find(
                    (entry) => entry.interval === interval,
                  )?.amountPaise;
                  return (
                    <button
                      key={offer.slug}
                      className="billing-welcome-plan"
                      aria-pressed={selected === offer.slug}
                      disabled={busy || amount === undefined}
                      onClick={() => setSelected(offer.slug)}
                    >
                      <span className="billing-welcome-plan-top">
                        <strong>{offer.name}</strong>
                        <span className="billing-plan-radio">
                          {selected === offer.slug && <Check size={12} />}
                        </span>
                      </span>
                      <span className="billing-welcome-plan-price">
                        {money(
                          amount ??
                            (interval === "yearly"
                              ? offer.yearlyPaise
                              : offer.monthlyPaise),
                        )}
                        <small>
                          /{interval === "yearly" ? "year" : "month"}
                        </small>
                      </span>
                      <span className="billing-welcome-plan-features">
                        {offer.features.slice(0, 3).map((feature) => (
                          <span key={feature}>
                            <Check size={13} />
                            {feature}
                          </span>
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="billing-welcome-footnote">
                {freeAccess
                  ? "Your welcome month is already included. Explore now, subscribe when you’re ready."
                  : "Renewal pricing shown above. Cancel automatic renewal anytime."}
              </p>
              {summary?.configured ? (
                <button
                  className="billing-welcome-primary"
                  disabled={busy || !price}
                  onClick={() => void selectPlan()}
                >
                  {busy
                    ? "Preparing…"
                    : `Continue with ${selectedPlan?.name ?? "your plan"}`}{" "}
                  <ArrowRight size={17} />
                </button>
              ) : freeAccess ? (
                <button className="billing-welcome-primary" onClick={explore}>
                  Enjoy my free month <Gift size={17} />
                </button>
              ) : (
                <a className="billing-welcome-primary" href="/contact">
                  Talk to our team <ArrowRight size={17} />
                </a>
              )}
              <button
                className="billing-welcome-text-button"
                disabled={busy}
                onClick={() => setStep(0)}
              >
                <ArrowLeft size={15} /> Back
              </button>
            </>
          ) : step === 2 && checkout ? (
            <>
              <h2>Review your subscription</h2>
              <dl className="billing-welcome-details">
                <div>
                  <dt>Selected plan</dt>
                  <dd>{checkout.planName}</dd>
                </div>
                <div>
                  <dt>Automatic renewal</dt>
                  <dd>
                    {money(checkout.amountPaise)} /{" "}
                    {checkout.interval === "yearly" ? "year" : "month"}
                  </dd>
                </div>
                <div>
                  <dt>First charge</dt>
                  <dd>{dateLabel(checkout.trialEndsAt ?? checkout.startAt)}</dd>
                </div>
              </dl>
              <p className="billing-welcome-footnote">
                {checkout.trialEndsAt
                  ? "One introductory month is included after authorization. "
                  : ""}
                Razorpay may require an authorization transaction. Cancel
                renewal anytime in billing settings.
              </p>
              <button
                className="billing-welcome-primary"
                onClick={() => setStep(3)}
              >
                Continue to authorization <ArrowRight size={17} />
              </button>
              <button
                className="billing-welcome-text-button"
                onClick={() => {
                  setStep(1);
                  setCheckout(null);
                  setAgreed(false);
                }}
              >
                <ArrowLeft size={15} /> Back to plans
              </button>
            </>
          ) : step === 3 && checkout ? (
            <>
              <h2>
                {checkout.planName} · {money(checkout.amountPaise)} /{" "}
                {checkout.interval === "yearly" ? "year" : "month"}
              </h2>
              <p className="billing-welcome-footnote">
                Your plan renews automatically. You can cancel renewal anytime
                in billing settings. Razorpay may require an authorization
                transaction.
              </p>
              <label className="billing-welcome-agreement">
                <input
                  type="checkbox"
                  checked={agreed}
                  disabled={busy}
                  onChange={(event) => setAgreed(event.target.checked)}
                />
                <span>
                  I agree to automatic renewal of {money(checkout.amountPaise)}{" "}
                  per {checkout.interval === "yearly" ? "year" : "month"},
                  starting {dateLabel(checkout.trialEndsAt ?? checkout.startAt)}
                  , until I cancel.
                </span>
              </label>
              <button
                className="billing-welcome-primary"
                disabled={busy || !agreed}
                onClick={() => void confirm()}
              >
                {busy ? "Confirming…" : "Authorize securely"}{" "}
                <ShieldCheck size={17} />
              </button>
              <button
                className="billing-welcome-text-button"
                disabled={busy}
                onClick={() => {
                  setStep(2);
                }}
              >
                <ArrowLeft size={15} /> Review details
              </button>
            </>
          ) : (
            <div className="billing-welcome-success">
              <ShieldCheck size={40} />
              <h2>One last check</h2>
              <p>
                Your payment provider will confirm when your subscription is
                ready.
              </p>
              <button
                className="billing-welcome-primary"
                disabled={busy}
                onClick={() => void refresh()}
              >
                {busy ? "Checking…" : "Check subscription status"}
              </button>
              <button
                className="billing-welcome-text-button"
                disabled={busy}
                onClick={() => setStep(1)}
              >
                Back to plans
              </button>
            </div>
          )}
          {error && (
            <p role="alert" className="billing-welcome-error">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="billing-welcome-footnote">
              {notice}
            </p>
          )}
        </div>
        <footer className="billing-welcome-footer">
          <span>
            <ShieldCheck size={14} />{" "}
            {freeAccess && step < 2
              ? "No payment. No pressure."
              : "Secure payments by Razorpay"}
          </span>
          <span>
            {step === 0
              ? "Made for your next chapter"
              : `${Math.min(step, 4)} / 4`}
          </span>
        </footer>
      </div>
    </section>
  );
}
