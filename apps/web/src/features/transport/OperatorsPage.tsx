"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, Pencil, Plus } from "lucide-react";
import { DataTable } from "../../ui/DataTable";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import { RestoreRecordButton } from "../../ui/RestoreRecordButton";
import { PageHeader } from "../../ui/PageHeader";
import { useAuth } from "../auth/components/AuthProvider";
import { getOperators, getBuses, getDrivers, getAgencies, restoreTransportRecord,
  type Bus as BusRecord, type Driver, type Operator } from "../auth/services/api-client";
import "../../styles/transport.css";
import "../../styles/record-ownership.css";

type FleetRow = {
  id: string;
  kind: "self" | "operator" | "bus" | "driver";
  name: string;
  operatorId: string | null;
  branchNames: string[];
  addedBy: string | null;
  busCount: number;
  driverCount: number;
  activeVehicles: number;
  seats: number;
  status: string;
  href?: string;
  editHref?: string;
  deletedAt?: string | null;
  purgeAt?: string | null;
  resource?: "operators" | "buses" | "drivers";
  recordId?: string;
};

export function OperatorsPage() {
  const { user } = useAuth();
  const [operators, setOperators] = useState<Operator[]>([]);
  const [buses, setBuses] = useState<BusRecord[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [agencies, setAgencies] = useState<{ id: string; name: string }[]>([]);
  const [agencyId, setAgencyId] = useState("");
  const [search, setSearch] = useState("");
  const [visibility, setVisibility] = useState("active");
  const [kind, setKind] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const canAddOperator = user?.role === "SUPER_ADMIN" || Boolean(user?.permissions.includes("bus:create"));
  const canAddBus = user?.role === "SUPER_ADMIN" || Boolean(user?.permissions.includes("bus:create"));
  const canAddDriver = user?.role === "SUPER_ADMIN" || Boolean(user?.permissions.includes("driver:create"));
  const agencyQuery = agencyId ? `?agencyId=${encodeURIComponent(agencyId)}` : "";

  useEffect(() => {
    if (user?.role !== "SUPER_ADMIN") return;
    getAgencies().then((rows) => setAgencies(rows as { id: string; name: string }[])).catch(() => setError("Unable to load agencies."));
  }, [user?.role]);

  useEffect(() => {
    let active = true;
    async function allPages<T>(load: (page: number) => Promise<{ data: T[]; meta: { totalPages: number } }>) {
      const rows: T[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const result = await load(page);
        rows.push(...result.data);
        totalPages = result.meta.totalPages;
        page += 1;
      } while (page <= totalPages && active);
      return rows;
    }
    setLoading(true);
    const params = { visibility, limit: "100", ...(agencyId ? { agencyId } : {}) };
    void Promise.all([
      allPages((page) => getOperators({ ...params, page: String(page) })),
      allPages((page) => getBuses({ ...params, page: String(page) })),
      allPages((page) => getDrivers({ ...params, page: String(page) })),
    ]).then(([operatorRows, busRows, driverRows]) => {
      if (active) { setOperators(operatorRows); setBuses(busRows); setDrivers(driverRows); setError(""); }
    }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load fleet records."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [visibility, agencyId]);

  const selfBuses = buses.filter((bus) => !bus.operatorId && !bus.deletedAt);
  const selfDrivers = drivers.filter((driver) => !driver.operatorId && !driver.deletedAt);
  const showSelf = visibility !== "deleted" && (user?.role !== "SUPER_ADMIN" || Boolean(agencyId));
  const operatorNames = new Map(operators.map((operator) => [operator.id, operator.name]));
  const selfBranches = [...new Set([...selfBuses.flatMap((bus) => bus.branchNames ?? []), ...selfDrivers.flatMap((driver) => driver.branchNames ?? [])])];
  const rows: FleetRow[] = [
    ...(showSelf ? [{ id: "self", kind: "self" as const, name: "Self", operatorId: null, branchNames: selfBranches, addedBy: null,
      busCount: selfBuses.length, driverCount: selfDrivers.length, activeVehicles: selfBuses.filter((bus) => bus.status === "ACTIVE").length,
      seats: selfBuses.reduce((sum, bus) => sum + bus.totalSeats, 0), status: "Own fleet",
      href: `/dashboard/operators/self${agencyQuery}` }] : []),
    ...operators.map((operator): FleetRow => ({ id: `operator-${operator.id}`, kind: "operator", name: operator.name, operatorId: operator.id,
      branchNames: [...new Set([...(operator.branchNames ?? []), ...buses.filter((bus) => bus.operatorId === operator.id).flatMap((bus) => bus.branchNames ?? []), ...drivers.filter((driver) => driver.operatorId === operator.id).flatMap((driver) => driver.branchNames ?? [])])], addedBy: operator.addedBy ?? null, busCount: operator._count?.buses ?? 0,
      driverCount: operator._count?.drivers ?? 0, activeVehicles: operator.activeVehicles ?? 0, seats: operator.totalSeats ?? 0,
      status: operator.deletedAt ? "Deleted" : "Operator", href: `/dashboard/operators/${encodeURIComponent(operator.id)}`,
      editHref: `/dashboard/operators/${encodeURIComponent(operator.id)}/edit`, deletedAt: operator.deletedAt, purgeAt: operator.purgeAt,
      resource: "operators", recordId: operator.id })),
    ...buses.map((bus): FleetRow => ({ id: `bus-${bus.id}`, kind: "bus", name: bus.busNumber, operatorId: bus.operatorId ?? null,
      branchNames: bus.branchNames ?? (bus.branch?.name ? [bus.branch.name] : []), addedBy: bus.addedBy ?? null,
      busCount: 1, driverCount: 0, activeVehicles: bus.status === "ACTIVE" ? 1 : 0, seats: bus.totalSeats,
      status: `${bus.status}${bus.operatorId ? ` · ${operatorNames.get(bus.operatorId) ?? bus.operatorName ?? "Operator"}` : " · Self"}`,
      href: `/dashboard/buses/${encodeURIComponent(bus.id)}`, editHref: `/dashboard/buses/${encodeURIComponent(bus.id)}/edit`,
      deletedAt: bus.deletedAt, purgeAt: bus.purgeAt, resource: "buses", recordId: bus.id })),
    ...drivers.map((driver): FleetRow => ({ id: `driver-${driver.id}`, kind: "driver", name: `${driver.firstName} ${driver.lastName}`.trim(), operatorId: driver.operatorId ?? null,
      branchNames: driver.branchNames ?? (driver.branch?.name ? [driver.branch.name] : []), addedBy: driver.addedBy ?? null,
      busCount: 0, driverCount: 1, activeVehicles: 0, seats: 0,
      status: `${driver.status}${driver.operatorId ? ` · ${operatorNames.get(driver.operatorId) ?? driver.operator?.name ?? "Operator"}` : " · Self"}`,
      href: `/dashboard/drivers/${encodeURIComponent(driver.id)}`, editHref: `/dashboard/drivers/${encodeURIComponent(driver.id)}/edit`,
      deletedAt: driver.deletedAt, purgeAt: driver.purgeAt, resource: "drivers", recordId: driver.id })),
  ];

  return <>
    <PageHeader eyebrow="FLEET" title="Operators" description="See operators, buses and drivers together, including your own fleet." />
    {error && <div className="state-message state-error" role="alert">{error}</div>}
    {user?.role === "SUPER_ADMIN" && <label className="operator-self-agency">Agency <select value={agencyId} onChange={(event) => setAgencyId(event.target.value)}><option value="">All agencies</option>{agencies.map((agency) => <option key={agency.id} value={agency.id}>{agency.name}</option>)}</select></label>}
    <DataTable mobileCards compactCards className="ownership-table operators-unified-table" title="Fleet records"
      data={rows} rowKey={(row) => row.id} rowClassName={(row) => row.kind === "self" ? "operator-self-row" : undefined}
      loading={loading} emptyMessage="No fleet records match these filters."
      searchValue={search} onSearchChange={setSearch} searchPlaceholder="Search operators, buses or drivers"
      searchText={(row) => `${row.name} ${row.status} ${row.branchNames.join(" ")} ${row.addedBy ?? ""}`}
      canSelectRow={(row) => row.kind !== "self"}
      toolbarActions={<>
        {canAddOperator && <Link className="button button-primary" href="/dashboard/operators/add"><Plus size={15} /> Add operator</Link>}
        {canAddBus && <Link className="button button-secondary" href={`/dashboard/buses/new${agencyQuery}`}><Plus size={15} /> Add bus</Link>}
        {canAddDriver && <Link className="button button-secondary" href={`/dashboard/drivers/new${agencyQuery}`}><Plus size={15} /> Add driver</Link>}
      </>}
      filters={[
        { id: "visibility", label: "Records", value: visibility, onChange: setVisibility,
          options: [{ value: "active", label: "Active records" }, { value: "deleted", label: "Deleted records" }, { value: "all", label: "All records" }] },
        { id: "kind", label: "Show", allLabel: "All fleet records", value: kind, onChange: setKind,
          options: [{ value: "operator", label: "Operators" }, { value: "bus", label: "Buses" }, { value: "driver", label: "Drivers" }],
          matches: (row, value) => !value || row.kind === value || (value === "operator" && row.kind === "self") },
        { id: "operator", label: "Operator", allLabel: "All operators", options: [
          ...(showSelf ? [{ value: "self", label: "Self" }] : []), ...operators.map((operator) => ({ value: operator.id, label: operator.name }))],
          matches: (row, value) => !value || (value === "self" ? !row.operatorId : row.operatorId === value) },
        { id: "branch", label: "Branch", allLabel: "All branches", options: [
          { value: "Agency-wide", label: "Agency-wide" },
          ...[...new Set(rows.flatMap((row) => row.branchNames))].sort().map((name) => ({ value: name, label: name }))],
          matches: (row, value) => !value || (value === "Agency-wide" ? row.branchNames.length === 0 : row.branchNames.includes(value)) },
        { id: "employee", label: "Added by", allLabel: "All employees", options: [...new Set(rows.map((row) => row.addedBy).filter((name): name is string => Boolean(name)))].sort().map((name) => ({ value: name, label: name })),
          matches: (row, value) => !value || row.addedBy === value },
      ]}
      columns={[
        { id: "name", header: "Record", render: (row) => <div className="operator-record-name"><strong>{row.href && !row.deletedAt ? <Link className="text-link" href={row.href}>{row.name}</Link> : row.name}</strong><small>{row.kind === "self" ? "Your agency fleet" : row.kind === "operator" ? "Operator" : row.kind === "bus" ? "Bus" : "Driver"}</small></div> },
        { id: "busCount", header: "Buses", render: (row) => row.busCount },
        { id: "driverCount", header: "Drivers", render: (row) => row.driverCount },
        { id: "status", header: "Status · active", render: (row) => <div className="operator-record-status"><span>{row.status}</span>{row.kind === "operator" || row.kind === "self" ? <small>{row.activeVehicles} active vehicles</small> : null}</div> },
        { id: "seats", header: "Seats", render: (row) => row.seats || "—" },
        { id: "ownership", header: "Branch · added by", render: (row) => row.kind === "self" ? <div className="record-ownership-cell"><span>{row.branchNames.length ? row.branchNames.join(" · ") : "Agency-wide"}</span><small>Managed by your agency</small></div> : <RecordOwnershipCell branchNames={row.branchNames} addedBy={row.addedBy} agencyWide /> },
        { id: "actions", header: "Actions", sortable: false, render: (row) => <div className="operator-row-actions">
          {row.deletedAt ?
            (row.resource && row.recordId && (user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:delete")) ? <RestoreRecordButton deletedAt={row.deletedAt} purgeAt={row.purgeAt} onRestore={async () => { await restoreTransportRecord(row.resource!, row.recordId!); window.location.reload(); }} /> : null) : <>
              {row.href && <Link className="button button-secondary record-edit-link" href={row.href}><Eye size={14} /> View</Link>}
              {row.editHref && (row.kind === "operator" ? user?.role === "SUPER_ADMIN" || user?.role === "AGENCY_ADMIN" : row.kind === "bus" ? user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:update") : user?.role === "SUPER_ADMIN" || user?.permissions.includes("driver:update")) && <Link className="button button-secondary record-edit-link" href={row.editHref}><Pencil size={14} /> Edit</Link>}
            </>}
        </div> },
      ]} />
  </>;
}
