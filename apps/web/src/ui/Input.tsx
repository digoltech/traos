"use client";

import { cn } from "../lib/utils";
import { useId, type InputHTMLAttributes } from "react";
import { useTranslations } from "../i18n/LocaleProvider";
import { RequiredMark } from "./RequiredMark";
import { PasswordControl } from "./PasswordControl";

export function Input({
  label,
  id,
  containerClassName,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  containerClassName?: string;
  error?: string;
}) {
  const t = useTranslations();
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const inputProps = {
    ...props,
    id: fieldId,
    "aria-invalid": error ? true : props["aria-invalid"],
    "aria-describedby":
      [props["aria-describedby"], error ? `${fieldId}-error` : undefined]
        .filter(Boolean)
        .join(" ") || undefined,
    placeholder: props.placeholder ? t(props.placeholder) : undefined,
    "aria-label": props["aria-label"] ? t(props["aria-label"]) : undefined,
  };
  const caption = (
    <span>
      {t(label)}
      <RequiredMark required={props.required} />
    </span>
  );
  if (props.type === "password") {
    return (
      <div className={cn("field-label password-field", containerClassName)}>
        <label htmlFor={fieldId}>{caption}</label>
        <PasswordControl {...inputProps} />
        {error && (
          <span className="form-field-error" id={`${fieldId}-error`}>
            {t(error)}
          </span>
        )}
      </div>
    );
  }
  return (
    <label className={cn("field-label", containerClassName)} htmlFor={fieldId}>
      {caption}
      <input {...inputProps} />
      {error && (
        <span className="form-field-error" id={`${fieldId}-error`}>
          {t(error)}
        </span>
      )}
    </label>
  );
}
