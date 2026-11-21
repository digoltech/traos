"use client";
import { DataTable } from "../../ui/DataTable";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import "../../styles/record-ownership.css";
import { RestoreRecordButton } from "../../ui/RestoreRecordButton";
import { useAgencyBranchesAndEmployees } from "../../ui/useAgencyBranchesAndEmployees";
import { fetchAllPages } from "../../ui/fetch-all-pages";
import { useTablePageSize } from "../../ui/useTablePageSize";
import { localizeText } from "../../i18n/errors";
import { Translate } from "../../i18n/Translate";

import "../../styles/transport.css";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { EditRecordLink } from "../../ui/RecordPage";
import { Badge } from "../../ui/Badge";
import { PageHeader } from "../../ui/PageHeader";
import { SectionHeader } from "../../ui/SectionHeader";
import { useAuth } from "../auth/components/AuthProvider";
import {
  getBuses,
  getDrivers,
  getRoutes,
  type Branch,
  type Bus,
  type Driver,
  type Route,
  getBranches,
  getAgencies,
  restoreTransportRecord,
} from "../auth/services/api-client";

type Resource = "buses" | "drivers" | "routes";
type Row = Bus | Driver | Route;
const copy = {
  buses: [
    "FLEET",
    "Buses",
    "Keep the fleet available and assigned to the right branch.",
  ],
  drivers: [
    "FLEET",
    "Drivers",
    "Manage licensed drivers and their branch assignments.",
  ],
  routes: [
    "OPERATIONS",
    "Routes",
    "Maintain reusable journeys and their ordered stops.",
  ],
} as const;

