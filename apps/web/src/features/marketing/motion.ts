"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

let registered = false;

function ensureGsap() {
  if (registered) return;
  gsap.registerPlugin(ScrollTrigger);
  registered = true;
}

export function prefersReducedMotion() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const REVEAL_SELECTOR = "[data-reveal], [data-reveal-item]";

function showAll(scope: ParentNode) {
  gsap.set(scope.querySelectorAll(REVEAL_SELECTOR), {
    clearProps: "all",
    opacity: 1,
    x: 0,
    y: 0,
    scale: 1,
  });
}

/**
 * Scroll-triggered reveals: elements fade and lift into place, groups stagger
 * their children, and everything is skipped when the visitor asked for less
 * motion.
 */
export function revealOnScroll(root?: HTMLElement | null) {
  ensureGsap();
  const scope = root ?? document.body;
  if (!scope) return () => {};
  if (prefersReducedMotion()) {
    showAll(scope);
    return () => {};
  }
  const context = gsap.context(() => {
    gsap.utils
      .toArray<HTMLElement>("[data-reveal-stagger]", scope)
      .forEach((group) => {
        const items = group.querySelectorAll<HTMLElement>("[data-reveal-item]");
        if (!items.length) return;
        gsap.fromTo(
          items,
          { autoAlpha: 0, y: 20 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.62,
            ease: "power3.out",
            stagger: 0.07,
            scrollTrigger: { trigger: group, start: "top 88%", once: true },
          },
        );
      });
    gsap.utils
      .toArray<HTMLElement>("[data-reveal]", scope)
      .forEach((element) => {
        if (element.hasAttribute("data-reveal-stagger")) return;
        gsap.fromTo(
          element,
          { autoAlpha: 0, y: 26 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.75,
            ease: "power3.out",
            scrollTrigger: { trigger: element, start: "top 90%", once: true },
          },
        );
      });
  }, scope);
  // Printing (and "save as PDF") must never produce blank sections.
  const beforePrint = () => showAll(scope);
  window.addEventListener("beforeprint", beforePrint);
  return () => {
    window.removeEventListener("beforeprint", beforePrint);
    context.revert();
  };
}

/**
 * Opening sequence for a page hero: the eyebrow settles, the headline lines
 * slide out from behind their mask, then copy and panels follow.
 */
export function playIntro(root?: HTMLElement | null) {
  ensureGsap();
  if (!root || prefersReducedMotion()) return () => {};
  const context = gsap.context(() => {
    const timeline = gsap.timeline({
      defaults: { ease: "power3.out" },
    });
    const addIntro = (
      selector: string,
      from: gsap.TweenVars,
      to: gsap.TweenVars,
      position?: string,
    ) => {
      const targets = root.querySelectorAll(selector);
      if (targets.length)
        timeline.fromTo(targets, from, to, position);
    };
    addIntro(
      "[data-intro='eyebrow']",
        { autoAlpha: 1, y: 10 },
        { autoAlpha: 1, y: 0, duration: 0.45 },
    );
    addIntro(
      "[data-intro='line'] > span",
        { yPercent: 12 },
        { yPercent: 0, duration: 0.7, stagger: 0.08 },
      "-=0.3",
    );
    addIntro(
      "[data-intro='copy']",
        { autoAlpha: 1, y: 12 },
        { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.07 },
      "-=0.5",
    );
    addIntro(
      "[data-intro='panel']",
        { autoAlpha: 1, y: 16, scale: 0.99 },
        { autoAlpha: 1, y: 0, scale: 1, duration: 0.9 },
      "-=0.55",
    );
  }, root);
  return () => context.revert();
}

/** Soft fade used when product screens swap between workflow tabs. */
export function playSwap(element: HTMLElement | null) {
  ensureGsap();
  if (!element || prefersReducedMotion()) return;
  gsap.fromTo(
    element,
    { autoAlpha: 0, y: 10, scale: 0.995 },
    { autoAlpha: 1, y: 0, scale: 1, duration: 0.5, ease: "power2.out" },
  );
}

/**
 * Depth: elements marked with `data-parallax` drift against the scroll so
 * layered artwork (spreadsheets, panels) feels spatial.
 */
export function playParallax(root?: HTMLElement | null) {
  ensureGsap();
  if (!root || prefersReducedMotion()) return () => {};
  const context = gsap.context(() => {
    gsap.utils
      .toArray<HTMLElement>("[data-parallax]", root)
      .forEach((element) => {
        const distance = Number(element.dataset.parallax ?? "20");
        gsap.to(element, {
          y: distance,
          ease: "none",
          scrollTrigger: {
            trigger: element.closest("section") ?? element,
            start: "top bottom",
            end: "bottom top",
            scrub: 0.6,
          },
        });
      });
  }, root);
  return () => context.revert();
}

/** Counters and small emphasis elements that should tick up once. */
export function playCounters(root?: HTMLElement | null) {
  ensureGsap();
  if (!root || prefersReducedMotion()) return () => {};
  const context = gsap.context(() => {
    gsap.utils.toArray<HTMLElement>("[data-count]", root).forEach((element) => {
      const target = Number(element.dataset.count ?? "0");
      const state = { value: 0 };
      gsap.to(state, {
        value: target,
        duration: 1.1,
        ease: "power2.out",
        scrollTrigger: { trigger: element, start: "top 92%", once: true },
        onUpdate: () => {
          element.textContent = Math.round(state.value).toLocaleString();
        },
      });
    });
  }, root);
  return () => context.revert();
}
