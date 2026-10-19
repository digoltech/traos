"use client";
import { localizeText } from "../../i18n/errors";
import { Translate } from "../../i18n/Translate";

import { useEffect, useState } from "react";
import { Check, Save } from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import {
  getAgencySettings,
  saveAgencySettings,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import type { AgencyBranding } from "@a-one-tours/shared";
import { BillingWorkspace } from "../billing/BillingWorkspace";
import { SubscriptionAdmin } from "./SubscriptionAdmin";

type Values = {
  name: string;
  email: string;
  phone: string;
  brandColor: string;
  logoUrl: string;
  currency: string;
  defaultFare: string;
};
const empty: Values = {
  name: "",
  email: "",
  phone: "",
  brandColor: "#c62828",
  logoUrl: "",
  currency: "INR",
  defaultFare: "0",
};
function AgencySettingsContent({ section }: { section: "agency" | "billing" }) {
  const { user } = useAuth();
  const [values, setValues] = useState(empty);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    const agencyRequest =
      section === "agency" &&
      user?.roleScope === "AGENCY" &&
      user?.permissions.includes("agency:update")
        ? getAgencySettings()
        : Promise.resolve(null);
    agencyRequest
      .then((agency) => {
        if (!active) return;
        if (agency)
          setValues({
            name: agency.name,
            email: agency.email ?? "",
            phone: agency.phone ?? "",
            brandColor: agency.brandColor,
            logoUrl: agency.logoUrl ?? "",
            currency: agency.currency,
            defaultFare: String(agency.defaultFare),
          });
        setLoaded(true);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : localizeText("Unable to load settings"),
          );
      });
    return () => {
      active = false;
    };
  }, [section, user?.role, user?.roleScope, user?.permissions]);
  async function save() {
    if (!loaded || saving) return;
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const result: AgencyBranding = await saveAgencySettings({
        ...values,
        logoUrl: values.logoUrl || null,
        email: values.email || null,
        phone: values.phone || null,
        defaultFare: Number(values.defaultFare),
      });
      setValues((v) => ({ ...v, name: result.name }));
      setSaved(true);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to save settings"),
      );
    } finally {
      setSaving(false);
    }
  }
  const field = (key: keyof Values, label: string, type = "text") => (
    <label>
      {label}
      <input
        type={type}
        value={values[key]}
        onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
      />
    </label>
  );
  return (
    <>
      {error && (
        <div className={cn("state-message state-error")} role="alert">
          {error}
        </div>
      )}
      {section === "agency" &&
        user?.roleScope === "AGENCY" &&
        user?.permissions.includes("agency:update") && (
          <Card className={cn("settings-card")}>
            <p className={cn("eyebrow")}>
              <Translate text={"AGENCY BRANDING"} />
            </p>
            <h2>
              <Translate text={"Agency and ticket details"} />
            </h2>
            {field("name", "Agency name")}
            {field("email", "Contact email", "email")}
            {field("phone", "Contact phone", "tel")}
            {field("logoUrl", "Logo image URL", "url")}
            <div className="settings-style-169">
              {field("brandColor", "Brand color", "color")}
              <label>
                <Translate text={"Currency"} />
                <select
                  value={values.currency}
                  onChange={(e) =>
                    setValues((v) => ({ ...v, currency: e.target.value }))
                  }
                >
                  <option>
                    <Translate text={"INR"} />
                  </option>
                  <option>
                    <Translate text={"USD"} />
                  </option>
                  <option>
                    <Translate text={"EUR"} />
                  </option>
                  <option>
                    <Translate text={"GBP"} />
                  </option>
                </select>
              </label>
            </div>
            {field("defaultFare", "Default one-way fare", "number")}
            <div className="settings-style-187">
              <Button
                disabled={!loaded || saving}
                loading={saving}
                loadingLabel="Saving…"
                onClick={() => void save()}
              >
                <Save size={15} /> <Translate text={"Save settings"} />
              </Button>
            </div>
            {saved && (
              <p role="status">
                <Check size={15} /> <Translate text={"Settings saved."} />
              </p>
            )}
          </Card>
        )}
    </>
  );
}

export function AgencySettingsWorkspace({
  section,
}: {
  section: "agency" | "billing";
}) {
  const { user } = useAuth();
  if (section === "billing")
    return user?.role === "SUPER_ADMIN" ? (
      <SubscriptionAdmin />
    ) : (
      <BillingWorkspace embedded />
    );
  return <AgencySettingsContent section="agency" />;
}