export function TransportPage({ resource, operatorId }: { resource: Resource; operatorId?: string }) {
  const pageSize = useTablePageSize();
  const { user } = useAuth();
  const { employees } = useAgencyBranchesAndEmployees();
  const [rows, setRows] = useState<Row[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [visibility, setVisibility] = useState("active");
  const [branchFilter, setBranchFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [busTypeFilter, setBusTypeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result =
        resource === "buses"
          ? await getBuses({
              page: String(page),
              limit: String(pageSize),
              search,
              status: statusFilter,
              visibility,
              branchId: branchFilter,
              employee: employeeFilter,
              climate: busTypeFilter,
              operatorId,
            })
          : resource === "drivers"
            ? await getDrivers({
                page: String(page),
                limit: String(pageSize),
                search,
                status: statusFilter,
                visibility,
                branchId: branchFilter,
                employee: employeeFilter,
              })
            : await getRoutes({
                page: String(page),
                limit: String(pageSize),
                search,
                status: statusFilter,
                visibility,
                branchId: branchFilter,
                employee: employeeFilter,
              });
      setRows(result.data as Row[]);
      setPages(result.meta.totalPages);
      setTotal(result.meta.total);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to load records"),
      );
    } finally {
      setLoading(false);
    }
  }, [
    resource,
    page,
    pageSize,
    search,
    statusFilter,
    visibility,
    branchFilter,
    employeeFilter,
    busTypeFilter,
    operatorId,
  ]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [load]);
  useEffect(() => {
    const loadBranches = async () => {
      if (user?.agencyId) return getBranches(user.agencyId);
      if (user?.role === "SUPER_ADMIN") {
        const agencies = (await getAgencies()) as { id: string }[];
        const lists = await Promise.all(
          agencies.map((agency) => getBranches(agency.id)),
        );
        return lists.flat();
      }
      return [];
    };
    void loadBranches()
      .then((value) => setBranches(value as Branch[]))
      .catch(() => setBranches([]));
  }, [user?.agencyId, user?.role]);
  const permissionBase =
    resource === "buses" ? "bus" : resource === "drivers" ? "driver" : "route";
  const can = (action: string) =>
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes(`${permissionBase}:${action}`));
  return (
    <>
      <PageHeader
        eyebrow={copy[resource][0]}
        title={copy[resource][1]}
        description={copy[resource][2]}
      />
      <SectionHeader
        eyebrow={copy[resource][0]}
        title={
          resource === "buses"
            ? "All buses"
            : resource === "drivers"
              ? "All drivers"
              : "All routes"
        }
        description={copy[resource][2]}
      />
      {error && (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      )}
      <DataTable
        mobileCards
        compactCards
        className="ownership-table transport-ownership-table"
        title={copy[resource][1]}
        exportRows={(scope) => fetchAllPages(async (nextPage) => {
          const params = {
            page: String(nextPage), limit: "100",
            search: scope === "filtered" ? search : "",
            visibility,
            status: scope === "filtered" ? statusFilter : "",
            branchId: scope === "filtered" ? branchFilter : "",
            employee: scope === "filtered" ? employeeFilter : "",
          };
          if (resource === "buses") return getBuses({ ...params, climate: scope === "filtered" ? busTypeFilter : "", operatorId }) as Promise<{ data: Row[]; meta: { totalPages: number } }>;
          if (resource === "drivers") return getDrivers(params) as Promise<{ data: Row[]; meta: { totalPages: number } }>;
          return getRoutes({ page: params.page, limit: params.limit, search: params.search, status: params.status, visibility, branchId: params.branchId, employee: params.employee }) as Promise<{ data: Row[]; meta: { totalPages: number } }>;
        })}
        deletionResource={can("delete") && visibility === "active" ? resource : undefined}
        onBulkDeleteComplete={() => void load()}
        data={rows}
        rowKey={(row) => row.id}
        loading={loading}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={`Search ${resource}`}
        filters={[
          { id: "visibility", label: "Records", value: visibility, onChange: (value) => { setVisibility(value); setPage(1); },
            options: [{ value: "active", label: "Active records" }, { value: "deleted", label: "Deleted records" }, { value: "all", label: "All records" }] },
          {
            id: "branch",
            label: "Branch",
            allLabel: "All branches",
            value: branchFilter,
            onChange: (value) => {
              setBranchFilter(value);
              setPage(1);
            },
            options: branches.map((branch) => ({
              value: branch.id,
              label: branch.name,
            })),
          },
          {
            id: "employee",
            label: "Employee name",
            allLabel: "All employees",
            value: employeeFilter,
            onChange: (value) => {
              setEmployeeFilter(value);
              setPage(1);
            },
            options: employees.map((e) => ({ value: e.name, label: e.name })),
          },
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
          ...(resource === "buses"
            ? [
                {
                  id: "type",
                  label: "Type",
                  value: busTypeFilter,
                  onChange: setBusTypeFilter,
                  options: ["AC", "NON_AC"].map((value) => ({ value, label: value === "AC" ? "AC" : "Non-AC" })),
                },
              ]
            : []),
        ]}
        pagination={{
          page,
          pageSize,
          total,
          totalPages: pages,
          onPageChange: setPage,
        }}
        toolbarActions={
          can("create") && (
            <Link
              href={`/dashboard/${resource}/new${resource === "buses" && operatorId ? `?operatorId=${encodeURIComponent(operatorId)}` : ""}`}
              className="button button-primary"
            >
              <Plus size={16} />
              <Translate
                text={
                  resource === "buses"
                    ? "Add bus"
                    : resource === "drivers"
                      ? "Add driver"
                      : "Add route"
                }
              />
            </Link>
          )
        }
        columns={[
          ...(resource === "buses"
            ? ["Bus", "Type / seats", "Branch · added by", "Operator"]
            : resource === "drivers"
              ? ["Driver", "Contact · licence", "Branch · added by", "Operator"]
              : ["Route · journey", "Used for", "Stops", "Branch · added by"]),
          "Status",
          "Actions",
        ].map((header) => ({
          id: header,
          header,
          sortable: header !== "Actions",
          sortValue: (row: Row) => {
            if (header === "Status") return row.status;
            if (resource === "buses") {
              const bus = row as Bus;
              return (
                (
                  {
                    Bus: bus.busNumber,
                    "Type / seats": `${bus.climate === "AC" ? "AC" : "Non-AC"} ${bus.totalSeats}`,
                    "Branch · added by": `${(bus.branchNames ?? [bus.branch.name]).join(", ")} ${bus.addedBy ?? ""}`,
                    Operator: bus.operator?.name ?? "Self",
                  } as Record<string, string | number>
                )[header] ?? ""
              );
            }
            if (resource === "drivers") {
              const driver = row as Driver;
              return (
                (
                  {
                    Driver: `${driver.firstName} ${driver.lastName}`,
                    "Contact · licence": `${driver.phone} ${driver.licenseNumber}`,
                    "Branch · added by": `${(driver.branchNames ?? [driver.branch.name]).join(", ")} ${driver.addedBy ?? ""}`,
                    Operator: driver.operator?.name ?? "Self",
                  } as Record<string, string | number>
                )[header] ?? ""
              );
            }
            const route = row as Route;
            return (
              (
                {
                  "Route · journey": `${route.name} ${route.code} ${route.source} ${route.destination}`,
                  "Used for": route.type === "TOUR" ? "Tour packages" : "Normal trips",
                  Stops: route._count?.stops ?? 0,
                  "Branch · added by": `Agency-wide ${route.addedBy ?? ""}`,
                } as Record<string, string | number>
              )[header] ?? ""
            );
          },
        }))}
        renderRow={(row, selectionCell) => (
          <tr key={row.id}>
            {selectionCell}
            {resource === "buses" ? (
              <>
                <td>
                  {row.deletedAt ? <strong>{(row as Bus).busNumber}</strong> : <Link
                    className="text-link"
                    href={`/dashboard/buses/${row.id}`}
                  >
                    {(row as Bus).busNumber}
                  </Link>}
                </td>
                <td><div className="bus-type-seats"><strong>{(row as Bus).climate === "AC" ? "AC" : "Non-AC"}</strong><small>{(row as Bus).totalSeats} seats</small></div></td>
                <td><RecordOwnershipCell branchNames={(row as Bus).branchNames ?? [(row as Bus).branch.name]} addedBy={(row as Bus).addedBy} /></td>
                <td>{(row as Bus).operator?.name ?? "Self"}</td>
              </>
            ) : resource === "drivers" ? (
              <>
                <td>
                  {row.deletedAt ? <strong>{(row as Driver).firstName} {(row as Driver).lastName}</strong> : <Link
                    className="text-link"
                    href={`/dashboard/drivers/${row.id}`}
                  >
                    {(row as Driver).firstName} {(row as Driver).lastName}
                  </Link>}
                </td>
                <td><div className="record-ownership-cell"><span>{(row as Driver).phone}</span><small>{(row as Driver).licenseNumber}</small></div></td>
                <td><RecordOwnershipCell branchNames={(row as Driver).branchNames ?? [(row as Driver).branch.name]} addedBy={(row as Driver).addedBy} /></td>
                <td>{(row as Driver).operator?.name ?? "Self"}</td>
              </>
            ) : (
              <>
                <td>
                  {row.deletedAt ? <strong>{(row as Route).name}</strong> : <Link
                    className="text-link"
                    href={`/dashboard/routes/${row.id}`}
                  >
                    {(row as Route).name}
                  </Link>}<div className="record-ownership-cell"><small>{(row as Route).code} · {(row as Route).source} → {(row as Route).destination}</small></div>
                </td>
                <td>{(row as Route).type === "TOUR" ? "Tour packages" : "Normal trips"}</td>
                <td>{(row as Route)._count?.stops ?? 0}</td>
                <td><RecordOwnershipCell agencyWide addedBy={(row as Route).addedBy} /></td>
              </>
            )}
            <td>
              <Badge>{row.deletedAt ? "Deleted" : row.status}</Badge>
            </td>
            <td className="data-table-actions-cell">
              {row.deletedAt && can("delete") ? <RestoreRecordButton deletedAt={row.deletedAt} purgeAt={row.purgeAt}
                onRestore={async () => { await restoreTransportRecord(resource, row.id); await load(); }} /> : can("update") && !row.deletedAt ? (
                <EditRecordLink
                  href={`/dashboard/${resource}/${row.id}/edit`}
                />
              ) : (
                "—"
              )}
            </td>
          </tr>
        )}
      />
    </>
  );
}
