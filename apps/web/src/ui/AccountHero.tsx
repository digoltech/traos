"use client";

import {
  Building2,
  CircleUserRound,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react";
import { Translate } from "../i18n/Translate";
import { SectionHeader } from "./SectionHeader";
import "../styles/profile.css";

export function AccountHero({
  firstName,
  lastName,
  email,
  agencyName,
  roleName,
  verified,
}: {
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  agencyName?: string | null;
  roleName?: string | null;
  verified?: boolean;
}) {
  const initials =
    `${firstName?.[0] ?? ""}${lastName?.[0] ?? ""}`.toUpperCase();
  const name = [firstName, lastName].filter(Boolean).join(" ");

  return (
    <section className="profile-hero" aria-label="Your account">
      <div className="profile-hero-main">
        <span className="profile-avatar-large" aria-hidden="true">
          {initials || <CircleUserRound size={34} />}
        </span>
        <SectionHeader
          className="profile-hero-identity"
          level={1}
          eyebrow={<Translate text="YOUR ACCOUNT" />}
          title={name || "Your account"}
          description={email || "Your platform account"}
        />
        {verified && (
          <span className="profile-verified">
            <ShieldCheck size={16} /> <Translate text="Verified account" />
          </span>
        )}
      </div>
      <div className="profile-hero-foot">
        <span>
          <Building2 size={15} /> {agencyName || "Traos by DigolTech"}
        </span>
        <span>
          <LockKeyhole size={15} /> {roleName || "Member"}
        </span>
      </div>
    </section>
  );
}
