"use client";
import { LocationInput } from "../../ui/LocationInput";
import { RequiredMark } from "../../ui/RequiredMark";
import { ValidatedForm } from "../../ui/ValidatedForm";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Building2, ImageUp, Save } from "lucide-react";
import type { AgencyBranding } from "@a-one-tours/shared";
import {
  getAgencySettings,
  saveAgencySettings,
  uploadAgencyAsset,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { BillingWorkspace } from "../billing/BillingWorkspace";
import { SubscriptionAdmin } from "./SubscriptionAdmin";
import { SettingsHero } from "../../ui/SettingsHero";
import { SectionHeader } from "../../ui/SectionHeader";
import { Button } from "../../ui/Button";
import { RecordSkeleton } from "../../ui/Skeleton";

type Field =
  | "name"
  | "email"
  | "phone"
  | "address"
  | "city"
  | "state"
  | "country"
  | "gstNumber"
  | "websiteUrl"
  | "facebookUrl"
  | "instagramUrl"
  | "xUrl"
  | "linkedinUrl"
  | "logoUrl"
  | "signatureUrl";
type Values = Record<Field, string>;
const blank: Values = {
  name: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  country: "",
  gstNumber: "",
  websiteUrl: "",
  facebookUrl: "",
  instagramUrl: "",
  xUrl: "",
  linkedinUrl: "",
  logoUrl: "",
  signatureUrl: "",
};
const optional = Object.keys(blank).filter((key) => key !== "name") as Exclude<
  Field,
  "name"
>[];
function fromAgency(agency: AgencyBranding): Values {
  return Object.fromEntries(
    Object.keys(blank).map((key) => [key, String(agency[key as Field] ?? "")]),
  ) as Values;
}

function AgencySettingsContent() {
  const { user } = useAuth();
  const editable =
    user?.role === "AGENCY_ADMIN" && user.permissions.includes("agency:update");
  const [values, setValues] = useState<Values>(blank);
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!user?.agencyId) return;
    let active = true;
    getAgencySettings()
      .then((agency) => {
        if (active) {
          setValues(fromAgency(agency));
          setLoaded(true);
        }
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load agency settings",
          );
          setLoadFailed(true);
        }
      });
    return () => {
      active = false;
    };
  }, [user?.agencyId]);
  function change(key: Field, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
    setNotice("");
  }
  function input(key: Field, label: string, type = "text") {
    return (
      <label className="settings-field">
        <span className="field-caption">
          <span>{label}</span>
          <RequiredMark required={key === "name"} />
        </span>
        {key === "city" || key === "state" ? (
          <LocationInput
            value={values[key]}
            kind={key}
            onValueChange={(value) => change(key, value)}
            disabled={!editable || !!busy}
            maxLength={160}
          />
        ) : (
          <input
            type={type}
            value={values[key]}
            onChange={(event) => change(key, event.target.value)}
            disabled={!editable || !!busy}
            required={key === "name"}
            maxLength={key === "address" ? 500 : 160}
          />
        )}
      </label>
    );
  }
  async function upload(
    kind: "logo" | "signature",
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 1_048_576
    ) {
      setError("Choose a PNG, JPEG or WebP image no larger than 1 MB.");
      event.target.value = "";
      return;
    }
    setBusy(kind);
    setError("");
    setNotice("");
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      const result = await uploadAgencyAsset({
        kind,
        mimeType: file.type as "image/png" | "image/jpeg" | "image/webp",
        base64: btoa(binary),
      });
      change(kind === "logo" ? "logoUrl" : "signatureUrl", result.url);
      setNotice(
        `${kind === "logo" ? "Logo" : "Signature"} uploaded. Save agency details to keep it.`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Image upload failed");
    } finally {
      setBusy("");
      event.target.value = "";
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editable || busy) return;
    setBusy("save");
    setError("");
    setNotice("");
    try {
      const payload = { ...values } as Record<Field, string | null>;
      for (const key of optional) payload[key] = values[key].trim() || null;
      const agency = await saveAgencySettings(
        payload as Parameters<typeof saveAgencySettings>[0],
      );
      setValues(fromAgency(agency));
      setNotice("Agency details saved.");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to save agency details",
      );
    } finally {
      setBusy("");
    }
  }
  if (!user?.agencyId)
    return (
      <p className="state-message">Select an agency to view its details.</p>
    );
  return (
    <div className="settings-stack">
      <SettingsHero
        icon={Building2}
        eyebrow="AGENCY"
        title="Agency"
        description="Manage your business identity, contact details and public profiles."
      />
      {error && (
        <p className="state-message state-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="state-message" role="status">
          {notice}
        </p>
      )}
      {loadFailed ? null : !loaded ? (
        <RecordSkeleton />
      ) : (
        <ValidatedForm
          onSubmit={(event) => void save(event)}
          className="settings-stack"
        >
          <section className="settings-panel">
            <SectionHeader
              eyebrow="AGENCY"
              title="Business details"
              description="All fields except agency name are optional."
            />
            <div className="settings-field-grid">
              {input("name", "Agency name")}
              {input("email", "Contact email", "email")}
              {input("phone", "Contact number", "tel")}
              {input("gstNumber", "GST number")}
            </div>
            <div className="settings-field-grid">
              {input("address", "Business address")}
              {input("city", "City")}
              {input("state", "State")}
              {input("country", "Country")}
            </div>
          </section>
          <section className="settings-panel">
            <SectionHeader
              eyebrow="BRANDING"
              title="Logo and signature"
              description="Upload PNG, JPEG or WebP images up to 1 MB. The configured Supabase bucket must allow public reads."
            />
            <div className="settings-asset-grid">
              {(["logo", "signature"] as const).map((kind) => (
                <div className="settings-asset" key={kind}>
                  <strong>
                    {kind === "logo" ? "Agency logo" : "Authorized signature"}
                  </strong>
                  {values[kind === "logo" ? "logoUrl" : "signatureUrl"] ? (
                    <img
                      src={values[kind === "logo" ? "logoUrl" : "signatureUrl"]}
                      alt={
                        kind === "logo"
                          ? "Agency logo preview"
                          : "Signature preview"
                      }
                    />
                  ) : (
                    <span className="settings-asset-empty">
                      No image uploaded
                    </span>
                  )}
                  <label className="button button-secondary">
                    <ImageUp size={16} />{" "}
                    {busy === kind ? "Uploading…" : `Upload ${kind}`}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={!editable || !!busy}
                      onChange={(event) => void upload(kind, event)}
                    />
                  </label>
                  {values[kind === "logo" ? "logoUrl" : "signatureUrl"] && (
                    <button
                      type="button"
                      className="text-link"
                      disabled={!editable || !!busy}
                      onClick={() =>
                        change(kind === "logo" ? "logoUrl" : "signatureUrl", "")
                      }
                    >
                      Remove image
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
          <section className="settings-panel">
            <div className="settings-panel-heading">
              <h2>Website and social media</h2>
              <p>Links appear only when you add them.</p>
            </div>
            <div className="settings-field-grid">
              {input("websiteUrl", "Website", "url")}
              {input("facebookUrl", "Facebook", "url")}
              {input("instagramUrl", "Instagram", "url")}
              {input("xUrl", "X / Twitter", "url")}
              {input("linkedinUrl", "LinkedIn", "url")}
            </div>
          </section>
          <div className="settings-save">
            <Button
              type="submit"
              disabled={!editable || !!busy}
              loading={busy === "save"}
            >
              <Save size={16} />
              Save agency details
            </Button>
          </div>
        </ValidatedForm>
      )}
    </div>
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
  return <AgencySettingsContent />;
}
