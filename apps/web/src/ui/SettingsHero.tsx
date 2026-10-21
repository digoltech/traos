"use client";

import {
  Building2,
  CircleUserRound,
  Mail,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "../features/auth/components/AuthProvider";
import "../styles/profile.css";

export function SettingsHero({
  icon: Icon,
  eyebrow,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  const { user } = useAuth();
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ");

  return (
    <header className="settings-hero profile-hero">
      <div className="settings-hero-main profile-hero-main">
        <span className="settings-hero-icon" aria-hidden="true">
          <Icon size={32} />
        </span>
        <div className="settings-hero-copy">
          <span className="profile-kicker">{eyebrow}</span>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        {action && <div className="settings-hero-action">{action}</div>}
      </div>
      <div className="settings-hero-foot profile-hero-foot">
        <span>
          <CircleUserRound size={15} aria-hidden="true" />
          {name || "Your account"}
        </span>
        <span>
          <Mail size={15} aria-hidden="true" />
          {user?.email || "No email"}
        </span>
        <span>
          <Building2 size={15} aria-hidden="true" />
          {user?.agencyName || "Digol TravelOS"}
        </span>
        <span>
          <ShieldCheck size={15} aria-hidden="true" />
          {user?.roleName || "Member"}
        </span>
        {user?.emailVerified && (
          <span className="profile-verified">
            <ShieldCheck size={15} aria-hidden="true" />
            Verified account
          </span>
        )}
      </div>
    </header>
  );
}
