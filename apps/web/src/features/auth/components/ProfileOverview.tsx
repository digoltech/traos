"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Building2, CircleUserRound, Globe2 } from "lucide-react";
import type { AgencyBranding } from "@a-one-tours/shared";
import { getFormattingLocale } from "../../../i18n/format-client";
import { PageHeader } from "../../../ui/PageHeader";
import { SectionHeader } from "../../../ui/SectionHeader";
import { AccountHero } from "../../../ui/AccountHero";
import { RecordSkeleton } from "../../../ui/Skeleton";
import {
  getAgencySettings,
  getProfile,
  type ProfileDetails,
} from "../services/api-client";
import { useAuth } from "./AuthProvider";
import "../../../styles/profile.css";

function Detail({ label, value }: { label: string; value?: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value || "Not provided"}</dd>
    </div>
  );
}

function Asset({ label, url }: { label: string; url?: string | null }) {
  return (
    <div className="profile-overview-asset">
      <strong>{label}</strong>
      {url ? <img src={url} alt={label} /> : <span>Not uploaded</span>}
    </div>
  );
}

export function ProfileOverview() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<ProfileDetails | null>(null);
  const [agency, setAgency] = useState<AgencyBranding | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [agencyError, setAgencyError] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      getProfile(),
      user?.agencyId ? getAgencySettings() : Promise.resolve(null),
    ]).then(([profileResult, agencyResult]) => {
      if (!active) return;
      if (profileResult.status === "fulfilled") setProfile(profileResult.value);
      else setError("Unable to load your profile. Please refresh the page.");
      if (agencyResult.status === "fulfilled") setAgency(agencyResult.value);
      else setAgencyError(true);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [user?.agencyId]);

  const profileAgency = profile?.agency;
  const agencyName = agency?.name ?? profileAgency?.name ?? user?.agencyName;
  const memberSince = profile
    ? new Date(profile.createdAt).toLocaleDateString(getFormattingLocale(), {
        month: "long",
        year: "numeric",
      })
    : undefined;

  return (
    <div className="profile-overview profile-workspace">
      <PageHeader
        eyebrow="ACCOUNT"
        title="Profile"
        description="Your account and agency details in one place."
      />
      <AccountHero
        firstName={profile?.firstName ?? user?.firstName}
        lastName={profile?.lastName ?? user?.lastName}
        email={profile?.email ?? user?.email}
        agencyName={agencyName}
        roleName={profile?.role.name ?? user?.roleName}
        verified={
          profile
            ? Boolean(profile.emailVerifiedAt)
            : Boolean(user?.emailVerified)
        }
      />
      {error && (
        <p className="state-message state-error" role="alert">
          {error}
        </p>
      )}
      {loading ? (
        <RecordSkeleton />
      ) : (
        <div className="profile-overview-sections">
          <section className="profile-panel">
            <header>
              <span className="profile-icon">
                <CircleUserRound size={21} />
              </span>
              <SectionHeader
                className="profile-panel-header"
                eyebrow="USER PROFILE"
                title="Personal details"
                description="Your account identity and sign-in information."
              />
            </header>
            <dl className="profile-overview-details">
              <Detail
                label="First name"
                value={profile?.firstName ?? user?.firstName}
              />
              <Detail
                label="Last name"
                value={profile?.lastName ?? user?.lastName}
              />
              <Detail
                label="Sign-in email"
                value={profile?.email ?? user?.email}
              />
              <Detail label="Mobile number" value={profile?.phone} />
              <Detail
                label="Role"
                value={profile?.role.name ?? user?.roleName}
              />
              <Detail label="Branch" value={profile?.branch?.name} />
              <Detail
                label="Email status"
                value={
                  profile?.emailVerifiedAt || (!profile && user?.emailVerified)
                    ? "Verified"
                    : "Unverified"
                }
              />
              <Detail label="Member since" value={memberSince} />
              {profile?.pendingEmail && (
                <Detail
                  label="Pending email change"
                  value={profile.pendingEmail}
                />
              )}
            </dl>
          </section>

          <section className="profile-panel">
            <header>
              <span className="profile-icon green">
                <Building2 size={21} />
              </span>
              <SectionHeader
                className="profile-panel-header"
                eyebrow="AGENCY PROFILE"
                title="Agency details"
                description="Business identity, contact details, and public profiles."
              />
            </header>
            {agencyError && (
              <p className="state-message state-error" role="alert">
                Some agency details could not be loaded. Please refresh the
                page.
              </p>
            )}
            {agencyName ? (
              <>
                <dl className="profile-overview-details">
                  <Detail label="Agency name" value={agencyName} />
                  <Detail
                    label="Contact email"
                    value={agency?.email ?? profileAgency?.email}
                  />
                  <Detail
                    label="Contact number"
                    value={agency?.phone ?? profileAgency?.phone}
                  />
                  <Detail label="GST number" value={agency?.gstNumber} />
                  <Detail
                    label="Business address"
                    value={agency?.address ?? profileAgency?.address}
                  />
                  <Detail
                    label="City"
                    value={agency?.city ?? profileAgency?.city}
                  />
                  <Detail
                    label="State"
                    value={agency?.state ?? profileAgency?.state}
                  />
                  <Detail
                    label="Country"
                    value={agency?.country ?? profileAgency?.country}
                  />
                </dl>
                <div className="profile-overview-subsection">
                  <h3>
                    <Globe2 size={18} /> Website and social media
                  </h3>
                  <dl className="profile-overview-details">
                    <Detail label="Website" value={agency?.websiteUrl} />
                    <Detail label="Facebook" value={agency?.facebookUrl} />
                    <Detail label="Instagram" value={agency?.instagramUrl} />
                    <Detail label="X / Twitter" value={agency?.xUrl} />
                    <Detail label="LinkedIn" value={agency?.linkedinUrl} />
                  </dl>
                </div>
                <div className="profile-overview-assets">
                  <Asset label="Agency logo" url={agency?.logoUrl} />
                  <Asset
                    label="Authorized signature"
                    url={agency?.signatureUrl}
                  />
                </div>
              </>
            ) : (
              <p className="profile-help">
                No agency is assigned to this account.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
