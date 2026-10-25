"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import { useTranslations } from "../i18n/LocaleProvider";
import "../styles/multi-step.css";

export function FormError({
  message,
  children,
  title = "Please check your details",
  focusOnError = true,
}: {
  message?: string;
  children?: ReactNode;
  title?: string;
  focusOnError?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const t = useTranslations();
  useEffect(() => {
    if (!message || !focusOnError) return;
    ref.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "nearest",
    });
    ref.current?.focus({ preventScroll: true });
  }, [message, focusOnError]);
  if (!message) return null;
  return (
    <div ref={ref} className="form-error-summary" role="alert" tabIndex={-1}>
      <AlertCircle size={21} aria-hidden="true" />
      <div>
        <strong>{t(title)}</strong>
        <p>{t(message)}</p>
        {children}
      </div>
    </div>
  );
}
