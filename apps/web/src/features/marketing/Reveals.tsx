"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { playIntro, playParallax, revealOnScroll } from "./motion";
import "../../styles/public-motion.css";

/**
 * Invisible helper that wires the public-site motion: page intros on load and
 * scroll reveals for sections, cards, text and images.
 */
export function Reveals() {
  const pathname = usePathname();
  useEffect(() => {
    const cleanReveal = revealOnScroll(document.body);
    const cleanIntro = playIntro(
      document.querySelector<HTMLElement>("[data-intro-root]"),
    );
    const cleanParallax = playParallax(document.body);
    return () => {
      cleanReveal();
      cleanIntro();
      cleanParallax();
    };
  }, [pathname]);
  return null;
}
