"use client";

import { useId } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "../i18n/LocaleProvider";
import "../styles/multi-step.css";

export type FormStep = string | { title: string; description?: string };

export function StepProgress({
  steps,
  current,
  label = "Form progress",
  onStepChange,
  busy = false,
  complete = false,
  compact = false,
}: {
  steps: readonly FormStep[];
  current: number;
  label?: string;
  onStepChange?: (step: number) => void;
  busy?: boolean;
  complete?: boolean;
  compact?: boolean;
}) {
  const t = useTranslations();
  const id = useId();
  const index = Math.max(0, Math.min(current, steps.length - 1));
  const active = steps[index];
  const title = typeof active === "string" ? active : active.title;
  return (
    <nav
      className={`form-progress${compact ? " form-progress-compact" : ""}`}
      aria-label={t(label)}
    >
      <div
        className="form-progress-summary"
        aria-live="polite"
        aria-atomic="true"
      >
        <span>
          {complete
            ? t("Complete")
            : `${t("Step")} ${index + 1} ${t("of")} ${steps.length}`}
        </span>
        <strong>{t(title)}</strong>
      </div>
      <div
        className="form-progress-track"
        role="progressbar"
        aria-label={t(label)}
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={complete ? steps.length : index}
        aria-valuetext={
          complete ? t("Complete") : `${t("Step")} ${index + 1}: ${t(title)}`
        }
      >
        <span
          style={{ width: `${(complete ? 1 : index / steps.length) * 100}%` }}
        />
      </div>
      <ol
        style={{
          gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))`,
        }}
      >
        {steps.map((item, step) => {
          const name = typeof item === "string" ? item : item.title;
          const description =
            typeof item === "string" ? undefined : item.description;
          const done = complete || step < index;
          const content = (
            <>
              <span className="form-progress-number" aria-hidden="true">
                {done ? <Check size={16} /> : step + 1}
              </span>
              <span className="form-progress-copy">
                <strong id={`${id}-${step}`}>{t(name)}</strong>
                {description && <small>{t(description)}</small>}
                <span className="sr-only">
                  {done
                    ? t("Complete")
                    : step === index
                      ? t("Current step")
                      : t("Not started")}
                </span>
              </span>
            </>
          );
          return (
            <li
              key={name}
              className={
                done ? "is-complete" : step === index ? "is-current" : ""
              }
              aria-current={!complete && step === index ? "step" : undefined}
            >
              {onStepChange ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onStepChange(step)}
                  aria-labelledby={`${id}-${step}`}
                >
                  {content}
                </button>
              ) : (
                <div className="form-progress-item">{content}</div>
              )}
            </li>
          );
        })}
      </ol>
      {onStepChange && (
        <label className="form-progress-mobile-select">
          <span className="sr-only">{t(label)}</span>
          <select
            value={index}
            disabled={busy}
            onChange={(event) => onStepChange(Number(event.target.value))}
          >
            {steps.map((item, step) => (
              <option key={step} value={step}>
                {step + 1}. {t(typeof item === "string" ? item : item.title)}
              </option>
            ))}
          </select>
        </label>
      )}
    </nav>
  );
}
