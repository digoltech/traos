"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, Clock3, X } from "lucide-react";
import { useAuth } from "../auth/components/AuthProvider";
import { BillingSetup } from "./BillingSetup";
import {
  consumeBillingLogin,
  readBillingLogin,
  startBillingReminder,
  isBillingRecoveryPage,
  previewDaysLeft,
} from "./preview-policy";
import "../../styles/billing-setup.css";

export function BillingGate({ children }: { children: ReactNode }) {
  const { user, refreshUser } = useAuth();
  const userId = user?.id;
  const pathname = usePathname();
  const [now, setNow] = useState(() => Date.now());
  const [showModal, setShowModal] = useState(false);
  const [reminderUntil, setReminderUntil] = useState(0);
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
  const open = eligible && showModal;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!eligible || !userId) {
        setShowModal(false);
        return;
      }
      setShowModal(consumeBillingLogin(userId));
      setReminderUntil(readBillingLogin(userId)?.reminderUntil ?? 0);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [eligible, userId, pathname]);

  useEffect(() => {
    if (!reminderUntil) return;
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      Math.max(0, reminderUntil - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [reminderUntil]);

  useEffect(() => {
    if (user?.billingAccess !== "PREVIEW" || !previewEndsAt) return;
    const deadline = Date.parse(previewEndsAt);
    if (!Number.isFinite(deadline)) return;
    // The API enforces the deadline on every request; also lock an open tab.
    let expire: number;
    const scheduleExpiry = () => {
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        setNow(Date.now());
        void refreshUser().catch(() => undefined);
      } else {
        expire = window.setTimeout(
          scheduleExpiry,
          Math.min(2_147_483_647, remaining + 50),
        );
      }
    };
    scheduleExpiry();
    const clock = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      window.clearTimeout(expire);
      window.clearInterval(clock);
    };
  }, [user?.billingAccess, previewEndsAt, refreshUser]);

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
    setShowModal(false);
    if (user && canDismiss) {
      setNow(Date.now());
      setReminderUntil(startBillingReminder(user.id));
    }
  }

  return (
    <>
      <div inert={open}>{children}</div>
      {eligible && canDismiss && !open && reminderUntil > now && (
        <div className="billing-preview-reminder" role="status">
          <span className="billing-preview-reminder-icon">
            <Clock3 size={19} aria-hidden="true" />
          </span>
          <span>
            <strong>
              {daysLeft >= 28
                ? "1 month"
                : `${daysLeft} ${daysLeft === 1 ? "day" : "days"}`}{" "}
              of free trial left
            </strong>
            <small>
              Make yourself at home. Choose a plan when you’re ready.
            </small>
          </span>
          <button
            type="button"
            onClick={() => {
              setShowModal(true);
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
            <button
              type="button"
              className="billing-setup-close"
              aria-label="Close subscription setup and explore dashboard"
              onClick={dismiss}
            >
              <X size={20} aria-hidden="true" />
            </button>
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
