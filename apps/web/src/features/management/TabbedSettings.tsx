"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bell,
  Building2,
  CircleUserRound,
  CreditCard,
  Monitor,
  ShieldCheck,
  Rows3,
  ScanEye,
  Sparkles,
  SunMoon,
  Type,
  Contrast,
} from "lucide-react";
import { useAuth } from "../auth/components/AuthProvider";
import { ProfileWorkspace } from "../auth/components/ProfileWorkspace";
import { AgencySettingsWorkspace } from "./SettingsWorkspace";
import { NotificationsPage } from "./NotificationsPage";
import { LanguageSelector } from "../../i18n/LanguageSelector";
import { useTranslations } from "../../i18n/LocaleProvider";
import { PageHeader } from "../../ui/PageHeader";
import { Card } from "../../ui/Card";
import { SettingsHero } from "../../ui/SettingsHero";
import { SectionHeader } from "../../ui/SectionHeader";

type Tab =
  | "profile"
  | "security"
  | "agency"
  | "ui"
  | "notifications"
  | "billing"
  | "access";

export function SettingsWorkspace({
  initialTab = "profile",
}: {
  initialTab?: Tab;
}) {
  const { user } = useAuth();
  const t = useTranslations();
  const [active, setActive] = useState<Tab>(initialTab);
  const [density, setDensity] = useState("comfortable");
  const [pageSize, setPageSize] = useState("20");
  const [motion, setMotion] = useState("standard");
  const [focus, setFocus] = useState("standard");
  const [theme, setTheme] = useState("system");
  const [fontSize, setFontSize] = useState("standard");
  const [contrast, setContrast] = useState("standard");
  const [notice, setNotice] = useState("");
  const tabsRef = useRef<HTMLDivElement>(null);
  const restricted = ["SETUP_REQUIRED", "RESTRICTED"].includes(
    user?.billingAccess ?? "",
  );
  useEffect(() => {
    try {
      const stored = localStorage.getItem("digol-density");
      const timer = window.setTimeout(() => {
        setDensity(stored === "compact" ? "compact" : "comfortable");
        setPageSize(localStorage.getItem("digol-table-size") ?? "20");
        setMotion(localStorage.getItem("digol-motion") ?? "standard");
        setFocus(localStorage.getItem("digol-focus") ?? "standard");
        setTheme(localStorage.getItem("digol-theme") ?? "system");
        setFontSize(localStorage.getItem("digol-font-size") ?? "standard");
        setContrast(localStorage.getItem("digol-contrast") ?? "standard");
      }, 0);
      return () => window.clearTimeout(timer);
    } catch {
      /* Keep the default display preference. */
    }
  }, []);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme =
        theme === "system" ? (media.matches ? "dark" : "light") : theme;
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);
  useEffect(() => {
    const syncTheme = () => {
      try {
        const value = localStorage.getItem("digol-theme");
        setTheme(value === "light" || value === "dark" ? value : "system");
      } catch {
        /* Keep the current theme if browser storage is unavailable. */
      }
    };
    window.addEventListener("storage", syncTheme);
    window.addEventListener("digol-appearance", syncTheme);
    return () => {
      window.removeEventListener("storage", syncTheme);
      window.removeEventListener("digol-appearance", syncTheme);
    };
  }, []);
  useEffect(() => {
    const current = new URL(window.location.href);
    if (!current.searchParams.has("tab")) {
      current.searchParams.set("tab", initialTab);
      window.history.replaceState(null, "", current.pathname + current.search);
    }
    const onPop = () => {
      const tab = new URLSearchParams(window.location.search).get(
        "tab",
      ) as Tab | null;
      setActive(
        tab &&
          [
            "profile",
            "security",
            "agency",
            "ui",
            "notifications",
            "billing",
            "access",
          ].includes(tab)
          ? tab
          : "profile",
      );
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [initialTab]);
  function selectTab(tab: Tab) {
    setActive(tab);
    const next = new URL(window.location.href);
    next.searchParams.set("tab", tab);
    window.history.pushState(null, "", next.pathname + next.search);
  }
  function applyPreference(key: string, value: string) {
    if (key === "density") {
      setDensity(value);
      document.documentElement.dataset.density = value;
    }
    if (key === "table-size") {
      setPageSize(value);
      window.dispatchEvent(
        new CustomEvent("digol-table-size", { detail: Number(value) }),
      );
    }
    if (key === "motion") {
      setMotion(value);
      document.documentElement.dataset.motion = value;
    }
    if (key === "focus") {
      setFocus(value);
      document.documentElement.dataset.focus = value;
    }
    if (key === "theme") setTheme(value);
    if (key === "font-size") {
      setFontSize(value);
      document.documentElement.dataset.fontSize = value;
    }
    if (key === "contrast") {
      setContrast(value);
      document.documentElement.dataset.contrast = value;
    }
    try {
      localStorage.setItem(`digol-${key}`, value);
      window.dispatchEvent(new Event("digol-appearance"));
      setNotice(t("Display preference saved."));
    } catch {
      setNotice(
        t(
          "Preference applied for this session. Browser storage is unavailable.",
        ),
      );
    }
  }
  const tabs = [
    { id: "profile" as const, label: "Profile", icon: CircleUserRound },
    { id: "security" as const, label: "Security", icon: ShieldCheck },
    ...(user?.agencyId
      ? [{ id: "agency" as const, label: "Agency", icon: Building2 }]
      : []),
    { id: "ui" as const, label: "UI", icon: Monitor },
    { id: "notifications" as const, label: "Notifications", icon: Bell },
    ...(user?.role === "AGENCY_ADMIN" || user?.role === "SUPER_ADMIN"
      ? [
          {
            id: "billing" as const,
            label: "Subscription & billing",
            icon: CreditCard,
          },
        ]
      : []),
    ...(user?.role === "AGENCY_ADMIN" || user?.role === "SUPER_ADMIN"
      ? [{ id: "access" as const, label: "Advanced access", icon: ShieldCheck }]
      : []),
  ].filter(
    (tab) =>
      !restricted ||
      ["profile", "security", "notifications", "billing"].includes(tab.id),
  );
  const visibleActive = tabs.some((tab) => tab.id === active)
    ? active
    : "profile";
  useEffect(() => {
    const container = tabsRef.current;
    const selected = container?.querySelector<HTMLElement>(
      '[role="tab"][aria-selected="true"]',
    );
    if (!container || !selected) return;
    const containerBounds = container.getBoundingClientRect();
    const selectedBounds = selected.getBoundingClientRect();
    if (selectedBounds.left < containerBounds.left) {
      container.scrollLeft += selectedBounds.left - containerBounds.left - 6;
    } else if (selectedBounds.right > containerBounds.right) {
      container.scrollLeft += selectedBounds.right - containerBounds.right + 6;
    }
  }, [visibleActive]);
  useEffect(() => {
    if (visibleActive === active) return;
    const next = new URL(window.location.href);
    next.searchParams.set("tab", visibleActive);
    window.history.replaceState(null, "", next.pathname + next.search);
  }, [active, visibleActive]);
  return (
    <div className="settings-page">
      <PageHeader
        eyebrow="SETTINGS"
        title="Settings"
        description="Manage your profile, security, agency, and workspace preferences."
      />
      <div
        ref={tabsRef}
        className="workspace-tabs"
        role="tablist"
        aria-label={t("Settings")}
      >
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            id={`settings-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={visibleActive === tab.id}
            aria-controls="settings-panel"
            tabIndex={visibleActive === tab.id ? 0 : -1}
            onClick={() => selectTab(tab.id)}
            onKeyDown={(event) => {
              let next: number;
              if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
              else if (event.key === "ArrowLeft")
                next = (index - 1 + tabs.length) % tabs.length;
              else if (event.key === "Home") next = 0;
              else if (event.key === "End") next = tabs.length - 1;
              else return;
              event.preventDefault();
              selectTab(tabs[next].id);
              document.getElementById(`settings-tab-${tabs[next].id}`)?.focus();
            }}
          >
            <tab.icon size={17} />
            {t(tab.label)}
          </button>
        ))}
      </div>
      <div
        id="settings-panel"
        role="tabpanel"
        aria-labelledby={`settings-tab-${visibleActive}`}
        tabIndex={0}
      >
        {(visibleActive === "profile" || visibleActive === "security") && (
          <div className="settings-stack">
            <SettingsHero
              icon={visibleActive === "profile" ? CircleUserRound : ShieldCheck}
              eyebrow="ACCOUNT"
              title={visibleActive === "profile" ? "Profile" : "Security"}
              description={
                visibleActive === "profile"
                  ? "Manage your personal details and account information."
                  : "Protect your sign-in and manage your account email."
              }
            />
            <ProfileWorkspace key={visibleActive} section={visibleActive} />
          </div>
        )}
        {visibleActive === "agency" && (
          <AgencySettingsWorkspace section="agency" />
        )}
        {visibleActive === "billing" && (
          <div className="settings-stack">
            <SettingsHero
              icon={CreditCard}
              eyebrow="BILLING"
              title="Subscription & billing"
              description="Review your plan, renewal and payment status."
            />
            <AgencySettingsWorkspace section="billing" />
          </div>
        )}
        {visibleActive === "notifications" && (
          <NotificationsPage preferencesOnly />
        )}
        {visibleActive === "access" && (
          <div className="settings-stack">
            <SettingsHero
              icon={ShieldCheck}
              eyebrow="ACCESS CONTROL"
              title="Advanced access"
              description="Manage custom roles and review who can use your workspace."
            />
            <Card className="preferences-card">
              <SectionHeader
                eyebrow={t("ACCESS CONTROL")}
                title={t("Advanced access settings")}
                description={t(
                  "Use custom roles only when the standard owner, branch admin, and employee roles do not meet your needs.",
                )}
              />
              <div className="access-role-grid">
                <div>
                  <strong>Agency owner</strong>
                  <span>Agency wide administration and billing.</span>
                </div>
                <div>
                  <strong>Branch admin</strong>
                  <span>Manage assigned branch operations and team.</span>
                </div>
                <div>
                  <strong>Employee</strong>
                  <span>Access granted by their assigned role.</span>
                </div>
              </div>
              <Link
                className="button button-secondary"
                href="/dashboard/team/roles"
              >
                {t("Manage custom roles")}
              </Link>
              <Link className="button button-secondary" href="/dashboard/team">
                Review team access
              </Link>
            </Card>
          </div>
        )}
        {visibleActive === "ui" && (
          <div className="settings-stack">
            <SettingsHero
              icon={Monitor}
              eyebrow="APPEARANCE"
              title="UI"
              description="Choose how the workspace looks and behaves on this device."
            />
            <Card className="preferences-card ui-preferences">
              <SectionHeader
                eyebrow={t("WORKSPACE PREFERENCES")}
                title={t("Make the workspace yours")}
                description={t(
                  "Set how the whole workspace looks and behaves on this device.",
                )}
              />
              <div className="preference-row">
                <div>
                  <strong>{t("Language")}</strong>
                  <p>{t("Select the language used across the platform.")}</p>
                </div>
                <LanguageSelector />
              </div>
              <label className="preference-row">
                <span>
                  <SunMoon size={20} />
                  <strong>{t("Theme")}</strong>
                  <span className="preference-help">
                    Use light, dark or your system appearance.
                  </span>
                </span>
                <select
                  value={theme}
                  onChange={(event) =>
                    applyPreference("theme", event.target.value)
                  }
                >
                  <option value="system">System</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </label>
              <label className="preference-row">
                <span>
                  <Type size={20} />
                  <strong>Text size</strong>
                  <span className="preference-help">
                    Make workspace text easier to read.
                  </span>
                </span>
                <select
                  value={fontSize}
                  onChange={(event) =>
                    applyPreference("font-size", event.target.value)
                  }
                >
                  <option value="standard">Standard</option>
                  <option value="large">Large</option>
                </select>
              </label>
              <label className="preference-row">
                <span>
                  <Contrast size={20} />
                  <strong>Contrast</strong>
                  <span className="preference-help">
                    Strengthen borders and secondary text.
                  </span>
                </span>
                <select
                  value={contrast}
                  onChange={(event) =>
                    applyPreference("contrast", event.target.value)
                  }
                >
                  <option value="standard">Standard</option>
                  <option value="high">High</option>
                </select>
              </label>
              <label className="preference-row">
                <span>
                  <Rows3 size={20} />
                  <strong>{t("Display density")}</strong>
                  <span className="preference-help">
                    {t("Adjust spacing in navigation, forms and tables.")}
                  </span>
                </span>
                <select
                  value={density}
                  onChange={(event) =>
                    applyPreference("density", event.target.value)
                  }
                >
                  <option value="comfortable">{t("Comfortable")}</option>
                  <option value="compact">{t("Compact")}</option>
                </select>
              </label>
              <label className="preference-row">
                <span>
                  <Rows3 size={20} />
                  <strong>{t("Default table rows")}</strong>
                  <span className="preference-help">
                    {t("Choose how many records appear on each table page.")}
                  </span>
                </span>
                <select
                  value={pageSize}
                  onChange={(event) =>
                    applyPreference("table-size", event.target.value)
                  }
                >
                  {[10, 20, 50].map((count) => (
                    <option value={count} key={count}>
                      {count}
                    </option>
                  ))}
                </select>
              </label>
              <label className="preference-row">
                <span>
                  <Sparkles size={20} />
                  <strong>{t("Motion")}</strong>
                  <span className="preference-help">
                    {t("Reduce decorative animation across the workspace.")}
                  </span>
                </span>
                <select
                  value={motion}
                  onChange={(event) =>
                    applyPreference("motion", event.target.value)
                  }
                >
                  <option value="standard">{t("Standard")}</option>
                  <option value="reduced">{t("Reduced")}</option>
                </select>
              </label>
              <label className="preference-row">
                <span>
                  <ScanEye size={20} />
                  <strong>{t("Focus visibility")}</strong>
                  <span className="preference-help">
                    {t("Make keyboard focus easier to see.")}
                  </span>
                </span>
                <select
                  value={focus}
                  onChange={(event) =>
                    applyPreference("focus", event.target.value)
                  }
                >
                  <option value="standard">{t("Standard")}</option>
                  <option value="enhanced">{t("Enhanced")}</option>
                </select>
              </label>
              {notice && <p role="status">{notice}</p>}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
