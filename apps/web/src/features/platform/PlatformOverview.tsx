import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Bus,
  CalendarDays,
  GitBranch,
  Route,
  Users,
} from "lucide-react";
import type { SuperAdminDashboardSummary } from "../management/dashboard-data";

export type PlatformAgencySummary = {
  id: string;
  name: string;
  slug: string;
  status: string;
  branchCount: number;
  agentCount: number;
  updatedAt: string;
};

export function PlatformOverview({
  summary,
  agencies,
}: {
  summary: SuperAdminDashboardSummary | null;
  agencies: PlatformAgencySummary[];
}) {
  const metrics = [
    {
      label: "Agencies",
      value: summary?.totalAgencies ?? 0,
      detail: `${summary?.activeAgencies ?? 0} active`,
      icon: Building2,
    },
    {
      label: "Branches",
      value: summary?.totalBranches ?? 0,
      detail: "Across all agencies",
      icon: GitBranch,
    },
    {
      label: "Employees",
      value: summary?.totalAgents ?? 0,
      detail: "Agency employees",
      icon: Users,
    },
    {
      label: "Fleet",
      value: summary?.totalBuses ?? 0,
      detail: "Registered vehicles",
      icon: Bus,
    },
    {
      label: "Routes",
      value: summary?.totalRoutes ?? 0,
      detail: "Configured journeys",
      icon: Route,
    },
    {
      label: "Normal trips & tour packages",
      value: summary?.totalTrips ?? 0,
      detail: "All scheduled journeys",
      icon: CalendarDays,
    },
  ];
  return (
    <>
      <div className="platform-page-heading">
        <div>
          <p>OWNER OVERVIEW</p>
          <h1>Platform health at a glance</h1>
          <span>
            Manage customer accounts, billing, privacy, and governance from one
            place.
          </span>
        </div>
        <Link
          className="button button-primary"
          href="/super-admin/dashboard/agencies"
        >
          Manage agencies <ArrowRight size={17} />
        </Link>
      </div>
      <nav className="admin-settings-tabs" aria-label="Admin shortcuts">
        <Link
          className="button button-secondary"
          href="/super-admin/dashboard/billing"
        >
          Subscriptions
        </Link>
        <Link
          className="button button-secondary"
          href="/super-admin/dashboard/service-status#jobs"
        >
          Failed jobs
        </Link>
        <Link
          className="button button-secondary"
          href="/super-admin/dashboard/service-status#security-history"
        >
          Security history
        </Link>
      </nav>
      <section className="platform-metrics" aria-label="Platform metrics">
        {metrics.map((metric) => (
          <article key={metric.label} className="platform-metric">
            <span>
              <metric.icon size={20} />
            </span>
            <div>
              <small>{metric.label}</small>
              <strong>{metric.value.toLocaleString()}</strong>
              <p>{metric.detail}</p>
            </div>
          </article>
        ))}
      </section>
      <section className="platform-panel">
        <div className="platform-panel-heading">
          <div>
            <p>RECENT ACCOUNTS</p>
            <h2>Agencies</h2>
          </div>
          <Link href="/super-admin/dashboard/agencies">
            View all <ArrowRight size={15} />
          </Link>
        </div>
        {agencies.length ? (
          <div className="platform-agency-list">
            {agencies.map((agency) => (
              <Link
                key={agency.id}
                href={`/super-admin/dashboard/agencies/${agency.id}`}
              >
                <span className="platform-agency-mark">
                  {agency.name.slice(0, 2).toUpperCase()}
                </span>
                <span>
                  <strong>{agency.name}</strong>
                  <small>
                    {agency.branchCount} branches · {agency.agentCount} team
                    members
                  </small>
                </span>
                <em
                  className={`platform-status platform-status-${agency.status.toLowerCase()}`}
                >
                  {agency.status}
                </em>
                <ArrowRight size={17} />
              </Link>
            ))}
          </div>
        ) : (
          <p className="platform-empty">No agencies are available yet.</p>
        )}
      </section>
    </>
  );
}
