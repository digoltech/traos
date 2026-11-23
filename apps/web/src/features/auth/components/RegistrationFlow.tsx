"use client";

import { useEffect, useRef, useState } from "react";
import { X, ShieldCheck } from "lucide-react";
import { getCatalog, type Catalog, type Interval } from "../../billing/api";
import { IntervalToggle } from "../../billing/Pricing";
import { PlanCards } from "../../billing/PlanCards";
import { RegisterForm } from "./RegisterForm";
import { StepProgress } from "../../../ui/StepProgress";
import { Button } from "../../../ui/Button";

export function RegistrationFlow({
  planSlug,
  interval = "monthly",
}: {
  planSlug?: string;
  interval?: Interval;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [selection, setSelection] = useState({
    planSlug: planSlug ?? "",
    interval,
  });
  const [pickingInterval, setPickingInterval] = useState<Interval>(interval);
  const [choosing, setChoosing] = useState(!planSlug);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    getCatalog()
      .then((value) => {
        if (!active) return;
        setCatalog(value);
        setError("");
        if (
          !value.configured ||
          !value.plans.some(
            (plan) =>
              plan.slug === planSlug &&
              plan.prices.some((price) => price.interval === interval),
          )
        )
          setChoosing(true);
      })
      .catch(() => {
        if (active) setError("We couldn’t load the plans. Please try again.");
      });
    return () => {
      active = false;
    };
  }, [planSlug, interval, retry]);
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (choosing && !node.open) node.showModal();
    if (!choosing && node.open) node.close();
    const overflow = document.body.style.overflow;
    if (choosing) document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [choosing]);
  const valid =
    catalog?.configured &&
    catalog.plans.some(
      (plan) =>
        plan.slug === selection.planSlug &&
        plan.prices.some((price) => price.interval === selection.interval),
    );
  function choose(slug: string) {
    setSelection({ planSlug: slug, interval: pickingInterval });
    setChoosing(false);
    window.history.replaceState(
      null,
      "",
      `/auth/register?plan=${encodeURIComponent(slug)}&interval=${pickingInterval}`,
    );
  }
  const loadError = (
    <div role="alert" className="auth-plan-status">
      <p>{error}</p>
      <Button
        variant="secondary"
        onClick={() => setRetry((value) => value + 1)}
      >
        Try again
      </Button>
    </div>
  );
  return (
    <>
      {!choosing && (
        <StepProgress
          compact
          steps={["Choose plan", "Create account", "Confirm email"]}
          current={choosing || !valid ? 0 : 1}
          label="Account setup steps"
        />
      )}
      {catalog && valid ? (
        <RegisterForm
          catalog={catalog}
          planSlug={selection.planSlug}
          interval={selection.interval}
          onChangePlan={() => {
            setPickingInterval(selection.interval);
            setChoosing(true);
          }}
        />
      ) : (
        <div className="login-card auth-plan-status">
          {error ? (
            loadError
          ) : (
            <>
              <ShieldCheck size={24} aria-hidden="true" />
              <h3>Your first month is on us.</h3>
              <p>
                Choose a plan here, then create your account. You’ll review
                payment authorization after business setup.
              </p>
              <Button
                onClick={() => setChoosing(true)}
                disabled={catalog?.configured === false}
              >
                Choose your plan
              </Button>
            </>
          )}
        </div>
      )}
      <dialog
        ref={dialog}
        className="plan-dialog plan-picker"
        aria-labelledby="plan-dialog-title"
        onCancel={() => setChoosing(false)}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < bounds.left ||
            event.clientX > bounds.right ||
            event.clientY < bounds.top ||
            event.clientY > bounds.bottom
          )
            setChoosing(false);
        }}
      >
        <div className="plan-dialog-heading">
          <div>
            <p className="eyebrow">START WITH ONE MONTH FREE</p>
            <h2 id="plan-dialog-title">A plan for your next chapter.</h2>
            <p>
              1 month free. Cancel anytime. Choose how you’d like to run your
              operation.
            </p>
          </div>
          <button
            className="plan-dialog-close"
            type="button"
            aria-label="Close plan selection"
            onClick={() => setChoosing(false)}
          >
            <X size={20} />
          </button>
        </div>
        <StepProgress
          compact
          steps={["Choose plan", "Create account", "Confirm email"]}
          current={0}
          label="Account setup steps"
        />
        {error ? (
          loadError
        ) : !catalog ? (
          <p role="status">Loading available plans…</p>
        ) : (
          <>
            <IntervalToggle
              value={pickingInterval}
              onChange={setPickingInterval}
            />
            <PlanCards
              catalog={catalog}
              interval={pickingInterval}
              onSelect={choose}
            />
          </>
        )}
      </dialog>
    </>
  );
}
