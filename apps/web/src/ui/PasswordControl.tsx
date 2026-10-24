"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "../i18n/LocaleProvider";
import { cn } from "../lib/utils";

export function PasswordControl({
  className,
  disabled,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const t = useTranslations();
  const [visible, setVisible] = useState(false);
  return (
    <div className="password-control">
      <input
        {...props}
        disabled={disabled}
        className={cn("password-control-input", className)}
        type={visible ? "text" : "password"}
      />
      <button
        type="button"
        className="password-control-toggle"
        disabled={disabled}
        onClick={() => setVisible((value) => !value)}
        aria-label={t(visible ? "Hide password" : "Show password")}
        aria-pressed={visible}
        aria-controls={props.id}
      >
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
}
