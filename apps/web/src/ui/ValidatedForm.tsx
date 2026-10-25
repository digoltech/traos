"use client";
import { useId, useState, type ComponentProps, type SubmitEvent } from "react";
import { textFieldError } from "../lib/form-validation";
import { useTranslations } from "../i18n/LocaleProvider";
import { FormError } from "./FormError";

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type Issue = { control: Control; label: string; message: string };
function isControl(target: EventTarget | null): target is Control {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}
export function ValidatedForm({
  onSubmit,
  onInputCapture,
  onBlurCapture,
  children,
  className,
  ...props
}: ComponentProps<"form">) {
  const t = useTranslations();
  const id = useId();
  const [issues, setIssues] = useState<Issue[]>([]);
  function validate(control: Control) {
    if (control.disabled || ("readOnly" in control && control.readOnly))
      return "";
    control.setCustomValidity("");
    if (
      control instanceof HTMLInputElement &&
      ["text", "search", "email", "url", "tel", "password"].includes(
        control.type,
      )
    ) {
      control.setCustomValidity(
        t(
          textFieldError({
            value: control.value,
            type: control.classList.contains("password-control-input")
              ? "password"
              : control.type,
            required: control.required,
            minLength: control.minLength,
          }),
        ),
      );
    }
    if (control.validity.valid) {
      control.removeAttribute("aria-invalid");
      return "";
    }
    const state = control.validity;
    const message = state.customError
      ? control.validationMessage
      : state.valueMissing
        ? "This field is required."
        : state.typeMismatch
          ? `Enter a valid ${control.type === "email" ? "email address" : "value"}.`
          : state.rangeUnderflow
            ? `Enter a value of at least ${control.getAttribute("min")}.`
            : state.rangeOverflow
              ? `Enter a value of no more than ${control.getAttribute("max")}.`
              : state.stepMismatch
                ? "Enter a valid value using the allowed increment."
                : state.patternMismatch
                  ? "Enter a value in the required format."
                  : "Check this field and try again.";
    control.setAttribute("aria-invalid", "true");
    return t(message);
  }
  function refresh(target: EventTarget | null) {
    if (!isControl(target)) return;
    const message = validate(target);
    setIssues((current) =>
      current.flatMap((issue) =>
        issue.control === target
          ? message
            ? [{ ...issue, message }]
            : []
          : [issue],
      ),
    );
  }
  function submit(event: SubmitEvent<HTMLFormElement>) {
    const next: Issue[] = [];
    for (const control of event.currentTarget.elements) {
      if (!isControl(control)) continue;
      const message = validate(control);
      if (!message) continue;
      const labelNode = control.labels?.[0]?.cloneNode(true) as
        HTMLElement | undefined;
      labelNode
        ?.querySelectorAll("input, select, textarea, button, .form-field-error")
        .forEach((child) => child.remove());
      const label =
        labelNode?.textContent?.replace(/\s*\*\s*$/, "").trim() ||
        control.getAttribute("aria-label") ||
        control.name ||
        "Field";
      const group =
        control.closest("[data-form-group]")?.getAttribute("data-form-group") ??
        control.closest("fieldset")?.querySelector("legend")?.textContent;
      next.push({
        control,
        label: group ? `${group}: ${label}` : label,
        message,
      });
    }
    setIssues(next);
    if (next.length) {
      event.preventDefault();
      const form = event.currentTarget;
      requestAnimationFrame(() => {
        const summary = form.querySelector<HTMLElement>(".form-error-summary");
        summary?.focus();
        summary?.scrollIntoView({ block: "nearest" });
      });
      return;
    }
    onSubmit?.(event);
  }
  return (
    <form
      {...props}
      className={["validated-form", className].filter(Boolean).join(" ")}
      noValidate
      onSubmit={submit}
      onInputCapture={(event) => {
        refresh(event.target);
        onInputCapture?.(event);
      }}
      onBlurCapture={(event) => {
        refresh(event.target);
        onBlurCapture?.(event);
      }}
    >
      <FormError
        focusOnError={false}
        message={
          issues.length
            ? "Correct the highlighted fields before continuing."
            : ""
        }
      >
        <ul>
          {issues.map((issue, index) => (
            <li key={`${id}-${index}`}>
              <button
                type="button"
                onClick={() => {
                  issue.control.focus();
                  issue.control.scrollIntoView({ block: "center" });
                }}
              >
                {issue.label}: {issue.message}
              </button>
            </li>
          ))}
        </ul>
      </FormError>
      {children}
    </form>
  );
}
