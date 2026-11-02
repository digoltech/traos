"use client";

import { useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand } from "./Brand";
import { SiteFooter } from "./SiteFooter";
import { BranchCTA } from "./BranchCTA";
import { Reveals } from "../features/marketing/Reveals";
import "../styles/marketing.css";
import "../styles/landing-story.css";
import "../styles/public-experience.css";
import "../styles/landing-polish.css";

const publicRoots = [
  "features",
  "faq",
  "guides",
  "pricing",
  "contact",
  "privacy",
  "privacy-policy",
  "terms-and-conditions",
  "newsletter",
];

export function PublicSiteFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const isLanding = pathname === "/";
  const isPublic = isLanding || publicRoots.includes(pathname.split("/")[1]);
  if (!isPublic) return children;
  return (
    <div
      className={`ops-home public-site-shell${isLanding ? " is-landing" : ""}`}
    >
      <Reveals />
      <a className="ops-skip" href="#public-main">
        Skip to content
      </a>
      <header className="ops-header site-header">
        <Brand />
        <nav
          id="public-navigation"
          aria-label="Main navigation"
          data-open={menuOpen}
          onClick={() => setMenuOpen(false)}
        >
          <Link
            href="/features"
            aria-current={pathname.startsWith("/features") ? "page" : undefined}
          >
            Features
          </Link>
          <Link href="/#how-to-use">How it works</Link>
          <Link href="/#why-traos">Why Traos</Link>
          <Link href="/faq">FAQs</Link>
          <Link
            href="/pricing"
            aria-current={pathname === "/pricing" ? "page" : undefined}
          >
            Pricing
          </Link>
          <Link
            href="/contact"
            aria-current={pathname === "/contact" ? "page" : undefined}
          >
            Contact
          </Link>
        </nav>
        <div className="ops-header-actions">
          <Link className="ops-button ops-button-small" href="/auth/login">
            Sign in
          </Link>
          {isLanding && (
            <button
              className="landing-menu-toggle"
              type="button"
              aria-label={menuOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={menuOpen}
              aria-controls="public-navigation"
              onClick={() => setMenuOpen(!menuOpen)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setMenuOpen(false);
              }}
            >
              {menuOpen ? (
                <X size={18} strokeWidth={1.5} />
              ) : (
                <Menu size={18} strokeWidth={1.5} />
              )}
            </button>
          )}
        </div>
      </header>
      <div id="public-main" tabIndex={-1}>
        {children}
      </div>
      <BranchCTA />
      <SiteFooter />
    </div>
  );
}
