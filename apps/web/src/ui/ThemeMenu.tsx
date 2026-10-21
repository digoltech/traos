"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTranslations } from "../i18n/LocaleProvider";

type Theme = "light" | "dark" | "system";

function savedTheme(): Theme {
  try {
    const value = localStorage.getItem("digol-theme");
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

function applyTheme(value: Theme) {
  document.documentElement.dataset.theme =
    value === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : value;
}

const choices = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

export function ThemeMenu() {
  const t = useTranslations();
  const [theme, setTheme] = useState<Theme>("system");

  useEffect(() => {
    const sync = () => setTheme(savedTheme());
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("digol-appearance", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("digol-appearance", sync);
    };
  }, []);

  function choose(value: Theme) {
    setTheme(value);
    applyTheme(value);
    try {
      localStorage.setItem("digol-theme", value);
      window.dispatchEvent(new Event("digol-appearance"));
    } catch {
      // Keep the selected theme for this session if storage is unavailable.
    }
  }

  return (
    <div className="profile-dropdown-theme">
      <span className="profile-dropdown-theme-label">{t("Theme")}</span>
      <div
        className="profile-dropdown-theme-options"
        role="group"
        aria-label={t("Theme")}
      >
        {choices.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            aria-pressed={theme === value}
            onClick={() => choose(value)}
          >
            <Icon size={16} aria-hidden="true" />
            <span>{t(label)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
