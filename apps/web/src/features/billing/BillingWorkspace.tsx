"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getCurrentUser, logout } from "../auth/services/api-client";
import type { AuthUser } from "../auth/types";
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
import { IntervalToggle } from "./Pricing";
import "../../styles/billing.css";

export function BillingWorkspace({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [planSlug, setPlanSlug] = useState("plus");
  const [interval, setInterval] = useState<Interval>("monthly");
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  useEffect(() => {
    let active = true;
    async function load() {
      const account = await getCurrentUser();
      if (!active) return;
      setUser(account);
      if (account.role !== "AGENCY_ADMIN") return;
      const [billing, plans] = await Promise.all([
        billingRequest<BillingSummary>("/billing"),
        getCatalog(),
      ]);
      if (!active) return;
      setSummary(billing);
      setCatalog(plans);
      setPlanSlug(billing.subscription.selectedPlanSlug);
      setInterval(billing.subscription.billingInterval);
    }
    void load().catch((cause) => {
      if (active) setError(cause.message);
    });
    return () => {
      active = false;
    };
  }, []);
  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to update billing",
      );
    } finally {
      setBusy(false);
    }
  }
  const prepare = () =>
    perform(async () => {
      setAgreed(false);
      setCheckout(
        await billingRequest<Checkout>("/billing/checkout", {
          planSlug,
          interval,
        }),
      );
    });
  const authorize = () =>
    perform(async () => {
      if (!checkout || !agreed) return;
      const authorization = await authorizeCheckout(checkout);
      const next = await billingRequest<BillingSummary>("/billing/verify", {
        attemptId: checkout.attemptId,
        ...authorization,
      });
      setSummary(next);
      setCheckout(null);
      setAgreed(false);
      setNotice(
        next.pending?.authorizedAt
          ? next.pending.purpose === "CHANGE"
            ? "Your change is authorized and scheduled for the next renewal."
            : "Authorization is confirmed. Waiting for Razorpay to confirm the subscription payment. Refresh payment status shortly."
          : !["SETUP_REQUIRED", "RESTRICTED"].includes(next.access)
            ? "Your subscription is authorized. Your workspace is ready. Continue to your dashboard below."
            : "Authorization is awaiting confirmation. Refresh payment status shortly.",
      );
      router.refresh();
    });
  const refresh = () =>
    perform(async () => {
      setSummary(
        await billingRequest<BillingSummary>("/billing/reconcile", {}),
      );
      router.refresh();
      setNotice("Billing is up to date.");
    });
  const cancel = (pendingOnly: boolean) =>
    perform(async () => {
      setSummary(
        await billingRequest<BillingSummary>("/billing/cancel", {
          pendingOnly,
        }),
      );
      setCheckout(null);
      setAgreed(false);
      router.refresh();
      setNotice(
        pendingOnly
          ? "The pending checkout or change has been canceled. Check the current renewal status below before leaving."
          : "Automatic renewal is canceled. Your remaining trial or paid access is retained.",
      );
    });
  const selectedPrice = catalog?.plans
    .find((plan) => plan.slug === planSlug)
    ?.prices.find((price) => price.interval === interval);
  const access = summary?.access;
  const allowed = access && !["SETUP_REQUIRED", "RESTRICTED"].includes(access);
  return (
    <div className={`billing-page${embedded ? " billing-embedded" : ""}`}>
      {!embedded && (
        <nav className="billing-public-nav">
          <Link className="billing-wordmark" href="/">
            Digol <span>TravelOS</span>
          </Link>
          <button
            className="billing-secondary"
            onClick={() => void logout().then(() => router.push("/auth/login"))}
          >
            Sign out
          </button>
        </nav>
      )}
      {!embedded && (
        <header>
          <p className="eyebrow">YOUR SUBSCRIPTION</p>
          <h1>
            {access === "SETUP_REQUIRED"
              ? "Your first month is on us."
              : "Subscription & billing"}
          </h1>
          <p>Manage your plan, automatic renewal, and payments in one place.</p>
          <Link href="/settings?tab=notifications">
            Notification preferences
          </Link>
        </header>
      )}
      {error && (
        <p role="alert" className="billing-notice">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="billing-notice">
          {notice}
        </p>
      )}
      {!user && !error && <p role="status">Loading your account…</p>}
      {user && user.role !== "AGENCY_ADMIN" && (
        <section className="billing-card">
          <h2>Your agency subscription needs attention</h2>
          <p>
            Contact your agency owner to authorize or renew the subscription.
            Your account and agency data are retained.
          </p>
          <Link href="/profile">Manage your profile</Link>{" "}
          <Link href="/settings?tab=notifications">
            Notification preferences
          </Link>
        </section>
      )}
      {summary && (
        <>
          {!summary.configured && (
            <p className="billing-notice">
              Subscription checkout is not configured yet. Please contact
              support. Your account is saved.
            </p>
          )}
          {access === "GRACE" && (
            <p className="billing-notice">
              Your renewal needs attention. Resolve payment before{" "}
              {dateLabel(summary.subscription.graceEndsAt)} to keep working.
            </p>
          )}
          {access === "RESTRICTED" && (
            <p className="billing-notice">
              Your subscription access has ended. Authorize a subscription below
              to continue working.
            </p>
          )}
          <section className="billing-card">
            <h2>{summary.subscription.planName}</h2>
            <dl className="billing-details">
              <div>
                <dt>Workspace access</dt>
                <dd>{access?.replaceAll("_", " ")}</dd>
              </div>
              <div>
                <dt>Agreed price</dt>
                <dd>
                  {money(Number(summary.subscription.price) * 100)} /{" "}
                  {summary.subscription.billingInterval === "yearly"
                    ? "year"
                    : "month"}
                </dd>
              </div>
              <div>
                <dt>
                  {summary.subscription.cancelAt
                    ? "Access ends"
                    : access === "TRIAL"
                      ? "Trial ends / first charge"
                      : "Paid through"}
                </dt>
                <dd>
                  {dateLabel(
                    summary.subscription.cancelAt ??
                      (access === "TRIAL"
                        ? summary.subscription.trialEndsAt
                        : summary.subscription.periodEndsAt),
                  )}
                </dd>
              </div>
            </dl>
            {summary.subscription.billingProvider === "LEGACY" && (
              <p>
                Your existing subscription remains available. Enrolling in
                Razorpay starts paid billing without another trial.
              </p>
            )}
            {summary.subscription.cancelAt && (
              <p className="billing-notice">
                Automatic renewal is off. Access remains available until the
                date above.
              </p>
            )}
            {summary.pending?.authorizedAt && (
              <p className="billing-notice">
                {summary.pending.purpose === "CHANGE"
                  ? "Scheduled"
                  : "Awaiting payment confirmation"}
                : {summary.pending.price.plan.name},{" "}
                {money(summary.pending.price.amountPaise)}{" "}
                {summary.pending.price.interval}, starting{" "}
                {dateLabel(summary.pending.startAt)}.{" "}
                {summary.pending.purpose === "CHANGE"
                  ? "The previous renewal is being replaced."
                  : "Workspace access will update after confirmed payment."}
              </p>
            )}
            <div className="billing-actions">
              <button
                disabled={busy || !summary.configured}
                className="billing-secondary"
                onClick={() => void refresh()}
              >
                Refresh payment status
              </button>
              {summary.current && !summary.subscription.cancelAt && (
                <button
                  disabled={busy}
                  className="billing-secondary"
                  onClick={() => void cancel(false)}
                >
                  Cancel automatic renewal
                </button>
              )}
              {summary.pending && (
                <button
                  disabled={busy}
                  className="billing-secondary"
                  onClick={() => void cancel(true)}
                >
                  Cancel pending checkout / change
                </button>
              )}
              {allowed && (
                <Link
                  className="billing-primary"
                  href={
                    user?.onboardingCompleted
                      ? "/dashboard/home"
                      : "/onboaridng/"
                  }
                >
                  Continue to{" "}
                  {user?.onboardingCompleted ? "workspace" : "setup"}
                </Link>
              )}
            </div>
          </section>
          <section className="billing-card">
            <h2>
              {summary.current ? "Choose your next plan" : "Choose your plan"}
            </h2>
            <p>
              {summary.current && allowed
                ? "Changes begin at the next renewal. Your current plan stays available through the current period."
                : "New agencies get one calendar month free after payment authorization. Returning agencies start paid billing."}
            </p>
            <IntervalToggle
              value={interval}
              onChange={(value) => {
                setInterval(value);
                setCheckout(null);
                setAgreed(false);
              }}
            />
            <div className="billing-form">
              <label>
                Plan
                <select
                  value={planSlug}
                  disabled={busy}
                  onChange={(event) => {
                    setPlanSlug(event.target.value);
                    setCheckout(null);
                    setAgreed(false);
                  }}
                >
                  <option value="" disabled>
                    Select a plan
                  </option>
                  {!catalog?.plans.some((plan) => plan.slug === planSlug) && (
                    <option value={planSlug}>
                      Selected plan is not available yet
                    </option>
                  )}
                  {catalog?.plans.map((plan) => (
                    <option key={plan.id} value={plan.slug}>
                      {plan.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p>
              {selectedPrice
                ? `${money(selectedPrice.amountPaise)} ${interval === "yearly" ? "per year, billed annually" : "per month"}. Prices include the full amount charged.`
                : "This billing option is not available yet."}
            </p>
            {!checkout ? (
              <button
                className="billing-primary"
                disabled={
                  busy ||
                  !summary.configured ||
                  !selectedPrice ||
                  Boolean(summary.pending?.authorizedAt)
                }
                onClick={() => void prepare()}
              >
                {busy ? "Preparing…" : "Review subscription"}
              </button>
            ) : (
              <div className="billing-notice">
                <h3>Review and authorize</h3>
                <p>
                  {checkout.planName}:{" "}
                  <strong>
                    {money(checkout.amountPaise)} /{" "}
                    {checkout.interval === "yearly" ? "year" : "month"}
                  </strong>
                  .
                </p>
                <p>
                  {checkout.trialEndsAt
                    ? `Your free month ends ${dateLabel(checkout.trialEndsAt)}. The first subscription charge is on that date.`
                    : `Billing starts ${dateLabel(checkout.startAt)}.`}{" "}
                  Automatic renewal continues until you cancel.
                </p>
                <p>
                  Razorpay may require an authorization transaction to set up
                  your payment method. You can cancel renewal any time from this
                  page.
                </p>
                {checkout.keyId.startsWith("rzp_test_") && (
                  <p className="billing-mini">
                    Razorpay test mode — no real subscription charges.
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
                    I agree to {money(checkout.amountPaise)}{" "}
                    {checkout.interval === "yearly" ? "per year" : "per month"}
                    {checkout.trialEndsAt
                      ? ` after my free month ends on ${dateLabel(checkout.trialEndsAt)}`
                      : ` starting ${dateLabel(checkout.startAt)}`}
                    . Automatic renewal continues until I cancel. I can cancel
                    anytime and keep access through my trial or paid-through
                    date.
                  </span>
                </label>
                <button
                  className="billing-primary"
                  disabled={busy || !agreed}
                  onClick={() => void authorize()}
                >
                  {busy
                    ? "Confirming…"
                    : checkout.trialEndsAt
                      ? "Authorize & start free month"
                      : "Authorize subscription"}
                </button>
              </div>
            )}
          </section>
          <section className="billing-card">
            <h2>Invoices</h2>
            {!summary.invoices.length && (
              <p>
                No invoices yet. Mandate authorization is separate from your
                subscription payments.
              </p>
            )}
            {summary.invoices.map((invoice) => (
              <div className="billing-invoice" key={invoice.id}>
                <div>
                  <strong>{invoice.number}</strong>
                  <p className="billing-mini">
                    {invoice.description} · {dateLabel(invoice.paidAt)}
                  </p>
                </div>
                <div>
                  <strong>{money(Number(invoice.amount) * 100)}</strong>
                  <br />
                  <span>{invoice.status}</span>
                </div>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
