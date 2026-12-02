"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { init, track } from "@plausible-analytics/tracker";

const domain = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN;
let initialized = false;
const publicPage = (path: string) =>
  path === "/" ||
  [
    "/pricing",
    "/contact",
    "/faq",
    "/features",
    "/guides",
    "/auth/register",
  ].some((root) => path === root || path.startsWith(`${root}/`));

export function LaunchAnalytics() {
  const pathname = usePathname();
  useEffect(() => {
    if (!domain || window.location.hostname !== domain) return;
    if (!initialized) {
      init({ domain, autoCapturePageviews: false, logging: false });
      initialized = true;
    }
    if (publicPage(pathname))
      track("pageview", { url: `${window.location.origin}${pathname}` });
  }, [pathname]);
  return null;
}

export function trackLaunchEvent(
  name:
    | "Registration Completed"
    | "Subscription Authorized"
    | "Trial CTA Clicked"
    | "Demo Inquiry Submitted",
  properties?: { location: string },
) {
  if (initialized)
    track(name, {
      url: `${window.location.origin}${window.location.pathname}`,
      ...properties,
    });
}
