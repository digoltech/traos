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
import { Armchair, BusFront, Plus, Users } from "lucide-react";
import { EditRecordLink } from "../../ui/RecordPage";
import { Badge } from "../../ui/Badge";
import { PageHeader } from "../../ui/PageHeader";
import { SectionHeader } from "../../ui/SectionHeader";
import { useAuth } from "../auth/components/AuthProvider";
import { BusSeatLayoutModal } from "./BusSeatLayoutModal";
import { cn } from "../../lib/utils";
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

export function TransportPage({
  resource,
  initialTab,
  operatorId,
}: {
  resource: Resource;
  initialTab?: string;
  operatorId?: string;
}) {
  const pageSize = useTablePageSize();
  const { user } = useAuth();
  const { employees } = useAgencyBranchesAndEmployees();
  const [currentResource, setCurrentResource] = useState<Resource>(() => {
    if (initialTab === "drivers" || initialTab === "driver") return "drivers";
    if (initialTab === "buses" || initialTab === "bus") return "buses";
    return resource;
  });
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
  const [viewingSeatBus, setViewingSeatBus] = useState<Bus | null>(null);

  const handleSwitchResource = (target: Resource) => {
    setCurrentResource(target);
    setPage(1);
    setSearch("");
    setStatusFilter("");
    setBranchFilter("");
    setEmployeeFilter("");
    setBusTypeFilter("");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", target);
      window.history.replaceState(null, "", url.toString());
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result =
        currentResource === "buses"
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
          : currentResource === "drivers"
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
    currentResource,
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
    currentResource === "buses" ? "bus" : currentResource === "drivers" ? "driver" : "route";
  const can = (action: string) =>
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes(`${permissionBase}:${action}`));
  return (
    <>
      <PageHeader
        eyebrow={copy[currentResource][0]}
        title={copy[currentResource][1]}
        description={copy[currentResource][2]}
      />
      {(resource === "buses" || resource === "drivers") && (
        <div className="workspace-tabs" role="tablist" aria-label="Fleet sections">
          <button
            type="button"
            role="tab"
            aria-selected={currentResource === "buses"}
            onClick={() => handleSwitchResource("buses")}
          >
            <BusFront size={16} />
            <span><Translate text={"Buses"} /></span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={currentResource === "drivers"}
            onClick={() => handleSwitchResource("drivers")}
          >
            <Users size={16} />
            <span><Translate text={"Drivers"} /></span>
          </button>
        </div>
      )}
      <SectionHeader
        eyebrow={copy[currentResource][0]}
        title={
          currentResource === "buses"
            ? "All buses"
            : currentResource === "drivers"
              ? "All drivers"
              : "All routes"
        }
        description={copy[currentResource][2]}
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
        title={copy[currentResource][1]}
        exportRows={(scope) => fetchAllPages(async (nextPage) => {
          const params = {
            page: String(nextPage), limit: "100",
            search: scope === "filtered" ? search : "",
            visibility,
            status: scope === "filtered" ? statusFilter : "",
            branchId: scope === "filtered" ? branchFilter : "",
            employee: scope === "filtered" ? employeeFilter : "",
          };
          if (currentResource === "buses") return getBuses({ ...params, climate: scope === "filtered" ? busTypeFilter : "", operatorId }) as Promise<{ data: Row[]; meta: { totalPages: number } }>;
          if (currentResource === "drivers") return getDrivers(params) as Promise<{ data: Row[]; meta: { totalPages: number } }>;
          return getRoutes({ page: params.page, limit: params.limit, search: params.search, status: params.status, visibility, branchId: params.branchId, employee: params.employee }) as Promise<{ data: Row[]; meta: { totalPages: number } }>;
        })}
        deletionResource={can("delete") && visibility === "active" ? currentResource : undefined}
        onBulkDeleteComplete={() => void load()}
        data={rows}
        rowKey={(row) => row.id}
        loading={loading}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={`Search ${currentResource}`}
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
          ...(currentResource === "buses"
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
              href={`/dashboard/${currentResource}/new${currentResource === "buses" && operatorId ? `?operatorId=${encodeURIComponent(operatorId)}` : ""}`}
              className="button button-primary"
            >
              <Plus size={16} />
              <Translate
                text={
                  currentResource === "buses"
                    ? "Add bus"
                    : currentResource === "drivers"
                      ? "Add driver"
                      : "Add route"
                }
              />
            </Link>
          )
        }
        columns={[
          ...(currentResource === "buses"
            ? ["Bus", "Type / seats", "Branch · added by", "Operator"]
            : currentResource === "drivers"
              ? ["Driver", "Contact", "License", "Branch · added by", "Operator"]
              : ["Route · journey", "Used for", "Stops", "Branch · added by"]),
          "Status",
          "Actions",
        ].map((header) => ({
          id: header,
          header,
          sortable: header !== "Actions",
          sortValue: (row: Row) => {
            if (header === "Status") return row.status;
            if (currentResource === "buses") {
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
            if (currentResource === "drivers") {
              const driver = row as Driver;
              return (
                (
                  {
                    Driver: `${driver.firstName} ${driver.lastName}`,
                    Contact: `${driver.phone} ${driver.email ?? ""}`,
                    License: `${driver.licenseNumber} ${driver.licenseExpiryDate ?? ""}`,
                    Licence: `${driver.licenseNumber} ${driver.licenseExpiryDate ?? ""}`,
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
            {currentResource === "buses" ? (
              <>
                <td>
                  {row.deletedAt ? (
                    <strong>{(row as Bus).busNumber}</strong>
                  ) : (
                    <Link
                      className="text-link font-semibold"
                      href={`/dashboard/buses/${row.id}`}
                    >
                      {(row as Bus).busNumber}
                    </Link>
                  )}
                </td>
                <td>
                  <div className="bus-type-seats-cell">
                    <span
                      className={cn(
                        "bus-climate-pill",
                        (row as Bus).climate === "AC" ? "is-ac" : "is-non-ac",
                      )}
                    >
                      {(row as Bus).climate === "AC" ? "AC" : "Non-AC"}
                    </span>
                    <span className="bus-seats-count">
                      <Armchair size={13} className="text-slate-400 shrink-0" />
                      {(row as Bus).totalSeats} seats
                    </span>
                  </div>
                </td>
                <td>
                  <div className="record-ownership-cell">
                    <Link
                      className="text-link font-semibold text-xs text-slate-800"
                      href={`/dashboard/branches/${(row as Bus).branch?.id || (row as Bus).branchId || ""}`}
                      title={`View branch ${(row as Bus).branch?.name}`}
                    >
                      {(row as Bus).branchNames?.join(", ") ||
                        (row as Bus).branch?.name ||
                        "Main Branch"}
                    </Link>
                    <small>Added by {(row as Bus).addedBy || "Unknown"}</small>
                  </div>
                </td>
                <td>
                  <Link
                    className="text-link font-medium text-xs"
                    href={`/dashboard/operators/${encodeURIComponent((row as Bus).operator?.name ?? (row as Bus).operatorName ?? "Self")}`}
                    title={`View operator ${(row as Bus).operator?.name ?? (row as Bus).operatorName ?? "Self"}`}
                  >
                    {(row as Bus).operator?.name ?? (row as Bus).operatorName ?? "Self"}
                  </Link>
                </td>
              </>
            ) : currentResource === "drivers" ? (
              <>
                <td>
                  {row.deletedAt ? (
                    <strong>
                      {(row as Driver).firstName} {(row as Driver).lastName}
                    </strong>
                  ) : (
                    <Link
                      className="text-link font-semibold"
                      href={`/dashboard/drivers/${row.id}`}
                    >
                      {(row as Driver).firstName} {(row as Driver).lastName}
                    </Link>
                  )}
                </td>
                <td>
                  <div className="record-ownership-cell">
                    <span className="font-medium text-xs text-slate-800">
                      {(row as Driver).phone || (row as Driver).email || "—"}
                    </span>
                    {(row as Driver).phone && (row as Driver).email ? (
                      <small className="text-slate-500">
                        {(row as Driver).email}
                      </small>
                    ) : null}
                  </div>
                </td>
                <td>
                  <div className="record-ownership-cell">
                    <span className="font-medium text-xs text-slate-800">
                      {(row as Driver).licenseNumber || "—"}
                    </span>
                    {(row as Driver).licenseExpiryDate && (
                      <small className="text-slate-500">
                        Exp: {new Date((row as Driver).licenseExpiryDate!).toLocaleDateString()}
                      </small>
                    )}
                  </div>
                </td>
                <td>
                  <div className="record-ownership-cell">
                    <Link
                      className="text-link font-semibold text-xs text-slate-800"
                      href={`/dashboard/branches/${(row as Driver).branch?.id || (row as Driver).branchIds?.[0] || ""}`}
                      title={`View branch ${(row as Driver).branch?.name}`}
                    >
                      {(row as Driver).branchNames?.join(", ") ||
                        (row as Driver).branch?.name ||
                        "Main Branch"}
                    </Link>
                    <small>Added by {(row as Driver).addedBy || "Unknown"}</small>
                  </div>
                </td>
                <td>
                  <Link
                    className="text-link font-medium text-xs"
                    href={`/dashboard/operators/${encodeURIComponent((row as Driver).operator?.name ?? "Self")}`}
                    title={`View operator ${(row as Driver).operator?.name ?? "Self"}`}
                  >
                    {(row as Driver).operator?.name ?? "Self"}
                  </Link>
                </td>
              </>
            ) : (
              <>
                <td>
                  {row.deletedAt ? (
                    <strong>{(row as Route).name}</strong>
                  ) : (
                    <Link
                      className="text-link"
                      href={`/dashboard/routes/${row.id}`}
                    >
                      {(row as Route).name}
                    </Link>
                  )}
                  <div className="record-ownership-cell">
                    <small>
                      {(row as Route).code} · {(row as Route).source} →{" "}
                      {(row as Route).destination}
                    </small>
                  </div>
                </td>
                <td>
                  {(row as Route).type === "TOUR"
                    ? "Tour packages"
                    : "Normal trips"}
                </td>
                <td>{(row as Route)._count?.stops ?? 0}</td>
                <td>
                  <RecordOwnershipCell
                    agencyWide
                    addedBy={(row as Route).addedBy}
                  />
                </td>
              </>
            )}
            <td>
              <Badge>{row.deletedAt ? "Deleted" : row.status}</Badge>
            </td>
            <td className="data-table-actions-cell">
              {row.deletedAt && can("delete") ? (
                <RestoreRecordButton
                  deletedAt={row.deletedAt}
                  purgeAt={row.purgeAt}
                  onRestore={async () => {
                    await restoreTransportRecord(currentResource, row.id);
                    await load();
                  }}
                />
              ) : (
                <div className="flex items-center gap-1.5 justify-end">
                  {currentResource === "buses" && !row.deletedAt && (
                    <button
                      type="button"
                      className="button button-secondary button-sm"
                      style={{
                        padding: "3px 8px",
                        fontSize: "12px",
                        height: "28px",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                      }}
                      title="View seat layout"
                      aria-label={`View seats for ${(row as Bus).busNumber}`}
                      onClick={() => setViewingSeatBus(row as Bus)}
                    >
                      <Armchair size={13} />
                      <span>Seats</span>
                    </button>
                  )}
                  {can("update") && !row.deletedAt && (
                    <EditRecordLink
                      href={`/dashboard/${currentResource}/${row.id}/edit`}
                    />
                  )}
                </div>
              )}
            </td>
          </tr>
        )}
      />
      {viewingSeatBus && (
        <BusSeatLayoutModal
          bus={viewingSeatBus}
          onClose={() => setViewingSeatBus(null)}
        />
      )}
    </>
  );
}
