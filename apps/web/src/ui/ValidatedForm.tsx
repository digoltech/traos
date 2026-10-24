"use client";

import type { ComponentProps, SubmitEvent } from "react";
import { textFieldError } from "../lib/form-validation";
import { useTranslations } from "../i18n/LocaleProvider";

export function ValidatedForm({
  onSubmit,
  onInputCapture,
  onBlurCapture,
  ...props
}: ComponentProps<"form">) {
  const t = useTranslations();
  function validate(target: EventTarget | null) {
    if (
      !(
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) ||
      target.disabled ||
      ("readOnly" in target && target.readOnly)
    )
      return;
    if (
      target instanceof HTMLInputElement &&
      !["text", "search", "email", "url", "tel", "password"].includes(
        target.type,
      )
    )
      return;
    target.setCustomValidity(
      t(
        textFieldError({
          value: target.value,
          type: target.classList.contains("password-control-input")
            ? "password"
            : target.type,
          required: target.required,
          minLength: "minLength" in target ? target.minLength : 0,
        }),
      ),
    );
  }
  function submit(event: SubmitEvent<HTMLFormElement>) {
    for (const control of event.currentTarget.elements) validate(control);
    if (!event.currentTarget.reportValidity()) {
      event.preventDefault();
      return;
    }
    onSubmit?.(event);
  }
  return (
    <form
      {...props}
      onSubmit={submit}
      onInputCapture={(event) => {
        validate(event.target);
        onInputCapture?.(event);
      }}
      onBlurCapture={(event) => {
        validate(event.target);
        onBlurCapture?.(event);
      }}
    />
  );
}
