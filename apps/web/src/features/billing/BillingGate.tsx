"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, Clock3, X } from "lucide-react";
import { useAuth } from "../auth/components/AuthProvider";
import { BillingSetup } from "./BillingSetup";
import {
  BILLING_ACTIVITY_EVENT,
  isBillingRecoveryPage,
  previewDaysLeft,
} from "./preview-policy";
import "../../styles/billing-setup.css";

export function BillingGate({ children }: { children: ReactNode }) {
  const { user, refreshUser } = useAuth();
  const pathname = usePathname();
  const [now, setNow] = useState(() => Date.now());
  const [readyRoute, setReadyRoute] = useState<string | null>(null);
  const [dismissedRoute, setDismissedRoute] = useState<string | null>(null);
  const modal = useRef<HTMLDivElement>(null);
  const previewEndsAt = user?.billingPreviewEndsAt;
  const daysLeft = previewDaysLeft(previewEndsAt, now);
  const canDismiss = user?.billingAccess === "PREVIEW" && daysLeft > 0;
  const needsSubscription =
    user?.role !== "SUPER_ADMIN" &&
    ["PREVIEW", "SETUP_REQUIRED", "RESTRICTED"].includes(
      user?.billingAccess ?? "",
    );
  const eligible =
    needsSubscription &&
    user?.onboardingCompleted === true &&
    user?.emailVerified === true &&
    !isBillingRecoveryPage(pathname);
  const routeKey = `${user?.agencyId ?? user?.id}:${pathname}`;
  const open =
    eligible &&
    (!canDismiss || (readyRoute === routeKey && dismissedRoute !== routeKey));

  useEffect(() => {
    if (!eligible || !canDismiss) return;
    const timer = window.setTimeout(() => {
      setReadyRoute(routeKey);
      setDismissedRoute(null);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [eligible, canDismiss, routeKey]);

  useEffect(() => {
    if (user?.billingAccess !== "PREVIEW" || !previewEndsAt) return;
    const remaining = Date.parse(previewEndsAt) - Date.now();
    // The API enforces the deadline on every request; also lock an open tab.
    const expire = window.setTimeout(
      () => {
        setNow(Date.now());
        void refreshUser().catch(() => undefined);
      },
      Math.max(0, remaining) + 50,
    );
    const clock = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      window.clearTimeout(expire);
      window.clearInterval(clock);
    };
  }, [user?.billingAccess, previewEndsAt, refreshUser]);

  useEffect(() => {
    if (!eligible || !canDismiss) return;
    const remind = () => {
      setDismissedRoute(null);
      setReadyRoute(routeKey);
    };
    window.addEventListener(BILLING_ACTIVITY_EVENT, remind);
    return () => window.removeEventListener(BILLING_ACTIVITY_EVENT, remind);
  }, [eligible, canDismiss, routeKey]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    modal.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected)
        previousFocus.focus();
    };
  }, [open]);

  function dismiss() {
    if (canDismiss) setDismissedRoute(routeKey);
  }

  return (
    <>
      <div inert={open}>{children}</div>
      {eligible && canDismiss && !open && (
        <div className="billing-preview-reminder" role="status">
          <span className="billing-preview-reminder-icon">
            <Clock3 size={19} aria-hidden="true" />
          </span>
          <span>
            <strong>
              {daysLeft} {daysLeft === 1 ? "day" : "days"} of free access left
            </strong>
            <small>
              Make yourself at home. Choose a plan when you’re ready.
            </small>
          </span>
          <button
            type="button"
            onClick={() => {
              setDismissedRoute(null);
              setReadyRoute(routeKey);
            }}
          >
            View plans <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      {open && (
        <div
          className="billing-setup-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) dismiss();
          }}
        >
          <div
            ref={modal}
            className="billing-setup-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="billing-setup-title"
            aria-describedby="billing-setup-description"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                dismiss();
              }
              if (event.key !== "Tab") return;
              const targets = Array.from(
                event.currentTarget.querySelectorAll<HTMLElement>(
                  'a[href], button:not(:disabled), input:not(:disabled), [tabindex="0"]',
                ),
              ).filter(
                (element) =>
                  element.getClientRects().length > 0 &&
                  !element.closest("fieldset:disabled"),
              );
              const first = targets[0];
              const last = targets.at(-1);
              if (!first) {
                event.preventDefault();
                return;
              }
              if (
                event.shiftKey &&
                (document.activeElement === first ||
                  document.activeElement === modal.current)
              ) {
                event.preventDefault();
                last?.focus();
              } else if (
                !event.shiftKey &&
                (document.activeElement === last ||
                  document.activeElement === modal.current)
              ) {
                event.preventDefault();
                first.focus();
              }
            }}
          >
            {canDismiss && (
              <button
                type="button"
                className="billing-setup-close"
                aria-label="Close subscription setup and explore dashboard"
                onClick={dismiss}
              >
                <X size={20} aria-hidden="true" />
              </button>
            )}
            <BillingSetup
              previewEndsAt={previewEndsAt}
              daysLeft={canDismiss ? daysLeft : 0}
              onExplore={canDismiss ? dismiss : undefined}
            />
          </div>
        </div>
      )}
    </>
  );
}
