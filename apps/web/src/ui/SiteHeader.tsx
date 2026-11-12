"use client";

import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { Brand } from "./Brand";
import { LanguageSelector } from "../i18n/LanguageSelector";

export function SiteHeader({ pathname }: { pathname: string }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("");
  const menuButton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  useEffect(() => {
    if (pathname !== "/") return;
    const sections = [
      "why-traos",
      "how-it-works",
      "features",
      "home-pricing",
      "home-faq",
    ];
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const threshold = window.innerHeight * 0.36;
        const current = sections
          .filter((id) => {
            const element = document.getElementById(id);
            return (
              element &&
              element.getBoundingClientRect().top <= threshold &&
              element.getBoundingClientRect().bottom > threshold
            );
          })
          .at(-1);
        setActiveSection(current ?? "");
      });
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    window.addEventListener("hashchange", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("hashchange", update);
    };
  }, [pathname]);

  const current = (route: string, section?: string) =>
    pathname === "/"
      ? activeSection === section
        ? "location"
        : undefined
      : pathname === route ||
          (route === "/features" && pathname.startsWith("/features/"))
        ? "page"
        : undefined;

  return (
    <header className="ops-header site-header">
      <Brand />
      <nav
        ref={menu}
        id="public-navigation"
        aria-label="Main navigation"
        data-open={menuOpen}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("a")) setMenuOpen(false);
        }}
      >
        <Link href="/#features" aria-current={current("/features", "features")}>
          Features
        </Link>
        <Link href="/#how-it-works" aria-current={current("/", "how-it-works")}>
          How it works
        </Link>
        <Link href="/#why-traos" aria-current={current("/", "why-traos")}>
          Why Traos
        </Link>
        <Link href="/faq" aria-current={current("/faq", "home-faq")}>
          FAQs
        </Link>
        <Link
          href="/pricing"
          aria-current={current("/pricing", "home-pricing")}
        >
          Pricing
        </Link>
        <Link href="/contact" aria-current={current("/contact")}>
          Contact
        </Link>
        {pathname !== "/" && (
          <LanguageSelector className="site-header-language site-header-language-mobile" />
        )}
        <Link className="mobile-menu-signin" href="/auth/login">
          Sign in
        </Link>
      </nav>
      <div className="ops-header-actions">
        {pathname !== "/" && (
          <LanguageSelector className="site-header-language site-header-language-desktop" />
        )}
        <Link className="ops-button ops-button-small" href="/auth/login">
          Sign in
        </Link>
        <button
          ref={menuButton}
          className="landing-menu-toggle"
          type="button"
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={menuOpen}
          aria-controls="public-navigation"
          onClick={() => {
            setMenuOpen((open) => !open);
            if (!menuOpen)
              requestAnimationFrame(() =>
                menu.current?.querySelector("a")?.focus(),
              );
          }}
        >
          {menuOpen ? (
            <X size={18} strokeWidth={1.5} />
          ) : (
            <Menu size={18} strokeWidth={1.5} />
          )}
        </button>
      </div>
    </header>
  );
}
