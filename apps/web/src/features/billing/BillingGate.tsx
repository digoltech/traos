"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "../auth/components/AuthProvider";
import { BillingSetup } from "./BillingSetup";
import "../../styles/billing-setup.css";

export function BillingGate({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const restricted = ["SETUP_REQUIRED", "RESTRICTED"].includes(
    user?.billingAccess ?? "",
  );
  const setupPage = pathname === "/dashboard/billing/setup";
  const [ready, setReady] = useState(false);
  const modal = useRef<HTMLDivElement>(null);
  const open = restricted && !setupPage && ready;

  useEffect(() => {
    if (!restricted || setupPage) return;
    const timer = window.setTimeout(() => setReady(true), 3000);
    return () => window.clearTimeout(timer);
  }, [restricted, setupPage]);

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

  return (
    <>
      <div inert={open}>{children}</div>
      {restricted && !setupPage && !open && (
        <div className="billing-setup-reminder" role="status">
          Subscription setup required. Your workspace preview is ready;
          activation opens shortly.
        </div>
      )}
      {open && (
        <div className="billing-setup-backdrop">
          <div
            ref={modal}
            className="billing-setup-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="billing-setup-title"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === "Escape") event.preventDefault();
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
            <BillingSetup />
          </div>
        </div>
      )}
    </>
  );
}
