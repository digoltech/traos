"use client";

import { useEffect } from "react";

export function AppearanceSettings() {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const preference = (key: string, fallback: string) => {
      try {
        return localStorage.getItem(`digol-${key}`) ?? fallback;
      } catch {
        return fallback;
      }
    };
    const apply = () => {
      const theme = preference("theme", "system");
      document.documentElement.dataset.theme =
        theme === "system" ? (media.matches ? "dark" : "light") : theme;
      document.documentElement.dataset.density = preference(
        "density",
        "comfortable",
      );
      document.documentElement.dataset.motion = preference(
        "motion",
        "standard",
      );
      document.documentElement.dataset.focus = preference("focus", "standard");
      document.documentElement.dataset.fontSize = preference(
        "font-size",
        "standard",
      );
      document.documentElement.dataset.contrast = preference(
        "contrast",
        "standard",
      );
    };
    apply();
    media.addEventListener("change", apply);
    window.addEventListener("storage", apply);
    window.addEventListener("digol-appearance", apply);
    return () => {
      media.removeEventListener("change", apply);
      window.removeEventListener("storage", apply);
      window.removeEventListener("digol-appearance", apply);
    };
  }, []);
  return null;
}
