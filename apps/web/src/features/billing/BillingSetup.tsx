"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  Clock3,
  CreditCard,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useAuth } from "../auth/components/AuthProvider";
import { PlanCards } from "./PlanCards";
import { IntervalToggle } from "./Pricing";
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
import "../../styles/billing-setup.css";
import { useStepFocus } from "../../ui/useStepFocus";

export function BillingSetup({
  previewEndsAt,
  daysLeft = 0,
  onExplore,
}: {
  previewEndsAt?: string | null;
  daysLeft?: number;
  onExplore?: () => void;
}) {
  const { user, refreshUser, logout } = useAuth();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [interval, setInterval] = useState<Interval>("monthly");
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [step, setStep] = useState(1);
  const panelRef = useStepFocus(step);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const owner = user?.role === "AGENCY_ADMIN";
  const allowed =
    summary &&
    !["PREVIEW", "SETUP_REQUIRED", "RESTRICTED"].includes(summary.access);

  useEffect(() => {
    if (!owner) return;
    let active = true;
    Promise.all([getCatalog(), billingRequest<BillingSummary>("/billing")])
      .then(([plans, billing]) => {
        if (!active) return;
        setCatalog(plans);
        setSummary(billing);
        setInterval(billing.subscription.billingInterval);
        if (
          billing.pending?.authorizedAt ||
          !["PREVIEW", "SETUP_REQUIRED", "RESTRICTED"].includes(billing.access)
        )
          setStep(3);
      })
      .catch((cause) => {
        if (active) setError(cause.message);
      });
    return () => {
      active = false;
    };
  }, [owner]);

  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to update billing. Please retry.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function selectPlan(planSlug: string) {
    await perform(async () => {
      const next = await billingRequest<Checkout>("/billing/checkout", {
        planSlug,
        interval,
      });
      setCheckout(next);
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
      setStep(3);
      setNotice(
        "Authorization received. We are checking your subscription status.",
      );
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
      setNotice(
        ["PREVIEW", "SETUP_REQUIRED", "RESTRICTED"].includes(next.access)
          ? "Confirmation is still pending. Wait a moment, then check again."
          : "Your subscription is ready. You can now use your workspace.",
      );
      await refreshUser();
    });
  }

  return (
    <section
      className="billing-setup"
      aria-labelledby="billing-setup-title"
      aria-busy={busy}
    >
      <header className="billing-setup-header">
        <div className="billing-setup-heading-copy">
          <span className="billing-setup-icon">
            <Sparkles size={22} aria-hidden="true" />
          </span>
          <p className="eyebrow">ACTIVATE YOUR WORKSPACE</p>
          <h1 id="billing-setup-title">
            {allowed
              ? "Your workspace is ready"
              : "Let’s set up your subscription"}
          </h1>
          <p id="billing-setup-description">
            {allowed
              ? "Your subscription is confirmed. Your workspace is ready for your next journey."
              : onExplore
                ? "Get to know your dashboard at your own pace. When you’re ready, choose a plan that grows with your agency."
                : "Choose a plan to keep your bookings, trips, and team moving. Your workspace and data are right where you left them."}
          </p>
          <div className="billing-setup-assurances">
            <span>
              <ShieldCheck size={15} aria-hidden="true" /> Secure checkout
            </span>
            <span>
              <CreditCard size={15} aria-hidden="true" /> Clear renewal pricing
            </span>
          </div>
        </div>
        <aside
          className="billing-preview-card"
          data-preview={Boolean(onExplore)}
        >
          <span className="billing-preview-card-label">
            <Clock3 size={16} aria-hidden="true" />{" "}
            {allowed
              ? "SUBSCRIPTION ACTIVE"
              : onExplore
                ? "YOUR FREE EXPLORATION"
                : "YOUR WORKSPACE"}
          </span>
          <strong>
            {allowed
              ? "You’re all set"
              : onExplore
                ? `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left to explore`
                : previewEndsAt
                  ? "Your free week is complete"
                  : "Ready for your next step"}
          </strong>
          <p>
            {allowed
              ? "Continue to your dashboard and get back to business."
              : onExplore
                ? "Full workspace access. No card needed to explore."
                : "Subscribe to continue. Your agency data stays saved."}
          </p>
          {onExplore && (
            <div
              className="billing-preview-progress"
              role="progressbar"
              aria-label="Free exploration time remaining"
              aria-valuemin={0}
              aria-valuemax={7}
              aria-valuenow={daysLeft}
            >
              <span
                style={{ width: `${Math.min(100, (daysLeft / 7) * 100)}%` }}
              />
            </div>
          )}
          {!allowed && previewEndsAt && (
            <small>
              {onExplore ? "Free access until " : "Free access ended "}
              {dateLabel(previewEndsAt)}
            </small>
          )}
        </aside>
      </header>
      {onExplore && (
        <div className="billing-explore-strip">
          <span>
            <strong>A little time to find your flow.</strong> Close this window
            and try your workspace. We’ll remind you as you explore.
          </span>
          <button type="button" onClick={onExplore}>
            Explore dashboard <ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>
      )}
      <ol
        className="billing-setup-steps"
        aria-label="Subscription setup progress"
      >
        {["Choose a plan", "Review & authorize", "Confirm access"].map(
          (label, index) => (
            <li
              key={label}
              aria-current={step === index + 1 ? "step" : undefined}
              data-complete={step > index + 1}
            >
              <span>
                {step > index + 1 ? (
                  <Check size={16} aria-hidden="true" />
                ) : (
                  index + 1
                )}
              </span>
              {label}
            </li>
          ),
        )}
      </ol>
      {error && (
        <p role="alert" className="billing-setup-error">
          {error}{" "}
          <button onClick={() => window.location.reload()}>Reload setup</button>
        </p>
      )}
      {notice && (
        <p role="status" className="billing-notice">
          {notice}
        </p>
      )}
      <div ref={panelRef}>
        {!owner ? (
          <div className="billing-card">
            <h2>Ask your agency owner to complete billing</h2>
            <p>
              Only the agency owner can choose a subscription and authorize
              payment. Your agency data is retained.
            </p>
          </div>
        ) : !summary || !catalog ? (
          <p role="status">Loading plans and your subscription…</p>
        ) : allowed ? (
          <div className="billing-card">
            <h2>
              <ShieldCheck size={22} aria-hidden="true" /> Subscription
              confirmed
            </h2>
            <p>Your {summary.subscription.planName} plan is ready.</p>
            <a className="billing-primary" href="/dashboard/home">
              Continue to dashboard
            </a>
          </div>
        ) : (
          <>
            {!summary.configured && (
              <p className="billing-setup-error" role="status">
                Payments are currently unavailable. Contact support to finish
                activation; your account is saved.
              </p>
            )}
            {step === 1 && (
              <div className="billing-setup-panel">
                <h2>1. Choose the plan that fits your agency</h2>
                <p>
                  Compare the same plans and prices shown on our pricing page.
                  The full renewal amount is shown below.
                </p>
                <IntervalToggle value={interval} onChange={setInterval} />
                <fieldset
                  disabled={busy || !summary.configured}
                  className="billing-setup-plan-fieldset"
                >
                  <legend className="visually-hidden">
                    Available subscription plans
                  </legend>
                  <PlanCards
                    catalog={catalog}
                    interval={interval}
                    onSelect={(slug) => void selectPlan(slug)}
                    introductoryOffer={
                      summary.subscription.billingProvider !== "LEGACY" &&
                      ["PREVIEW", "SETUP_REQUIRED"].includes(summary.access)
                    }
                  />
                </fieldset>
              </div>
            )}
            {step === 2 && checkout && (
              <div className="billing-card billing-setup-review">
                <h2>2. Review your subscription</h2>
                <dl className="billing-details">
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
                    <dt>
                      {checkout.trialEndsAt
                        ? "First subscription charge"
                        : "Billing starts"}
                    </dt>
                    <dd>
                      {dateLabel(checkout.trialEndsAt ?? checkout.startAt)}
                    </dd>
                  </div>
                </dl>
                <ol className="billing-setup-instructions">
                  <li>
                    {checkout.trialEndsAt
                      ? "Your introductory free month starts after successful payment authorization."
                      : "Returning subscriptions start paid billing on the date shown above."}
                  </li>
                  <li>
                    Authorize your payment method in Razorpay. An authorization
                    transaction may be required.
                  </li>
                  <li>
                    Your plan renews automatically until you cancel. Cancel
                    renewal from subscription settings at any time.
                  </li>
                </ol>
                {checkout.keyId.startsWith("rzp_test_") && (
                  <p className="billing-notice">
                    Test mode: no real subscription charges.
                  </p>
                )}
                <label className="billing-agreement">
                  <input
                    type="checkbox"
                    checked={agreed}
                    disabled={busy}
                    onChange={(event) => setAgreed(event.target.checked)}
                  />
                  <span>
                    I agree to automatic renewal of{" "}
                    {money(checkout.amountPaise)} per{" "}
                    {checkout.interval === "yearly" ? "year" : "month"},
                    starting{" "}
                    {dateLabel(checkout.trialEndsAt ?? checkout.startAt)}, until
                    I cancel.
                  </span>
                </label>
                <div className="billing-actions">
                  <button
                    className="billing-secondary"
                    disabled={busy}
                    onClick={() => {
                      setStep(1);
                      setCheckout(null);
                      setAgreed(false);
                    }}
                  >
                    Back to plans
                  </button>
                  <button
                    className="billing-primary"
                    disabled={busy || !agreed}
                    onClick={() => void confirm()}
                  >
                    {busy ? "Confirming…" : "Authorize with Razorpay"}
                  </button>
                </div>
              </div>
            )}
            {step === 3 && (
              <div className="billing-card billing-setup-review">
                <h2>3. Confirm your workspace access</h2>
                <p>
                  Authorization and subscription activation can take a moment.
                  Your workspace unlocks only after the payment provider
                  confirms access.
                </p>
                <button
                  className="billing-primary"
                  disabled={busy}
                  onClick={() => void refresh()}
                >
                  {busy ? "Checking…" : "Check payment status"}
                </button>
                <button
                  className="billing-secondary"
                  disabled={busy}
                  onClick={() => setStep(1)}
                >
                  Return to plans
                </button>
              </div>
            )}
          </>
        )}
      </div>
      <footer className="billing-setup-footer">
        <span>
          <ShieldCheck size={16} aria-hidden="true" /> Payments handled securely
          by Razorpay
        </span>
        <button
          className="billing-secondary"
          disabled={busy}
          onClick={() => void perform(logout)}
        >
          Sign out
        </button>
      </footer>
    </section>
  );
}
