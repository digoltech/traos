"use client";
import { SortableTable } from "../../ui/SortableTable";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CreditCard,
  GitBranch,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Button } from "../../ui/Button";
import { useConfirmation } from "../../ui/ConfirmationModal";
import {
  getAgency,
  getAgents,
  getBranches,
  updateAgency,
  type ManagementRecord,
} from "../auth/services/api-client";

type BranchRow = {
  id: string;
  name: string;
  code: string;
  city?: string | null;
  status: string;
};
type MemberRow = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  status: string;
  branchName?: string | null;
  roleName?: string | null;
};
type AgencyRecord = ManagementRecord & {
  slug: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  branchCount?: number;
  agentCount?: number;
  createdAt?: string;
};

export function PlatformAgencyDetail({ agencyId }: { agencyId: string }) {
  const confirm = useConfirmation();
  const [agency, setAgency] = useState<AgencyRecord | null>(null);
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [record, branchRows, memberRows] = await Promise.all([
        getAgency(agencyId),
        getBranches(agencyId),
        getAgents(agencyId),
      ]);
      setAgency(record as AgencyRecord);
      setBranches(branchRows as BranchRow[]);
      setMembers(memberRows as MemberRow[]);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load agency",
      );
    } finally {
      setLoading(false);
    }
  }, [agencyId]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function toggleStatus() {
    if (!agency) return;
    const next = agency.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    const accepted = await confirm({
      title: next === "ACTIVE" ? "Reactivate agency?" : "Suspend agency?",
      description:
        next === "ACTIVE"
          ? "Agency users will regain access to their workspace."
          : "Agency users will be blocked from signing in until the account is reactivated.",
      confirmLabel: next === "ACTIVE" ? "Reactivate" : "Suspend",
      destructive: next === "INACTIVE",
    });
    if (!accepted) return;
    setChanging(true);
    setError("");
    try {
      await updateAgency(agencyId, { status: next });
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to update agency",
      );
    } finally {
      setChanging(false);
    }
  }

  if (loading) return <div className="platform-loading">Loading agency…</div>;
  if (!agency)
    return (
      <>
        <Link
          className="platform-back-link"
          href="/super-admin/dashboard/agencies"
        >
          <ArrowLeft size={16} /> Agencies
        </Link>
        <p className="platform-alert" role="alert">
          {error || "Agency not found"}
        </p>
      </>
    );
  return (
    <>
      <Link
        className="platform-back-link"
        href="/super-admin/dashboard/agencies"
      >
        <ArrowLeft size={16} /> All agencies
      </Link>
      <div className="platform-page-heading">
        <div>
          <p>AGENCY ACCOUNT</p>
          <h1>{agency.name}</h1>
          <span>
            {agency.slug} · Created{" "}
            {agency.createdAt
              ? new Date(agency.createdAt).toLocaleDateString()
              : "—"}
          </span>
        </div>
        <div className="platform-heading-actions">
          <Link
            className="button button-secondary"
            href={`/super-admin/dashboard/billing?agencyId=${encodeURIComponent(agencyId)}`}
          >
            <CreditCard size={17} /> Billing
          </Link>
          <Button
            variant={agency.status === "ACTIVE" ? "destructive" : "primary"}
            loading={changing}
            loadingLabel="Updating…"
            onClick={() => void toggleStatus()}
          >
            {agency.status === "ACTIVE"
              ? "Suspend agency"
              : "Reactivate agency"}
          </Button>
        </div>
      </div>
      {error ? (
        <p className="platform-alert" role="alert">
          {error}
        </p>
      ) : null}
      <section className="platform-detail-grid">
        <article className="platform-panel">
          <div className="platform-panel-heading">
            <div>
              <p>ACCOUNT DETAILS</p>
              <h2>Organization</h2>
            </div>
            <em
              className={`platform-status platform-status-${agency.status.toLowerCase()}`}
            >
              {agency.status}
            </em>
          </div>
          <dl className="platform-details">
            <div>
              <dt>
                <Mail size={16} /> Email
              </dt>
              <dd>{agency.email || "Not provided"}</dd>
            </div>
            <div>
              <dt>
                <Phone size={16} /> Phone
              </dt>
              <dd>{agency.phone || "Not provided"}</dd>
            </div>
            <div>
              <dt>
                <MapPin size={16} /> Location
              </dt>
              <dd>
                {[agency.address, agency.city, agency.state, agency.country]
                  .filter(Boolean)
                  .join(", ") || "Not provided"}
              </dd>
            </div>
          </dl>
        </article>
        <article className="platform-panel">
          <div className="platform-panel-heading">
            <div>
              <p>READ ONLY</p>
              <h2>Operating scope</h2>
            </div>
            <ShieldCheck size={20} />
          </div>
          <div className="platform-scope-stats">
            <span>
              <GitBranch size={20} />
              <strong>{branches.length}</strong>
              <small>Branches</small>
            </span>
            <span>
              <Users size={20} />
              <strong>{members.length}</strong>
              <small>Team members</small>
            </span>
          </div>
          <p className="platform-muted">
            Platform owners can review agency structure. Staff roles and
            day-to-day records remain under the agency owner.
          </p>
        </article>
      </section>
      <section className="platform-panel">
        <div className="platform-panel-heading">
          <div>
            <p>LOCATIONS</p>
            <h2>Branches</h2>
          </div>
        </div>
        {branches.length ? (
          <div className="platform-compact-list">
            {branches.map((branch) => (
              <div key={branch.id}>
                <span>
                  <strong>{branch.name}</strong>
                  <small>
                    {branch.code}
                    {branch.city ? ` · ${branch.city}` : ""}
                  </small>
                </span>
                <em
                  className={`platform-status platform-status-${branch.status.toLowerCase()}`}
                >
                  {branch.status}
                </em>
              </div>
            ))}
          </div>
        ) : (
          <p className="platform-empty">No branches.</p>
        )}
      </section>
      <section className="platform-panel">
        <div className="platform-panel-heading">
          <div>
            <p>ACCESS REVIEW</p>
            <h2>Agency team</h2>
          </div>
          <span className="platform-readonly-chip">Read only</span>
        </div>
        {members.length ? (
          <div className="platform-table-wrap" role="region" aria-label="Agency team table" tabIndex={0}>
            <SortableTable className="platform-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Branch</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {members.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <strong>
                        {member.firstName} {member.lastName}
                      </strong>
                    </td>
                    <td>{member.email}</td>
                    <td>{member.roleName ?? "—"}</td>
                    <td>{member.branchName ?? "All branches"}</td>
                    <td>
                      <em
                        className={`platform-status platform-status-${member.status.toLowerCase()}`}
                      >
                        {member.status}
                      </em>
                    </td>
                  </tr>
                ))}
              </tbody>
            </SortableTable>
          </div>
        ) : (
          <p className="platform-empty">No team members.</p>
        )}
      </section>
    </>
  );
}
