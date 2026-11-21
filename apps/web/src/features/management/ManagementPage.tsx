"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { DataTable } from "../../ui/DataTable";
import { useAgencyBranchesAndEmployees } from "../../ui/useAgencyBranchesAndEmployees";
import { RestoreRecordButton } from "../../ui/RestoreRecordButton";
import { BulkDeleteRecordsButton } from "../../ui/BulkDeleteRecordsButton";
import { fetchAllPages } from "../../ui/fetch-all-pages";
import { EditRecordLink, ViewRecordLink } from "../../ui/RecordPage";
import { Badge } from "../../ui/Badge";
import { PageHeader } from "../../ui/PageHeader";
import { SectionHeader } from "../../ui/SectionHeader";
import { Translate } from "../../i18n/Translate";
import { useAuth } from "../auth/components/AuthProvider";
import { isAgencyOwner, canManageTeam } from "@traos/shared/team-access";
import { useTranslations } from "../../i18n/LocaleProvider";
import "../../styles/record-ownership.css";
import {
  getAgencies,
  getAgenciesPage,
  getAgents,
  getAgentsPage,
  getBranches,
  getBranchesPage,
  restoreManagementRecord,
  deleteManagementRecord,
} from "../auth/services/api-client";

type Resource = "agencies" | "branches" | "agents";
type Row = Record<string, unknown> & { id: string; status: string };
const labels = {
  agencies: {
    eyebrow: "ORGANISATION",
    title: "Agencies",
    description: "Manage the organizations operating on the platform.",
  },
  branches: {
    eyebrow: "ORGANISATION",
    title: "Branches",
    description: "Keep each agency's operating locations accurate.",
  },
  agents: {
    eyebrow: "PEOPLE",
    title: "Team",
    description: "Manage branch admins and employees across your agency.",
  },
};
export function ManagementPage({
  resource,
  initialAgencyId = "",
  initialBranchId = "",
}: {
  resource: Resource;
  initialAgencyId?: string;
  initialBranchId?: string;
}) {
  const { user } = useAuth();
  const t = useTranslations();
  const [rows, setRows] = useState<Row[]>([]);
  const [agencies, setAgencies] = useState<{ id: string; name: string }[]>([]);
  const [selectedAgencyId, setSelectedAgencyId] = useState(initialAgencyId);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [visibility, setVisibility] = useState("active");
  const [branchFilter, setBranchFilter] = useState(initialBranchId);
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [branchOptions, setBranchOptions] = useState<
    { id: string; name: string }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const scopeAgencyId = user?.agencyId ?? selectedAgencyId;
  const { branches: agencyBranches, employees: agencyEmployees } =
    useAgencyBranchesAndEmployees(scopeAgencyId);
  const path = resource === "agents" ? "team" : resource;
  const singular =
    resource === "agencies"
      ? "agency"
      : resource === "branches"
        ? "branch"
        : "agent";
  const load = useCallback(async () => {
    if (resource !== "agencies" && !scopeAgencyId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const values = await fetchAllPages(async (nextPage) =>
        resource === "agencies"
          ? getAgenciesPage(nextPage, search, statusFilter, visibility)
          : resource === "branches"
            ? getBranchesPage(scopeAgencyId, nextPage, search, statusFilter, visibility)
            : getAgentsPage(scopeAgencyId, nextPage, search, statusFilter, branchFilter, visibility));
      setRows(values as Row[]);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load records",
      );
    } finally {
      setLoading(false);
    }
  }, [resource, scopeAgencyId, search, statusFilter, branchFilter, visibility]);
  useEffect(() => {
    if (resource !== "agents" || !scopeAgencyId || !isAgencyOwner(user?.role))
      return;
    let active = true;
    void getBranches(scopeAgencyId)
      .then((values) => {
        if (active) setBranchOptions(values as { id: string; name: string }[]);
      })
      .catch(() => {
        if (active) setBranchOptions([]);
      });
    return () => {
      active = false;
    };
  }, [resource, scopeAgencyId, user?.role]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 200);
    return () => window.clearTimeout(timer);
  }, [load]);
  useEffect(() => {
    if (user?.role !== "SUPER_ADMIN" || resource === "agencies") return;
    let active = true;
    void getAgencies()
      .then((values) => {
        if (active) {
          const options = values as { id: string; name: string }[];
          setAgencies(options);
          setSelectedAgencyId((current) => current || options[0]?.id || "");
        }
      })
      .catch(() => setAgencies([]));
    return () => {
      active = false;
    };
  }, [resource, user?.role]);
  const can = (action: string) =>
    user?.role === "SUPER_ADMIN" ||
    user?.permissions.includes(`${singular}:${action}`);
  const displayedRows = useMemo(() => {
    let list = rows;
    if (resource === "branches") {
      if (branchFilter) {
        list = list.filter((r) => r.id === branchFilter || r.name === branchFilter);
      }
      if (employeeFilter) {
        list = list.filter((r) => {
          const admins =
            (r.branchAdmins as
              | { id: string; firstName: string; lastName: string }[]
              | undefined) ?? [];
          return admins.some(
            (a) =>
              a.id === employeeFilter ||
              `${a.firstName} ${a.lastName}`
                .trim()
                .toLowerCase()
                .includes(employeeFilter.toLowerCase()),
          );
        });
      }
    } else if (resource === "agents") {
      if (employeeFilter) {
        list = list.filter(
          (r) =>
            r.id === employeeFilter ||
            `${r.firstName ?? ""} ${r.lastName ?? ""}`
              .trim()
              .toLowerCase()
              .includes(employeeFilter.toLowerCase()),
        );
      }
    }
    return list;
  }, [rows, resource, branchFilter, employeeFilter]);

  if (resource === "agents" && !canManageTeam(user?.role))
    return (
      <PageHeader
        eyebrow="PEOPLE"
        title="Team"
        description="Only agency owners and branch admins can manage employees."
      />
    );
  return (
    <>
      <PageHeader
        eyebrow={labels[resource].eyebrow}
        title={labels[resource].title}
        description={
          resource === "agents" && user?.role === "BRANCH_ADMIN"
            ? "Manage employees in your assigned branch."
            : labels[resource].description
        }
      />
      <SectionHeader
        eyebrow={labels[resource].eyebrow}
        title={
          resource === "agencies"
            ? "All agencies"
            : resource === "branches"
              ? "All branches"
              : "All team members"
        }
        description={
          resource === "agents" && user?.role === "BRANCH_ADMIN"
            ? "Manage employees in your assigned branch."
            : labels[resource].description
        }
      />
      {error && (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      )}
      <DataTable
        mobileCards
        downloadInFilters={resource === "agents"}
        title={labels[resource].title}
        exportRows={(scope) => fetchAllPages(async (nextPage) => {
          const query = scope === "filtered" ? search : "";
          const status = scope === "filtered" ? statusFilter : "";
          if (resource === "agencies") return getAgenciesPage(nextPage, query, status, visibility) as Promise<{ data: Row[]; meta: { totalPages: number } }>;
          if (resource === "branches") return getBranchesPage(scopeAgencyId, nextPage, query, status, visibility) as Promise<{ data: Row[]; meta: { totalPages: number } }>;
          return getAgentsPage(scopeAgencyId, nextPage, query, status, scope === "filtered" ? branchFilter : "", visibility) as Promise<{ data: Row[]; meta: { totalPages: number } }>;
        })}
        selectionActions={(selectedRows, clearSelection) => can("delete") && (resource === "agencies" || resource === "branches" || resource === "agents") ? (
          <BulkDeleteRecordsButton
            rows={selectedRows}
            getName={(row) => String(row.name ?? `${row.firstName ?? ""} ${row.lastName ?? ""}`.trim())}
            onDelete={(row) => deleteManagementRecord(resource, row.id)}
            onComplete={() => { clearSelection(); void load(); }}
          />
        ) : null}
        data={displayedRows}
        rowKey={(row) => row.id}
        loading={loading}
        manualFiltering
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={
          resource === "agents" ? "Search team members" : `Search ${resource}`
        }
        filters={[
          { id: "visibility", label: "Records", value: visibility, onChange: setVisibility,
            options: [{ value: "active", label: "Active records" }, { value: "deleted", label: "Deleted records" }, { value: "all", label: "All records" }] },
          {
            id: "status",
            label: "Status",
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { value: "ACTIVE", label: "Active" },
              { value: "INACTIVE", label: "Inactive" },
            ],
          },
          ...(resource === "agents"
            ? [
                {
                  id: "branch",
                  label: "Branch",
                  allLabel: "All branches",
                  value: branchFilter,
                  onChange: setBranchFilter,
                  options: (agencyBranches.length ? agencyBranches : branchOptions).map(
                    (branch) => ({
                      value: branch.id,
                      label: branch.name,
                    }),
                  ),
                },
                {
                  id: "employee",
                  label: "Employee",
                  allLabel: "All employees",
                  value: employeeFilter,
                  onChange: setEmployeeFilter,
                  options: (agencyEmployees.length
                    ? agencyEmployees
                    : rows.map((r) => ({
                        id: r.id,
                        name:
                          `${r.firstName ?? ""} ${r.lastName ?? ""}`.trim() ||
                          r.id,
                      }))
                  ).map((emp) => ({
                    value: emp.id,
                    label: emp.name,
                  })),
                },
              ]
            : resource === "branches"
              ? [
                  {
                    id: "branch",
                    label: "Branch",
                    allLabel: "All branches",
                    value: branchFilter,
                    onChange: setBranchFilter,
                    options: rows.map((b) => ({
                      value: b.id,
                      label: String(b.name ?? b.id),
                    })),
                  },
                  {
                    id: "employee",
                    label: "Employee",
                    allLabel: "All employees",
                    value: employeeFilter,
                    onChange: setEmployeeFilter,
                    options: agencyEmployees.map((emp) => ({
                      value: emp.id,
                      label: emp.name,
                    })),
                  },
                ]
              : [
                  ...(agencyBranches.length
                    ? [
                        {
                          id: "branch",
                          label: "Branch",
                          allLabel: "All branches",
                          value: branchFilter,
                          onChange: setBranchFilter,
                          options: agencyBranches.map((b) => ({
                            value: b.id,
                            label: b.name,
                          })),
                        },
                      ]
                    : []),
                  ...(agencyEmployees.length
                    ? [
                        {
                          id: "employee",
                          label: "Employee",
                          allLabel: "All employees",
                          value: employeeFilter,
                          onChange: setEmployeeFilter,
                          options: agencyEmployees.map((e) => ({
                            value: e.id,
                            label: e.name,
                          })),
                        },
                      ]
                    : []),
                ]),
        ]}
        toolbarActions={
          <>
            {user?.role === "SUPER_ADMIN" && resource !== "agencies" && (
              <label>
                <Translate text="Agency" />
                <select
                  aria-label="Agency"
                  value={selectedAgencyId}
                  onChange={(event) => setSelectedAgencyId(event.target.value)}
                >
                  <option value="">Select agency</option>
                  {agencies.map((agency) => (
                    <option key={agency.id} value={agency.id}>
                      {agency.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {can("create") && (
              <Link
                prefetch={false}
                className="button button-primary"
                href={`/dashboard/${path}/new${scopeAgencyId ? `?agencyId=${encodeURIComponent(scopeAgencyId)}` : ""}`}
              >
                <Plus size={16} />
                {t(resource === "agents" ? "Add team member" : `Add ${singular}`)}
              </Link>
            )}
          </>
        }
        columns={[
          {
            id: "name",
            header: "Name",
            render: (row) => (
              row.deletedAt ? <span><strong>{String(row.name ?? `${row.firstName ?? ""} ${row.lastName ?? ""}`)}</strong><small> Deleted {new Date(String(row.deletedAt)).toLocaleDateString()}</small></span> :
              <Link
                prefetch={false}
                className="text-link"
                href={`/dashboard/${path}/${row.id}`}
              >
                <strong>
                  {String(
                    row.name ?? `${row.firstName ?? ""} ${row.lastName ?? ""}`,
                  )}
                </strong>
              </Link>
            ),
          },
          {
            id: "code",
            header: "Code / email",
            render: (row) => String(row.slug ?? row.code ?? row.email ?? "—"),
          },
          {
            id: "status",
            header: "Status",
            render: (row) => <Badge>{row.deletedAt ? "Deleted" : row.status}</Badge>,
          },
          ...(resource === "agents"
            ? [
                {
                  id: "role",
                  header: "Role",
                  render: (row: Row) => t(String(row.roleName ?? "Employee")),
                },
                {
                  id: "branch",
                  header: "Branch · Added by",
                  render: (row: Row) => (
                    <div className="record-ownership-cell">
                      {row.branchId ? (
                        <Link
                          prefetch={false}
                          className="text-link font-semibold text-xs text-slate-800"
                          style={{ fontWeight: 600 }}
                          href={`/dashboard/branches/${row.branchId}`}
                        >
                          {String(row.branchName ?? "—")}
                        </Link>
                      ) : (
                        <span className="record-ownership-branches" style={{ fontWeight: 600 }}>
                          {String(row.branchName ?? "—")}
                        </span>
                      )}
                      <small style={{ color: "var(--muted)", fontSize: "11px", display: "block" }}>
                        {t("Added by")} {String(row.addedBy ?? "System / Owner")}
                      </small>
                    </div>
                  ),
                },
              ]
            : []),
          ...(resource === "branches"
            ? [
                {
                  id: "admin",
                  header: "Branch admin",
                  render: (row: Row) => {
                    const admins = row.branchAdmins as
                      | { id: string; firstName: string; lastName: string }[]
                      | undefined;
                    return admins?.length ? (
                      admins
                        .map((admin) => `${admin.firstName} ${admin.lastName}`)
                        .join(", ")
                    ) : (
                      <span>
                        {t("Admin not assigned")}{" "}
                        {isAgencyOwner(user?.role) && (
                          <Link
                            prefetch={false}
                            className="text-link"
                            href={`/dashboard/team/new?agencyId=${encodeURIComponent(String(row.agencyId))}&branchId=${encodeURIComponent(row.id)}&role=BRANCH_ADMIN`}
                          >
                            {t("Appoint admin")}
                          </Link>
                        )}
                      </span>
                    );
                  },
                },
              ]
            : []),
          {
            id: "actions",
            header: "Actions",
            render: (row) => (
              <div className="table-actions">
                {row.deletedAt ? (can("delete") && <RestoreRecordButton deletedAt={String(row.deletedAt)} purgeAt={String(row.purgeAt ?? "")}
                  onRestore={async () => { await restoreManagementRecord(resource, row.id); await load(); }} />) : <ViewRecordLink href={`/dashboard/${path}/${row.id}`} />}
                {!row.deletedAt && can("update") && row.id !== user?.id && (
                  <EditRecordLink href={`/dashboard/${path}/${row.id}/edit`} />
                )}
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
