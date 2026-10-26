"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  Building2,
  Crown,
  KeyRound,
  ShieldCheck,
  Users,
  UserRound,
} from "lucide-react";
import { useAuth } from "../auth/components/AuthProvider";
import { SectionHeader } from "../../ui/SectionHeader";

const roles = [
  {
    code: "AGENCY_ADMIN",
    name: "Agency owner",
    scope: "Agency-wide",
    icon: Crown,
    description: "Manage your agency, subscription, branches, and team.",
    detail: "Business administration and billing",
  },
  {
    code: "BRANCH_ADMIN",
    name: "Branch admin",
    scope: "Assigned branch",
    icon: Building2,
    description: "Manage operations and staff within an assigned branch.",
    detail: "Branch operations and team management",
  },
  {
    code: "AGENT",
    name: "Employee",
    scope: "Assigned role",
    icon: UserRound,
    description: "Use the tools and records permitted by the assigned role.",
    detail: "Day-to-day work with defined permissions",
  },
];

export function AccessSettings() {
  const { user } = useAuth();
  return (
    <>
      <section className="settings-panel settings-access-overview">
        <SectionHeader title="Standard workspace roles" />
        <p className="settings-section-description">
          Start with the standard roles. Each person’s assigned role and agency
          or branch scope determine their access.
        </p>
        <div className="access-role-grid settings-access-roles">
          {roles.map(
            ({ code, name, scope, icon: Icon, description, detail }) => (
              <div key={code} className="settings-access-role">
                <div className="settings-access-role-top">
                  <span className="settings-feature-icon">
                    <Icon size={21} aria-hidden="true" />
                  </span>
                  {user?.role === code && (
                    <span className="settings-status-pill">Your role</span>
                  )}
                </div>
                <h3>{name}</h3>
                <span className="settings-access-scope">{scope}</span>
                <p>{description}</p>
                <small>{detail}</small>
              </div>
            ),
          )}
        </div>
        <div className="settings-help-note">
          <ShieldCheck size={19} aria-hidden="true" />
          <p>
            Assign only the permissions a person needs. Review their branch and
            role when their responsibilities change.
          </p>
        </div>
      </section>
      <section className="settings-panel">
        <SectionHeader title="Manage permissions & people" />
        <p className="settings-section-description">
          Fine-tune a role or review the people who can access your workspace.
        </p>
        <div className="settings-access-actions">
          <Link href="/dashboard/team/roles" className="settings-action-card">
            <span className="settings-feature-icon">
              <KeyRound size={22} aria-hidden="true" />
            </span>
            <div>
              <h3>Custom roles</h3>
              <p>
                Create specific permission sets when the standard roles do not
                fit your team.
              </p>
              <span className="settings-action-label">
                Manage custom roles{" "}
                <ArrowUpRight size={16} aria-hidden="true" />
              </span>
            </div>
          </Link>
          <Link href="/dashboard/team" className="settings-action-card">
            <span className="settings-feature-icon">
              <Users size={22} aria-hidden="true" />
            </span>
            <div>
              <h3>Team access</h3>
              <p>
                Review team members, assigned roles, and the branches they
                belong to.
              </p>
              <span className="settings-action-label">
                Review team access <ArrowUpRight size={16} aria-hidden="true" />
              </span>
            </div>
          </Link>
        </div>
      </section>
    </>
  );
}
