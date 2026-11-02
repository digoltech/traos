"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import "../../styles/public-motion.css";

/**
 * Invisible helper that wires the public-site motion: page intros on load and
 * scroll reveals for sections, cards, text and images.
 */
export function Reveals() {
  const pathname = usePathname();
  useEffect(() => {
    // The landing page reads as a continuous document, with no hidden sections.
    if (pathname === "/") return;
    let active = true;
    let cleanup = () => {};
    void import("./motion")
      .then(({ playIntro, playParallax, revealOnScroll }) => {
        if (!active) return;
        const cleanReveal = revealOnScroll(document.body);
        const cleanIntro = playIntro(
          document.querySelector<HTMLElement>("[data-intro-root]"),
        );
        const cleanParallax = playParallax(document.body);
        cleanup = () => {
          cleanReveal();
          cleanIntro();
          cleanParallax();
        };
      })
      .catch(() => undefined);
    return () => {
      active = false;
      cleanup();
    };
  }, [pathname]);
  return null;
}
