"use client";

import { useEffect, useState } from "react";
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
} from "lucide-react";
import { useAuth } from "../auth/components/AuthProvider";
import { ProfileWorkspace } from "../auth/components/ProfileWorkspace";
import { AgencySettingsWorkspace } from "./SettingsWorkspace";
import { NotificationsPage } from "./NotificationsPage";
import { LanguageSelector } from "../../i18n/LanguageSelector";
import { useTranslations } from "../../i18n/LocaleProvider";
import { PageHeader } from "../../ui/PageHeader";
import { Card } from "../../ui/Card";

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
  initialTab?: "profile" | "notifications";
}) {
  const { user } = useAuth();
  const t = useTranslations();
  const [active, setActive] = useState<Tab>(initialTab);
  const [density, setDensity] = useState("comfortable");
  const [pageSize, setPageSize] = useState("20");
  const [motion, setMotion] = useState("standard");
  const [focus, setFocus] = useState("standard");
  const [notice, setNotice] = useState("");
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
      }, 0);
      return () => window.clearTimeout(timer);
    } catch {
      /* Keep the default display preference. */
    }
  }, []);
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
    try {
      localStorage.setItem(`digol-${key}`, value);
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
      ? [{ id: "agency" as const, label: "Agency settings", icon: Building2 }]
      : []),
    { id: "ui" as const, label: "UI settings", icon: Monitor },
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
  return (
    <>
      <PageHeader
        title="Settings"
        description="Manage your profile, security, agency, and workspace preferences."
      />
      <div className="workspace-tabs" role="tablist" aria-label={t("Settings")}>
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            id={`settings-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={active === tab.id}
            aria-controls="settings-panel"
            tabIndex={active === tab.id ? 0 : -1}
            onClick={() => setActive(tab.id)}
            onKeyDown={(event) => {
              let next: number;
              if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
              else if (event.key === "ArrowLeft")
                next = (index - 1 + tabs.length) % tabs.length;
              else if (event.key === "Home") next = 0;
              else if (event.key === "End") next = tabs.length - 1;
              else return;
              event.preventDefault();
              setActive(tabs[next].id);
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
        aria-labelledby={`settings-tab-${active}`}
        tabIndex={0}
      >
        {(active === "profile" || active === "security") && (
          <ProfileWorkspace key={active} section={active} />
        )}
        {active === "agency" && (
          <>
            <ProfileWorkspace section="agency" />
            <AgencySettingsWorkspace section="agency" />
          </>
        )}
        {active === "billing" && <AgencySettingsWorkspace section="billing" />}
        {active === "notifications" && <NotificationsPage preferencesOnly />}
        {active === "access" && (
          <Card className="preferences-card">
            <h2>{t("Advanced access settings")}</h2>
            <p>
              {t(
                "Use custom roles only when the standard owner, branch admin, and employee roles do not meet your needs.",
              )}
            </p>
            <Link
              className="button button-secondary"
              href="/dashboard/team/roles"
            >
              {t("Manage custom roles")}
            </Link>
          </Card>
        )}
        {active === "ui" && (
          <Card className="preferences-card ui-preferences">
            <div>
              <p className="eyebrow">{t("WORKSPACE PREFERENCES")}</p>
              <h2>{t("Make the workspace yours")}</h2>
              <p>
                {t(
                  "Set how the whole workspace looks and behaves on this device.",
                )}
              </p>
            </div>
            <div className="preference-row">
              <div>
                <strong>{t("Language")}</strong>
                <p>{t("Select the language used across the platform.")}</p>
              </div>
              <LanguageSelector />
            </div>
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
        )}
      </div>
    </>
  );
}
