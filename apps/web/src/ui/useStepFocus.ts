"use client";
import { useEffect, useRef } from "react";

export function useStepFocus(step: number) {
  const ref = useRef<HTMLDivElement>(null);
  const previous = useRef(step);
  useEffect(() => {
    if (previous.current === step) return;
    previous.current = step;
    const frame = requestAnimationFrame(() => {
      // Keep focus chosen by an error link or an auto-focused field.
      if (
        document.activeElement?.matches(
          "input, select, textarea, [role=alert], [data-stop-error]",
        )
      )
        return;
      const heading = ref.current?.querySelector<HTMLElement>(
        "[data-step-heading], h2, h3",
      );
      if (!heading) return;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({
        block: "nearest",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [step]);
  return ref;
}
