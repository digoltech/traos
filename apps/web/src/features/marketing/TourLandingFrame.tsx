"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUp, Menu, X } from "lucide-react";
import { Brand } from "../../ui/Brand";
import { trackLaunchEvent } from "../../lib/launch-analytics";
import "../../styles/tour-landing.css";

const navigation = [
  ["How it works", "/#how-it-works"],
  ["Features", "/#features"],
  ["Pricing", "/pricing"],
  ["FAQs", "/#home-faq"],
];

export function TourLandingFrame({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [showMobileTrial, setShowMobileTrial] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const nav = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false;
    let generation = 0;
    let cleanup: (() => void) | undefined;
    const update = () => {
      const currentGeneration = ++generation;
      cleanup?.();
      cleanup = undefined;
      if (preference.matches) return;
      // Keep Framer Motion out of the initial page bundle and other public routes.
      void import("./tour-landing-motion")
        .then(({ animateTourLanding }) => {
          if (
            disposed ||
            preference.matches ||
            generation !== currentGeneration
          )
            return;
          cleanup = animateTourLanding(element);
        })
        .catch(() => {
          /* Static server-rendered content remains fully usable. */
        });
    };
    update();
    preference.addEventListener("change", update);
    return () => {
      disposed = true;
      preference.removeEventListener("change", update);
      cleanup?.();
    };
  }, []);

  useEffect(() => {
    const element = frame.current;
    const trackTrial = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>(
        "a[data-trial-location]",
      );
      if (link)
        trackLaunchEvent("Trial CTA Clicked", {
          location: link.dataset.trialLocation ?? "unknown",
        });
    };
    element?.addEventListener("click", trackTrial);
    return () => element?.removeEventListener("click", trackTrial);
  }, []);

  useEffect(() => {
    const intro = document.getElementById("trial-intro");
    if (!intro) return;
    const observer = new IntersectionObserver(
      ([entry]) =>
        setShowMobileTrial(
          !entry.isIntersecting && entry.boundingClientRect.bottom < 0,
        ),
      { threshold: 0 },
    );
    observer.observe(intro);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    nav.current?.querySelector<HTMLAnchorElement>("a")?.focus();
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [menuOpen]);

  return (
    <div className="tl-site" lang="en" ref={frame}>
      <a className="tl-skip" href="#public-main">
        Skip to content
      </a>
      <header className="tl-header">
        <div className="tl-container tl-header-inner">
          <Brand className="tl-brand" />
          <nav
            id="tl-navigation"
            ref={nav}
            className="tl-nav"
            aria-label="Main navigation"
            data-open={menuOpen}
          >
            {navigation.map(([label, href]) => (
              <Link href={href} key={label} onClick={() => setMenuOpen(false)}>
                {label}
              </Link>
            ))}
            <Link
              href="/auth/login"
              className="tl-mobile-login"
              onClick={() => setMenuOpen(false)}
            >
              Log in
            </Link>
          </nav>
          <div className="tl-header-actions">
            <Link href="/auth/login" className="tl-login">
              Log in
            </Link>
            <Link
              href="/auth/register"
              className="tl-button tl-header-trial"
              data-trial-location="header"
            >
              Start free trial <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <button
              ref={menuButton}
              type="button"
              className="tl-menu"
              aria-expanded={menuOpen}
              aria-controls="tl-navigation"
              aria-label={menuOpen ? "Close navigation" : "Open navigation"}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </header>
      {children}
      <footer className="tl-footer">
        <div className="tl-container">
          <div className="tl-footer-grid">
            <div className="tl-footer-brand">
              <Brand />
              <p>
                Traos by DigolTech helps tour operators and travel agencies
                manage packages, bookings, travellers and daily operations.
              </p>
            </div>
            <nav aria-label="Product">
              <h2>Product</h2>
              <Link href="/features">All features</Link>
              <Link href="/features/tour-booking-software">Tour booking</Link>
              <Link href="/features/travel-finance-software">
                Collections & finance
              </Link>
              <Link href="/pricing">Pricing</Link>
            </nav>
            <nav aria-label="Resources">
              <h2>Resources</h2>
              <Link href="/#how-it-works">How it works</Link>
              <Link href="/guides">Guides</Link>
              <Link href="/faq">FAQs</Link>
              <Link href="/contact">Contact</Link>
            </nav>
            <nav aria-label="Account">
              <h2>Your workspace</h2>
              <Link href="/auth/register" data-trial-location="footer">
                Start free trial <ArrowRight size={13} aria-hidden="true" />
              </Link>
              <Link href="/auth/login">Log in</Link>
              <a href="https://digoltech.com" target="_blank" rel="noreferrer">
                About DigolTech
              </a>
            </nav>
          </div>
          <div className="tl-footer-bottom">
            <span>© {new Date().getFullYear()} Traos by DigolTech</span>
            <nav aria-label="Legal information">
              <Link href="/privacy-policy">Privacy policy</Link>
              <Link href="/terms-and-conditions">Terms & conditions</Link>
            </nav>
            <a href="#public-main">
              Back to top <ArrowUp size={13} aria-hidden="true" />
            </a>
          </div>
        </div>
      </footer>
      <div
        className="tl-mobile-trial"
        data-visible={showMobileTrial && !menuOpen}
        inert={!showMobileTrial || menuOpen}
      >
        <span>
          One month free<small>No card required</small>
        </span>
        <Link
          href="/auth/register"
          className="tl-button"
          data-trial-location="mobile-sticky"
        >
          Start free trial <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
