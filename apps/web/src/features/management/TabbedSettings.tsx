"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bell,
  Building2,
  CircleUserRound,
  Compass,
  CreditCard,
  Monitor,
  ShieldCheck,
  Rows3,
  ScanEye,
  Sparkles,
  SunMoon,
  Type,
  Contrast,
  PanelLeft,
  ListFilter,
  MousePointer2,
  Link2,
  RotateCcw,
} from "lucide-react";
import { useAuth } from "../auth/components/AuthProvider";
import { replayWalkthrough } from "../walkthrough/WalkthroughController";
import { ProfileWorkspace } from "../auth/components/ProfileWorkspace";
import { AgencySettingsWorkspace } from "./SettingsWorkspace";
import { NotificationsPage } from "./NotificationsPage";
import { BrowserPushSettingsNotice } from "./BrowserPushPrompt";
import { LanguageSelector } from "../../i18n/LanguageSelector";
import { useTranslations } from "../../i18n/LocaleProvider";
import { PageHeader } from "../../ui/PageHeader";
import { Card } from "../../ui/Card";
import { SettingsHero } from "../../ui/SettingsHero";
import { SectionHeader } from "../../ui/SectionHeader";
import { AccessSettings } from "./AccessSettings";
import "../../styles/settings-billing-access.css";

type Tab =
  | "profile"
  | "security"
  | "agency"
  | "ui"
  | "notifications"
  | "billing"
  | "access";

function WorkspaceTourCard() {
  return (
    <Card className="settings-tour-card">
      <span className="settings-tour-icon" aria-hidden="true"><Compass size={22} /></span>
      <div className="settings-tour-copy">
        <h2>Explore your workspace</h2>
        <p>Take a guided tour of the pages and tools available to your role. You can revisit it whenever you need a refresher.</p>
      </div>
      <button type="button" className="button button-secondary" onClick={replayWalkthrough}>
        <RotateCcw size={16} aria-hidden="true" /> Start guided tour
      </button>
    </Card>
  );
}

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
  const [sidebar, setSidebar] = useState("expanded");
  const [tableStripes, setTableStripes] = useState("off");
  const [rowHover, setRowHover] = useState("on");
  const [linkStyle, setLinkStyle] = useState("standard");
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
        setSidebar(localStorage.getItem("digol-sidebar") === "collapsed" ? "collapsed" : "expanded");
        setTableStripes(localStorage.getItem("digol-table-stripes") === "on" ? "on" : "off");
        setRowHover(localStorage.getItem("digol-row-hover") === "off" ? "off" : "on");
        setLinkStyle(localStorage.getItem("digol-link-style") === "underlined" ? "underlined" : "standard");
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
        setSidebar(localStorage.getItem("digol-sidebar") === "collapsed" ? "collapsed" : "expanded");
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
    if (key === "sidebar") setSidebar(value);
    if (key === "table-stripes") {
      setTableStripes(value);
      document.documentElement.dataset.tableStripes = value;
    }
    if (key === "row-hover") {
      setRowHover(value);
      document.documentElement.dataset.rowHover = value;
    }
    if (key === "link-style") {
      setLinkStyle(value);
      document.documentElement.dataset.linkStyle = value;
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
  function resetPreferences() {
    const defaults = {
      theme: "system",
      "font-size": "standard",
      contrast: "standard",
      density: "comfortable",
      "table-size": "20",
      sidebar: "expanded",
      "table-stripes": "off",
      "row-hover": "on",
      "link-style": "standard",
      motion: "standard",
      focus: "standard",
    };
    Object.entries(defaults).forEach(([key, value]) => applyPreference(key, value));
    setNotice(t("Display preferences restored to defaults."));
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
      {visibleActive !== "notifications" && <BrowserPushSettingsNotice onOpen={() => selectTab("notifications")} />}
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
            {visibleActive === "profile" && <WorkspaceTourCard />}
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
            <AccessSettings />
            <WorkspaceTourCard />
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
              <div className="ui-preference-group"><span>01</span><div><h3>Appearance</h3><p>Make content comfortable to read.</p></div></div>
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
                <span><Link2 size={20} /><strong>Link style</strong><span className="preference-help">Underline links throughout the workspace.</span></span>
                <select value={linkStyle} onChange={(event) => applyPreference("link-style", event.target.value)}>
                  <option value="standard">Standard</option><option value="underlined">Underlined</option>
                </select>
              </label>
              <div className="ui-preference-group"><span>02</span><div><h3>Layout & tables</h3><p>Choose how navigation and records appear.</p></div></div>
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
                <span><PanelLeft size={20} /><strong>Sidebar</strong><span className="preference-help">Choose whether navigation starts expanded or collapsed.</span></span>
                <select value={sidebar} onChange={(event) => applyPreference("sidebar", event.target.value)}>
                  <option value="expanded">Expanded</option><option value="collapsed">Collapsed</option>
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
                <span><ListFilter size={20} /><strong>Alternating table rows</strong><span className="preference-help">Shade every other row to make records easier to scan.</span></span>
                <select value={tableStripes} onChange={(event) => applyPreference("table-stripes", event.target.value)}>
                  <option value="off">Off</option><option value="on">On</option>
                </select>
              </label>
              <label className="preference-row">
                <span><MousePointer2 size={20} /><strong>Table row highlight</strong><span className="preference-help">Highlight a row when you point at it.</span></span>
                <select value={rowHover} onChange={(event) => applyPreference("row-hover", event.target.value)}>
                  <option value="on">On</option><option value="off">Off</option>
                </select>
              </label>
              <div className="ui-preference-group"><span>03</span><div><h3>Interaction</h3><p>Adjust movement and keyboard navigation.</p></div></div>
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
              <div className="ui-preference-footer">
                <p>Preferences are saved on this device and apply across the workspace.</p>
                <button type="button" className="button button-secondary" onClick={resetPreferences}><RotateCcw size={16} /> Reset display preferences</button>
              </div>
              {notice && <p role="status">{notice}</p>}
            </Card>
            <WorkspaceTourCard />
          </div>
        )}
      </div>
    </div>
  );
}
