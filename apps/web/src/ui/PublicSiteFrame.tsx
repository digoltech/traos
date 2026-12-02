"use client";

import { type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { BranchCTA } from "./BranchCTA";
import { Reveals } from "../features/marketing/Reveals";
import { TourLandingFrame } from "../features/marketing/TourLandingFrame";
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
  const isLanding = pathname === "/";
  const isPublic = isLanding || publicRoots.includes(pathname.split("/")[1]);
  if (!isPublic) return children;
  if (isLanding) return <TourLandingFrame>{children}</TourLandingFrame>;
  return (
    <div
      className={`ops-home public-site-shell${isLanding ? " is-landing" : ""}`}
      lang={isLanding ? "en" : undefined}
    >
      <Reveals />
      <a className="ops-skip" href="#public-main">
        Skip to content
      </a>
      <SiteHeader pathname={pathname} />
      <div id="public-main" tabIndex={-1}>
        {children}
      </div>
      <BranchCTA />
      <div className="public-footer-band">
        <SiteFooter />
      </div>
    </div>
  );
}
