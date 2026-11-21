"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import Image from "next/image";
import {
  Activity,
  Armchair,
  ArrowUpRight,
  Ban,
  BarChart3,
  BusFront,
  CalendarClock,
  Camera,
  Compass,
  Info,
  Plus,
  Power,
  Route as RouteIcon,
  Users,
  X,
} from "lucide-react";
import {
  getBusById,
  busPhotoUrl,
  getOperator,
  getBuses,
  getDrivers,
  getTrips,
  getSeatLayout,
  deactivateBusById,
  deactivateDriverById,
  type Bus,
  type BusMapData,
  type Operator,
  type Driver,
  type Trip,
} from "../auth/services/api-client";
import { SeatMap, SeatGlyph } from "./SeatMap";
import { useAuth } from "../auth/components/AuthProvider";
import { useFormattingLocale } from "../../i18n/format-client";
import { useTranslations } from "../../i18n/LocaleProvider";
import {
  RecordPage,
  RecordFields,
  RecordSection,
  EditRecordLink,
} from "../../ui/RecordPage";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { RecordSkeleton, SkeletonCards } from "../../ui/Skeleton";
import { useConfirmation } from "../../ui/ConfirmationModal";
import "../../styles/fleet-profiles.css";
import { DeleteRecordButton } from "../../ui/DeleteRecordButton";
import { DeactivateRecordModal } from "../management/DeactivateRecordModal";
import { DataTable } from "../../ui/DataTable";
import { ViewRecordLink } from "../../ui/RecordPage";
import { fetchAllPages } from "../../ui/fetch-all-pages";

export function OperatorProfile({ name }: { name: string }) {
  const t = useTranslations();
  const locale = useFormattingLocale();
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const isSelf = name.toLowerCase() === "self";
  const agencyIdParam = searchParams?.get("agencyId") || "";
  const targetAgencyId = agencyIdParam || (user?.role !== "SUPER_ADMIN" ? user?.agencyId : "");

  const [operator, setOperator] = useState<Operator | null>(null);
  const [buses, setBuses] = useState<Bus[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [activeTab, setActiveTab] = useState<"buses" | "drivers" | "stats" | "updates">("buses");
  const [linkedTrips, setLinkedTrips] = useState<Trip[]>([]);
  const [quickView, setQuickView] = useState<{ kind: "bus" | "driver"; id: string } | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deactivateModalOpen, setDeactivateModalOpen] = useState(false);
  const confirm = useConfirmation();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (isSelf) {
          const fetchAgencyId = agencyIdParam || (user?.role !== "SUPER_ADMIN" ? user?.agencyId : undefined);
          const busList = await fetchAllPages((page) =>
            getBuses({ limit: "100", page: String(page), operatorId: "self", ...(fetchAgencyId ? { agencyId: fetchAgencyId } : {}) }),
          );

          if (active) setBuses(busList);

          const tripResults = await Promise.all(
            busList.map((bus) => fetchAllPages((page) => getTrips({ busId: bus.id, limit: "100", page: String(page) }))),
          );
          const trips = tripResults.flat();
          const tripById = new Map(trips.map((trip) => [trip.id, trip]));
          const uniqueTrips = Array.from(tripById.values());
          const matchedDrivers = await fetchAllPages((page) =>
            getDrivers({ limit: "100", page: String(page), operatorId: "self", ...(fetchAgencyId ? { agencyId: fetchAgencyId } : {}) }),
          );

          if (active) {
            setDrivers(matchedDrivers);
            setLinkedTrips(uniqueTrips);
          }
        } else {
          const operatorRecord = await getOperator(name);
          if (active) setOperator(operatorRecord);
          const busList = await fetchAllPages((page) =>
            getBuses({ limit: "100", page: String(page), operatorId: name }),
          );

          if (active) setBuses(busList);

          const tripResults = await Promise.all(
            busList.map((bus) => fetchAllPages((page) => getTrips({ busId: bus.id, limit: "100", page: String(page) }))),
          );
          const trips = tripResults.flat();
          const tripById = new Map(trips.map((trip) => [trip.id, trip]));
          const uniqueTrips = Array.from(tripById.values());
          const matchedDrivers = await fetchAllPages((page) =>
            getDrivers({ limit: "100", page: String(page), operatorId: name, agencyId: operatorRecord.agencyId }),
          );

          if (active) {
            setDrivers(matchedDrivers);
            setLinkedTrips(uniqueTrips);
          }
        }
      } catch (cause) {
        if (active)
          setError(
            cause instanceof Error ? cause.message : "Unable to load operator details",
          );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [name, isSelf, agencyIdParam, user?.agencyId, user?.role]);

  useEffect(() => {
    if (!quickView) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setQuickView(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [quickView]);

  const operatorName = isSelf ? "Self" : (operator?.name ?? "Operator");

  const activeBuses = buses.filter((bus) => bus.status === "ACTIVE");
  const totalSeats = buses.reduce((sum, bus) => sum + bus.totalSeats, 0);
  const distinctBranches = Array.from(
    new Set(
      [
        ...buses.map((bus) => bus.branch?.name),
        ...drivers.map((driver) => driver.branch?.name),
      ].filter((branchName): branchName is string => Boolean(branchName)),
    ),
  );

  async function deactivateFleetRecord(kind: "bus" | "driver", id: string) {
    const bus = buses.find((row) => row.id === id);
    const driver = drivers.find((row) => row.id === id);
    const recordName = kind === "bus" ? bus?.busNumber : `${driver?.firstName ?? ""} ${driver?.lastName ?? ""}`.trim();
    if (!recordName || savingId) return;
    const associations = kind === "bus"
      ? linkedTrips.filter((trip) => trip.bus?.id === id)
      : linkedTrips.filter((trip) => trip.driver?.id === id);
    const bookingCount = associations.reduce((sum, trip) => sum + (trip._count?.bookings ?? 0), 0);
    const linkedDescription = associations.length
      ? associations.map((trip) => `${trip.tripCode} (${trip._count?.bookings ?? 0} bookings)`).join(", ")
      : "no trips or bookings";
    const confirmed = await confirm({
      title: `Deactivate ${kind}?`,
      description: `${recordName} is linked to ${associations.length} trip(s) and ${bookingCount} booking(s). Linked trips: ${linkedDescription}. Deactivation does not delete these records. Continue?`,
      confirmLabel: "Deactivate",
      destructive: true,
    });
    if (!confirmed) return;
    setSavingId(id);
    setError("");
    try {
      if (kind === "bus") {
        await deactivateBusById(id);
        setBuses((rows) => rows.map((row) => row.id === id ? { ...row, status: "INACTIVE" } : row));
      } else {
        await deactivateDriverById(id);
        setDrivers((rows) => rows.map((row) => row.id === id ? { ...row, status: "INACTIVE" } : row));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Unable to deactivate ${kind}`);
    } finally {
      setSavingId(null);
    }
  }

  async function deactivateOperatorFleet() {
    setSavingId(name);
    setError("");
    try {
      const activeBuses = buses.filter((bus) => bus.status === "ACTIVE");
      const activeDrivers = drivers.filter((driver) => driver.status === "ACTIVE");
      await Promise.all([
        ...activeBuses.map((bus) => deactivateBusById(bus.id)),
        ...activeDrivers.map((driver) => deactivateDriverById(driver.id)),
      ]);
      setBuses((rows) => rows.map((bus) => ({ ...bus, status: "INACTIVE" })));
      setDrivers((rows) => rows.map((driver) => ({ ...driver, status: "INACTIVE" })));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to deactivate operator fleet");
      throw cause;
    } finally {
      setSavingId(null);
    }
  }

  const updatedRecords = [
    ...buses.map((record) => ({ id: record.id, kind: "Bus", name: record.busNumber, updatedAt: record.updatedAt, href: `/dashboard/buses/${record.id}` })),
    ...drivers.map((record) => ({ id: record.id, kind: "Driver", name: `${record.firstName} ${record.lastName}`, updatedAt: record.updatedAt, href: `/dashboard/drivers/${record.id}` })),
  ].filter((record) => record.updatedAt).sort((a, b) => Date.parse(b.updatedAt!) - Date.parse(a.updatedAt!));

  return (
    <>
    <RecordPage
      title={operatorName}
      description={isSelf ? "Buses and drivers managed directly by your agency." : "Operator profile, fleet vehicles, and drivers"}
      eyebrow={isSelf ? "Own Fleet" : "Fleet Operator"}
      backHref="/dashboard/operators"
      actions={
        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          {(user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:create")) && (
            <Link
              href={isSelf ? `/dashboard/buses/new?operatorId=self${targetAgencyId ? `&agencyId=${encodeURIComponent(targetAgencyId)}` : ""}` : `/dashboard/buses/new?operatorId=${encodeURIComponent(name)}`}
              className="button button-primary"
            >
              <Plus size={16} /> Add bus
            </Link>
          )}
          {(user?.role === "SUPER_ADMIN" || user?.permissions.includes("driver:create")) && (
            <Link
              href={isSelf ? `/dashboard/drivers/new?operatorId=self${targetAgencyId ? `&agencyId=${encodeURIComponent(targetAgencyId)}` : ""}` : `/dashboard/drivers/new?operatorId=${encodeURIComponent(name)}&agencyId=${encodeURIComponent(operator?.agencyId ?? "")}`}
              className="button button-secondary"
            >
              <Plus size={16} /> Add driver
            </Link>
          )}
          {!isSelf && (user?.role === "SUPER_ADMIN" || user?.role === "AGENCY_ADMIN") && (
            <EditRecordLink href={`/dashboard/operators/${encodeURIComponent(name)}/edit`} label="Edit" />
          )}
          {!isSelf && !loading && (user?.role === "SUPER_ADMIN" || user?.role === "AGENCY_ADMIN") && (
            <Button
              type="button"
              variant="secondary"
              className="record-deactivate-btn"
              disabled={savingId !== null}
              onClick={() => setDeactivateModalOpen(true)}
            >
              <Ban size={15} />
              {t("Deactivate")}
            </Button>
          )}
          {!isSelf && !loading &&
            (user?.role === "SUPER_ADMIN" || user?.role === "AGENCY_ADMIN") && (
              <DeleteRecordButton
                resource="operators"
                id={name}
                returnHref="/dashboard/operators"
              />
            )}
        </div>
      }
      summary={
        !loading
          ? [
              { label: "Total fleet", value: `${buses.length} buses` },
              { label: "Active fleet", value: `${activeBuses.length} active` },
              { label: "Total capacity", value: `${totalSeats} seats` },
              { label: "Assigned drivers", value: `${drivers.length} drivers` },
              { label: "Branches", value: distinctBranches.length },
            ]
          : undefined
      }
    >
      {error && (
        <div className="state-message state-error" role="alert">
          {t(error)}
        </div>
      )}

      {loading ? (
        <SkeletonCards count={3} />
      ) : (
        <>
          {!isSelf && (
            <RecordSection title="Contact and business details">
              <dl className="operator-contact-grid">
                <div><dt>Contact person</dt><dd>{operator?.contactPerson || "Not provided"}</dd></div>
                <div><dt>Primary phone</dt><dd>{operator?.contactPhone ? <a href={`tel:${operator.contactPhone}`}>{operator.contactPhone}</a> : "Not provided"}</dd></div>
                <div><dt>Alternate phone</dt><dd>{operator?.alternatePhone ? <a href={`tel:${operator.alternatePhone}`}>{operator.alternatePhone}</a> : "Not provided"}</dd></div>
                <div><dt>Email</dt><dd>{operator?.email ? <a href={`mailto:${operator.email}`}>{operator.email}</a> : "Not provided"}</dd></div>
                <div><dt>GSTIN</dt><dd>{operator?.gstin || "Not provided"}</dd></div>
                <div><dt>PAN</dt><dd>{operator?.pan || "Not provided"}</dd></div>
                <div><dt>Website</dt><dd>{operator?.website && /^https?:\/\//i.test(operator.website) ? <a href={operator.website} target="_blank" rel="noreferrer">{operator.website}</a> : operator?.website || "Not provided"}</dd></div>
                <div className="operator-contact-wide"><dt>Registered or billing address</dt><dd>{operator?.address || "Not provided"}</dd></div>
                {operator?.notes && <div className="operator-contact-wide"><dt>Internal notes</dt><dd>{operator.notes}</dd></div>}
              </dl>
            </RecordSection>
          )}
          <div className="workspace-tabs" role="tablist" aria-label="Operator sections" style={{ marginBottom: "20px" }}>
            <button type="button" role="tab" aria-selected={activeTab === "buses"} onClick={() => setActiveTab("buses")}><BusFront size={16} /> {isSelf ? "Buses" : "Approved buses"} ({buses.length})</button>
            <button type="button" role="tab" aria-selected={activeTab === "drivers"} onClick={() => setActiveTab("drivers")}><Users size={16} /> Drivers ({drivers.length})</button>
            <button type="button" role="tab" aria-selected={activeTab === "stats"} onClick={() => setActiveTab("stats")}><Activity size={16} /> Stats</button>
            <button type="button" role="tab" aria-selected={activeTab === "updates"} onClick={() => setActiveTab("updates")}><CalendarClock size={16} /> Recent updates</button>
          </div>

          {activeTab === "buses" && (
            <div className="operator-fleet-table">
              <DataTable
                mobileCards title={isSelf ? "Own fleet buses" : "Operator buses"} data={buses} rowKey={(row) => row.id} loading={loading}
                emptyMessage={isSelf ? "No buses registered under your own fleet." : "No buses registered under this operator."}
                searchPlaceholder="Search bus number, registration or branch"
                searchText={(row) => `${row.busNumber} ${row.registrationNumber ?? ""} ${row.branch.name} ${row.busType} ${row.addedBy ?? ""}`}
                filters={[
                  {
                    id: "branch",
                    label: "Branch",
                    allLabel: "All branches",
                    options: Array.from(new Set(buses.map((b) => b.branch?.name).filter(Boolean))).sort().map((b) => ({ value: b, label: b })),
                    matches: (b, val) => !val || b.branch?.name === val,
                  },
                  {
                    id: "employee",
                    label: "Employee name",
                    allLabel: "All employees",
                    options: Array.from(new Set(buses.map((b) => b.addedBy).filter((x): x is string => Boolean(x)))).sort().map((e) => ({ value: e, label: e })),
                    matches: (b, val) => !val || (b.addedBy?.toLowerCase().includes(val.toLowerCase()) ?? false),
                  },
                ]}
                columns={[
                  { id: "bus", header: "Bus ID / Number", render: (bus) => <button type="button" className="text-link" onClick={() => setQuickView({ kind: "bus", id: bus.id })}>{bus.busNumber}</button> },
                  { id: "registration", header: "Registration", render: (bus) => bus.registrationNumber || "—" },
                  { id: "type", header: "Type", render: (bus) => bus.busType.replaceAll("_", " ") },
                  { id: "seats", header: "Seats", render: (bus) => bus.totalSeats },
                  { id: "branch", header: "Branch", render: (bus) => bus.branch.name },
                  { id: "status", header: "Status", render: (bus) => <Badge className={bus.status === "ACTIVE" ? "badge-success" : "badge-neutral"}>{t(bus.status)}</Badge> },
                  { id: "actions", header: "Actions", sortable: false, render: (bus) => <div className="table-actions"><ViewRecordLink href={`/dashboard/buses/${bus.id}`} />{bus.status === "ACTIVE" && (user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:update")) && <button type="button" className="button button-secondary record-edit-link" disabled={savingId === bus.id} onClick={() => void deactivateFleetRecord("bus", bus.id)}><Power size={15} /> Deactivate</button>}</div> },
                ]}
              />
            </div>
          )}

          {activeTab === "drivers" && (
            <div className="operator-fleet-table">
              <DataTable
                mobileCards title={isSelf ? "Own fleet drivers" : "Operator drivers"} data={drivers} rowKey={(row) => row.id} loading={loading}
                emptyMessage={isSelf ? "No drivers are assigned to your own fleet." : "No drivers are assigned to this operator."}
                searchPlaceholder="Search driver, licence, phone or branch"
                searchText={(row) => `${row.firstName} ${row.lastName} ${row.licenseNumber} ${row.phone} ${row.branch.name} ${row.addedBy ?? ""}`}
                filters={[
                  {
                    id: "branch",
                    label: "Branch",
                    allLabel: "All branches",
                    options: Array.from(new Set(drivers.map((d) => d.branch?.name).filter(Boolean))).sort().map((b) => ({ value: b, label: b })),
                    matches: (d, val) => !val || d.branch?.name === val,
                  },
                  {
                    id: "employee",
                    label: "Employee name",
                    allLabel: "All employees",
                    options: Array.from(new Set(drivers.map((d) => d.addedBy).filter((x): x is string => Boolean(x)))).sort().map((e) => ({ value: e, label: e })),
                    matches: (d, val) => !val || (d.addedBy?.toLowerCase().includes(val.toLowerCase()) ?? false),
                  },
                ]}
                columns={[
                  { id: "driver", header: "Driver", render: (driver) => <button type="button" className="text-link" onClick={() => setQuickView({ kind: "driver", id: driver.id })}>{driver.firstName} {driver.lastName}</button> },
                  { id: "license", header: "Licence", render: (driver) => driver.licenseNumber || "—" },
                  { id: "phone", header: "Phone", render: (driver) => driver.phone },
                  { id: "branch", header: "Branch", render: (driver) => driver.branch.name },
                  { id: "trips", header: "Linked trips", render: (driver) => linkedTrips.filter((trip) => trip.driver?.id === driver.id).length },
                  { id: "status", header: "Status", render: (driver) => <Badge className={driver.status === "ACTIVE" ? "badge-success" : "badge-neutral"}>{t(driver.status)}</Badge> },
                  { id: "actions", header: "Actions", sortable: false, render: (driver) => <div className="table-actions"><ViewRecordLink href={`/dashboard/drivers/${driver.id}`} />{driver.status === "ACTIVE" && (user?.role === "SUPER_ADMIN" || user?.permissions.includes("driver:update")) && <button type="button" className="button button-secondary record-edit-link" disabled={savingId === driver.id} onClick={() => void deactivateFleetRecord("driver", driver.id)}><Power size={15} /> Deactivate</button>}</div> },
                ]}
              />
            </div>
          )}

          {activeTab === "stats" && (
            <RecordSection title={isSelf ? "Fleet statistics" : "Operator statistics"} description={isSelf ? "Fleet, capacity and assignment overview for your agency." : "Fleet, capacity and assignment overview for this operator."}>
              <div className="operator-stats-grid">
                {[
                  { label: "Total buses", value: buses.length, color: "#2563eb" },
                  { label: "Active buses", value: activeBuses.length, color: "#059669" },
                  { label: "Drivers", value: drivers.length, color: "#7c3aed" },
                  { label: "Fleet capacity", value: `${totalSeats} seats`, color: "#d97706" },
                  { label: "Trips operated", value: linkedTrips.length, color: "#c62828" },
                  { label: "Upcoming trips", value: linkedTrips.filter((trip) => trip.status === "SCHEDULED").length, color: "#0891b2" },
                ].map((metric) => { const numericValue = Number(String(metric.value).replace(/[^\d.]/g, "")) || 0; return <div className="operator-stat-card" key={metric.label}><span>{metric.label}</span><strong>{metric.value}</strong><div className="operator-stat-track"><span style={{ width: `${Math.min(100, Math.max(4, numericValue / Math.max(1, buses.length, linkedTrips.length, drivers.length) * 100))}%`, background: metric.color }} /></div></div>; })}
              </div>
              <div className="operator-stats-panels">
                <div className="operator-stat-panel"><h3>Bus status</h3>{["ACTIVE", "INACTIVE"].map((status) => { const count = buses.filter((bus) => bus.status === status).length; return <div className="operator-stat-row" key={status}><span>{t(status)}</span><div className="operator-stat-track"><span style={{ width: `${buses.length ? count / buses.length * 100 : 0}%` }} /></div><strong>{count}</strong></div>; })}</div>
                <div className="operator-stat-panel"><h3>Fleet composition</h3>{Array.from(new Set(buses.map((bus) => bus.busType))).map((type) => { const count = buses.filter((bus) => bus.busType === type).length; return <div className="operator-stat-row" key={type}><span>{type.replaceAll("_", " ")}</span><div className="operator-stat-track"><span style={{ width: `${buses.length ? count / buses.length * 100 : 0}%` }} /></div><strong>{count}</strong></div>; })}{!buses.length && <p>No fleet data yet.</p>}</div>
              </div>
            </RecordSection>
          )}

          {activeTab === "updates" && (
            <RecordSection title="Recent updates" description={isSelf ? "Most recently updated buses and drivers in your own fleet." : "Most recently updated buses and drivers associated with this operator."}>
              <DataTable mobileCards title={isSelf ? "Recent fleet updates" : "Recent operator updates"} data={updatedRecords} rowKey={(row) => `${row.kind}-${row.id}`} loading={loading} emptyMessage={isSelf ? "No update timestamps are available for your fleet yet." : "No update timestamps are available for this operator's fleet yet."} searchText={(row) => `${row.kind} ${row.name}`} searchPlaceholder="Search updated records" columns={[
                { id: "record", header: "Record", render: (row) => <span>{row.kind}: <strong>{row.name}</strong></span> },
                { id: "updated", header: "Last updated", sortValue: (row) => row.updatedAt ?? "", render: (row) => new Date(row.updatedAt!).toLocaleString(locale) },
                { id: "actions", header: "Actions", sortable: false, render: (row) => <ViewRecordLink href={row.href} /> },
              ]} />
            </RecordSection>
          )}

          {quickView && (() => {
            const bus = quickView.kind === "bus" ? buses.find((row) => row.id === quickView.id) : undefined;
            const driver = quickView.kind === "driver" ? drivers.find((row) => row.id === quickView.id) : undefined;
            if (!bus && !driver) return null;
            const title = bus?.busNumber ?? `${driver?.firstName} ${driver?.lastName}`;
            const viewHref = bus ? `/dashboard/buses/${bus.id}` : `/dashboard/drivers/${driver!.id}`;
            return <div className="operator-quickview-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setQuickView(null); }}><section className="operator-quickview" role="dialog" aria-modal="true" aria-labelledby="operator-quickview-title"><button type="button" className="operator-quickview-close" aria-label="Close" onClick={() => setQuickView(null)}><X size={18} /></button><h2 id="operator-quickview-title">{title}</h2><div className="operator-quickview-fields">{bus ? <><span>Registration</span><strong>{bus.registrationNumber || "—"}</strong><span>Type</span><strong>{bus.busType.replaceAll("_", " ")}</strong><span>Capacity</span><strong>{bus.totalSeats} seats</strong><span>Branch</span><strong>{bus.branch.name}</strong><span>Status</span><strong>{t(bus.status)}</strong></> : <><span>Licence</span><strong>{driver!.licenseNumber || "—"}</strong><span>Phone</span><strong>{driver!.phone}</strong><span>Branch</span><strong>{driver!.branch.name}</strong><span>Linked trips</span><strong>{linkedTrips.filter((trip) => trip.driver?.id === driver!.id).length}</strong><span>Status</span><strong>{t(driver!.status)}</strong></>}</div><div className="operator-quickview-actions"><button type="button" className="button button-secondary" onClick={() => setQuickView(null)}>Close</button><Link className="button button-primary" href={viewHref} prefetch={false}>View all <ArrowUpRight size={15} /></Link></div></section></div>;
          })()}
        </>
      )}
    </RecordPage>
    {deactivateModalOpen && !isSelf && (
      <DeactivateRecordModal
        open={deactivateModalOpen}
        resource="operators"
        id={name}
        recordName={operatorName}
        onClose={() => setDeactivateModalOpen(false)}
        onConfirm={deactivateOperatorFleet}
      />
    )}
    </>
  );
}
const VALID_BUS_TABS = ["info", "seat-layout", "images", "journeys", "stats"] as const;
type BusTabKey = (typeof VALID_BUS_TABS)[number];

function getSeatGridName(index: number, columns: number) {
  const row = String.fromCharCode(65 + Math.floor(index / columns));
  const col = (index % columns) + 1;
  return `${row}${col}`;
}

export function BusProfile({ id }: { id: string }) {
  const t = useTranslations();
  const locale = useFormattingLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const confirm = useConfirmation();

  // Tab state synced with URL search params
  const tabParam = searchParams.get("tab") as BusTabKey | null;
  const initialTab: BusTabKey = tabParam && VALID_BUS_TABS.includes(tabParam) ? tabParam : "info";
  const [tab, setTab] = useState<BusTabKey>(initialTab);

  useEffect(() => {
    const currentParam = searchParams.get("tab") as BusTabKey | null;
    if (currentParam && VALID_BUS_TABS.includes(currentParam) && currentParam !== tab) {
      setTab(currentParam);
    }
  }, [searchParams, tab]);

  function handleTabChange(nextTab: BusTabKey) {
    setTab(nextTab);
    const params = new URLSearchParams(window.location.search);
    params.set("tab", nextTab);
    router.replace(`?${params.toString()}`, { scroll: false });
  }

  const [bus, setBus] = useState<Bus | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [seatLayout, setSeatLayout] = useState<{
    rows: number;
    columns: number;
    mapData?: BusMapData;
    disabledSeats: string[];
    seatDetails?: Record<string, { type: string; restriction: string }>;
  } | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const canEdit =
    user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:update");
  const canDelete =
    user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:delete");

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      getBusById(id),
      getTrips({ busId: id, limit: "100" }),
      getSeatLayout(id),
    ]).then(([vehicle, journeys, layout]) => {
      if (!active) return;
      if (vehicle.status === "fulfilled") setBus(vehicle.value);
      else
        setError(
          vehicle.reason instanceof Error
            ? vehicle.reason.message
            : "Unable to load bus",
        );

      if (journeys.status === "fulfilled") setTrips(journeys.value.data);
      else
        setError(
          journeys.reason instanceof Error
            ? journeys.reason.message
            : "Unable to load trips",
        );

      if (layout.status === "fulfilled") {
        setSeatLayout(layout.value);
      } else {
        setSeatLayout(null);
      }

      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [id]);

  async function deactivate() {
    if (
      !bus ||
      !(await confirm({
        title: "Deactivate bus?",
        description: "Inactive vehicles remain available for reference.",
        confirmLabel: "Deactivate",
        destructive: true,
      }))
    )
      return;
    setSaving(true);
    try {
      await deactivateBusById(id);
      setBus({ ...bus, status: "INACTIVE" });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to deactivate bus",
      );
    } finally {
      setSaving(false);
    }
  }

  // Pre-calculated stats
  const completedTrips = trips.filter((t) => t.status === "COMPLETED");
  const scheduledTrips = trips.filter((t) =>
    ["SCHEDULED", "BOARDING", "IN_TRANSIT"].includes(t.status),
  );
  const cancelledTrips = trips.filter((t) => t.status === "CANCELLED");
  const distinctRoutes = Array.from(
    new Set(trips.map((t) => `${t.route.source} ➔ ${t.route.destination}`)),
  );

  return (
    <RecordPage
      title={bus?.busNumber ?? "Bus details"}
      description="Vehicle information, facilities, seat layout and related journeys."
      eyebrow="Bus profile"
      backHref="/dashboard/buses"
      actions={
        bus && (
          <>
            <Badge>{t(bus.status)}</Badge>
            {canEdit && <EditRecordLink href={`/dashboard/buses/${id}/edit`} />}
            {canDelete && (
              <DeleteRecordButton
                resource="buses"
                id={id}
                returnHref="/dashboard/buses"
              />
            )}
          </>
        )
      }
      summary={
        bus
          ? [
              { label: "Registration number", value: bus.registrationNumber || "—" },
              { label: "Bus type", value: t(bus.busType.replaceAll("_", " ")) },
              { label: "Total seats", value: bus.totalSeats },
              { label: "Branch", value: bus.branch.name },
            ]
          : undefined
      }
    >
      {error && (
        <div className="state-message state-error" role="alert">
          {t(error)}
        </div>
      )}

      {loading ? (
        <RecordSkeleton />
      ) : (
        bus && (
          <>
            {/* Tabs Navigation */}
            <nav className="fleet-tabs" aria-label="Bus profile sections">
              <button
                type="button"
                className={tab === "info" ? "active" : ""}
                onClick={() => handleTabChange("info")}
                aria-current={tab === "info" ? "page" : undefined}
              >
                <Info size={15} />
                {t("Info")}
              </button>

              <button
                type="button"
                className={tab === "seat-layout" ? "active" : ""}
                onClick={() => handleTabChange("seat-layout")}
                aria-current={tab === "seat-layout" ? "page" : undefined}
              >
                <Armchair size={15} />
                {t("Seat Layout")}
                <span>{bus.totalSeats}</span>
              </button>

              <button
                type="button"
                className={tab === "images" ? "active" : ""}
                onClick={() => handleTabChange("images")}
                aria-current={tab === "images" ? "page" : undefined}
              >
                <Camera size={15} />
                {t("Images")}
                <span>{bus.photos?.length || 0}</span>
              </button>

              <button
                type="button"
                className={tab === "journeys" ? "active" : ""}
                onClick={() => handleTabChange("journeys")}
                aria-current={tab === "journeys" ? "page" : undefined}
              >
                <RouteIcon size={15} />
                {t("Journey")}
                <span>{trips.length}</span>
              </button>

              <button
                type="button"
                className={tab === "stats" ? "active" : ""}
                onClick={() => handleTabChange("stats")}
                aria-current={tab === "stats" ? "page" : undefined}
              >
                <BarChart3 size={15} />
                {t("Stats")}
              </button>
            </nav>

            {/* TAB 1: INFO */}
            {tab === "info" && (
              <div className="fleet-info-tab">
                <RecordSection title="Vehicle details">
                  <RecordFields
                    fields={[
                      { label: "Registration plate", value: bus.registrationNumber || "—" },
                      { label: "Bus type", value: t(bus.busType.replaceAll("_", " ")) },
                      { label: "Total seats", value: `${bus.totalSeats} seats` },
                      { label: "Climate", value: bus.climate === "AC" ? "Air Conditioned (AC)" : "Non-AC" },
                      { label: "Make", value: bus.make || "—" },
                      { label: "Model", value: bus.model || "—" },
                      { label: "Manufacturing year", value: bus.year || "—" },
                      { label: "Exterior color", value: bus.color || "—" },
                      {
                        label: "Operator",
                        value: bus.operatorId ? (
                          <Link
                            className="text-link"
                            href={`/dashboard/operators/${bus.operatorId}`}
                          >
                            {bus.operator?.name ?? bus.operatorName}
                          </Link>
                        ) : (
                          <Link className="text-link" href="/dashboard/operators/self">
                            Self (our fleet)
                          </Link>
                        ),
                      },
                      { label: "Operating branch", value: bus.branch.name },
                    ]}
                  />
                  {bus.description && (
                    <p className="fleet-description">{bus.description}</p>
                  )}
                </RecordSection>

                <RecordSection title="Facilities & amenities">
                  <div className="fleet-amenities">
                    {bus.amenities?.length ? (
                      bus.amenities.map((item) => <span key={item}>{t(item)}</span>)
                    ) : (
                      <p className="record-help">{t("No facilities or amenities added yet.")}</p>
                    )}
                  </div>
                </RecordSection>

                {canDelete && bus.status === "ACTIVE" && (
                  <RecordSection title="Record management">
                    <p className="record-help">
                      Deactivating this bus will hide it from new journey scheduling while preserving historical trip data.
                    </p>
                    <div style={{ marginTop: "12px" }}>
                      <Button
                        variant="secondary"
                        disabled={saving}
                        onClick={() => void deactivate()}
                      >
                        {t("Deactivate bus")}
                      </Button>
                    </div>
                  </RecordSection>
                )}
              </div>
            )}

            {/* TAB 2: SEAT LAYOUT */}
            {tab === "seat-layout" && (
              <div className="fleet-seat-layout-tab">
                <RecordSection
                  title="Seat configuration & passenger layout"
                  description="Visual seat arrangement, berths, and capacity map for this bus."
                >
                  <div className="fleet-seatmap-metrics">
                    <div className="fleet-seatmap-metric">
                      <span className="label">Total Seats</span>
                      <span className="value">{bus.totalSeats} seats</span>
                    </div>
                    <div className="fleet-seatmap-metric">
                      <span className="label">Bus Type</span>
                      <span className="value">{bus.busType.replaceAll("_", " ")}</span>
                    </div>
                    <div className="fleet-seatmap-metric">
                      <span className="label">Deck Configuration</span>
                      <span className="value">
                        {bus.busType.includes("SLEEPER") ? "Lower & Upper Deck" : "Single Deck"}
                      </span>
                    </div>
                    {canEdit && (
                      <div style={{ marginLeft: "auto", display: "flex", alignItems: "center" }}>
                        <Link
                          className="button button-secondary"
                          href={`/dashboard/buses/${id}/edit?step=${bus.totalSeats === 0 ? "seats" : "layout"}`}
                        >
                          {bus.totalSeats === 0 ? "Add seats" : t("Edit seat layout")}
                        </Link>
                      </div>
                    )}
                  </div>

                  {bus.totalSeats === 0 ? (
                    <div className="fleet-empty-tab" style={{ marginTop: "1.5rem" }}>
                      <Armchair size={36} color="var(--muted)" />
                      <h4>Seats not configured</h4>
                      <p>
                        This bus does not have any seats or berths configured yet. Configure seats before assigning it to journeys.
                      </p>
                      {canEdit && (
                        <Link
                          className="button button-primary"
                          href={`/dashboard/buses/${id}/edit?step=seats`}
                        >
                          Configure Seats
                        </Link>
                      )}
                    </div>
                  ) : seatLayout && (seatLayout.columns || 4) > 0 ? (
                    <div className="fleet-seatmap-box">
                      <div style={{ maxWidth: "640px", margin: "0 auto", width: "100%" }}>
                        <SeatMap
                          columns={seatLayout.columns || 4}
                          mapData={seatLayout.mapData}
                          fixedSeatWidth={70}
                          seats={Array.from(
                            {
                              length:
                                (seatLayout.rows || Math.ceil(bus.totalSeats / (seatLayout.columns || 4))) *
                                (seatLayout.columns || 4),
                            },
                            (_, index) => {
                              const cols = seatLayout.columns || 4;
                              const name = getSeatGridName(index, cols);
                              return {
                                name,
                                type: seatLayout.seatDetails?.[name]?.type ?? "SINGLE",
                              };
                            },
                          )}
                          renderSeat={({ name }) => {
                            const unavailable = seatLayout.disabledSeats?.includes(name);
                            const detail = seatLayout.seatDetails?.[name] ?? {
                              type: "SINGLE",
                              restriction: "ALL",
                            };
                            const seatType = (detail.type || "SINGLE").toLowerCase().replaceAll("_", "-");
                            return (
                              <div
                                key={name}
                                className={`seat-unit ${unavailable ? "seat-unit-disabled" : ""}`}
                                title={`${name} · ${detail.type || "Seat"}`}
                              >
                                <div className={`seat-button seat-${seatType}`}>
                                  <SeatGlyph type={(detail.type as any) || "SINGLE"} />
                                  <b>{name}</b>
                                </div>
                              </div>
                            );
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="fleet-empty-tab" style={{ marginTop: "1.5rem" }}>
                      <Armchair size={36} color="var(--muted)" />
                      <h4>Standard Seating Layout</h4>
                      <p>
                        Standard arrangement with {bus.totalSeats} seats. Customize individual seat positions and berths in the editor.
                      </p>
                      {canEdit && (
                        <Link
                          className="button button-secondary"
                          href={`/dashboard/buses/${id}/edit?step=layout`}
                        >
                          Open Layout Editor
                        </Link>
                      )}
                    </div>
                  )}
                </RecordSection>
              </div>
            )}

            {/* TAB 3: IMAGES */}
            {tab === "images" && (
              <div className="fleet-images-tab">
                <RecordSection
                  title="Bus photo gallery"
                  description="Exterior, cabin and passenger comfort photos for this vehicle."
                >
                  {bus.photos?.length ? (
                    <>
                      <div className="fleet-gallery-grid">
                        {bus.photos.map((src, index) => (
                          <div
                            key={`${src}-${index}`}
                            className="fleet-gallery-card"
                            onClick={() => setSelectedPhoto(busPhotoUrl(src))}
                            role="button"
                            tabIndex={0}
                            aria-label={`View photo ${index + 1}`}
                          >
                            <Image
                              src={busPhotoUrl(src)}
                              alt={`${bus.busNumber} · Photo ${index + 1}`}
                              width={480}
                              height={300}
                              unoptimized
                            />
                            <span className="fleet-gallery-badge">
                              Photo {index + 1} of {bus.photos!.length}
                            </span>
                          </div>
                        ))}
                      </div>

                      {selectedPhoto && (
                        <div
                          className="operator-quickview-backdrop"
                          onClick={() => setSelectedPhoto(null)}
                          role="dialog"
                          aria-modal="true"
                        >
                          <div
                            style={{
                              position: "relative",
                              maxWidth: "90vw",
                              maxHeight: "90vh",
                              background: "#0f172a",
                              borderRadius: "16px",
                              overflow: "hidden",
                              padding: "8px",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              style={{
                                position: "absolute",
                                top: "16px",
                                right: "16px",
                                background: "rgba(0,0,0,0.6)",
                                color: "white",
                                border: "none",
                                borderRadius: "50%",
                                width: "36px",
                                height: "36px",
                                cursor: "pointer",
                                display: "grid",
                                placeItems: "center",
                                zIndex: 10,
                              }}
                              onClick={() => setSelectedPhoto(null)}
                              aria-label="Close photo"
                            >
                              <X size={20} />
                            </button>
                            <img
                              src={selectedPhoto}
                              alt="Enlarged bus photo"
                              style={{
                                maxWidth: "85vw",
                                maxHeight: "85vh",
                                objectFit: "contain",
                                borderRadius: "10px",
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="fleet-empty-tab">
                      <Camera size={36} color="var(--muted)" />
                      <h4>No vehicle photos uploaded</h4>
                      <p>
                        Upload high-resolution exterior and cabin photos to display on passenger tickets, brochures, and fleet manifests.
                      </p>
                      {canEdit && (
                        <Link
                          className="button button-primary"
                          href={`/dashboard/buses/${id}/edit?step=photos`}
                        >
                          Upload Photos
                        </Link>
                      )}
                    </div>
                  )}
                </RecordSection>
              </div>
            )}

            {/* TAB 4: JOURNEYS (Interactive Table with Filter and Search!) */}
            {tab === "journeys" && (
              <div className="fleet-journeys-tab">
                <RecordSection
                  title="Vehicle journeys & trips"
                  description="All scheduled and past service journeys assigned to this bus with instant search and status filtering."
                >
                  <DataTable
                    mobileCards
                    title="Assigned Journeys"
                    data={trips}
                    rowKey={(row) => row.id}
                    loading={loading}
                    emptyMessage="No journeys found matching your search or filters."
                    searchPlaceholder="Search trip code, route, origin, destination or type..."
                    searchText={(row) =>
                      `${row.tripCode} ${row.route.source} ${row.route.destination} ${row.route.name ?? ""} ${row.status} ${row.type}`
                    }
                    filters={[
                      {
                        id: "status",
                        label: "Status",
                        allLabel: "All statuses",
                        options: [
                          { value: "SCHEDULED", label: "Scheduled" },
                          { value: "BOARDING", label: "Boarding" },
                          { value: "IN_TRANSIT", label: "In Transit" },
                          { value: "COMPLETED", label: "Completed" },
                          { value: "CANCELLED", label: "Cancelled" },
                        ],
                        matches: (t, val) => !val || t.status === val,
                      },
                      {
                        id: "type",
                        label: "Journey Type",
                        allLabel: "All types",
                        options: [
                          { value: "TRANSPORT", label: "Transport (Regular)" },
                          { value: "TOUR", label: "Tour Package" },
                        ],
                        matches: (t, val) => !val || t.type === val,
                      },
                    ]}
                    columns={[
                      {
                        id: "tripCode",
                        header: "Trip Code",
                        sortValue: (row) => row.tripCode,
                        render: (row) => (
                          <span style={{ fontFamily: "monospace", fontWeight: 700 }}>
                            {row.tripCode}
                          </span>
                        ),
                      },
                      {
                        id: "route",
                        header: "Route",
                        sortValue: (row) => `${row.route.source} ${row.route.destination}`,
                        render: (row) => (
                          <div>
                            <strong>
                              {row.route.source} ➔ {row.route.destination}
                            </strong>
                            {row.route.name && (
                              <div style={{ fontSize: "11px", color: "var(--muted)" }}>
                                {row.route.name}
                              </div>
                            )}
                          </div>
                        ),
                      },
                      {
                        id: "schedule",
                        header: "Schedule",
                        sortValue: (row) => row.departureTime ?? row.travelDate,
                        render: (row) => (
                          <div>
                            <div>{new Date(row.travelDate).toLocaleDateString(locale)}</div>
                            {row.departureTime && (
                              <small style={{ color: "var(--muted)" }}>
                                {new Date(row.departureTime).toLocaleTimeString(locale, {
                                  hour: "numeric",
                                  minute: "2-digit",
                                })}
                              </small>
                            )}
                          </div>
                        ),
                      },
                      {
                        id: "type",
                        header: "Type",
                        sortValue: (row) => row.type,
                        render: (row) => (
                          <span
                            style={{
                              display: "inline-flex",
                              padding: "2px 8px",
                              borderRadius: "6px",
                              fontSize: "11px",
                              fontWeight: 600,
                              background: row.type === "TOUR" ? "#fef3c7" : "#e0f2fe",
                              color: row.type === "TOUR" ? "#92400e" : "#0369a1",
                            }}
                          >
                            {row.type === "TOUR" ? "🌴 Tour" : "🚌 Transport"}
                          </span>
                        ),
                      },
                      {
                        id: "fare",
                        header: "Fare",
                        sortValue: (row) => Number(row.fare || 0),
                        render: (row) => <strong>₹{Number(row.fare || 0).toLocaleString(locale)}</strong>,
                      },
                      {
                        id: "status",
                        header: "Status",
                        sortValue: (row) => row.status,
                        render: (row) => <Badge>{t(row.status)}</Badge>,
                      },
                      {
                        id: "actions",
                        header: "Actions",
                        sortable: false,
                        render: (row) => (
                          <ViewRecordLink href={`/dashboard/trips/${row.id}`} />
                        ),
                      },
                    ]}
                  />
                </RecordSection>
              </div>
            )}

            {/* TAB 5: STATS */}
            {tab === "stats" && (
              <div className="fleet-stats-tab">
                <div className="fleet-stats-cards-grid">
                  <div className="fleet-stats-metric-card">
                    <span className="label">Total Journeys</span>
                    <span className="value">{trips.length}</span>
                    <span className="sub">All-time assigned trips</span>
                  </div>

                  <div className="fleet-stats-metric-card">
                    <span className="label">Completed Trips</span>
                    <span className="value" style={{ color: "#16a34a" }}>
                      {completedTrips.length}
                    </span>
                    <span className="sub">Successfully executed</span>
                  </div>

                  <div className="fleet-stats-metric-card">
                    <span className="label">Active / Scheduled</span>
                    <span className="value" style={{ color: "#2563eb" }}>
                      {scheduledTrips.length}
                    </span>
                    <span className="sub">Upcoming service runs</span>
                  </div>

                  <div className="fleet-stats-metric-card">
                    <span className="label">Cancelled Trips</span>
                    <span
                      className="value"
                      style={{
                        color: cancelledTrips.length > 0 ? "#dc2626" : "var(--ink)",
                      }}
                    >
                      {cancelledTrips.length}
                    </span>
                    <span className="sub">Service cancellations</span>
                  </div>

                  <div className="fleet-stats-metric-card">
                    <span className="label">Passenger Capacity</span>
                    <span className="value">{bus.totalSeats}</span>
                    <span className="sub">Seats per journey</span>
                  </div>

                  <div className="fleet-stats-metric-card">
                    <span className="label">Potential Seats Scheduled</span>
                    <span className="value">
                      {(bus.totalSeats * trips.length).toLocaleString(locale)}
                    </span>
                    <span className="sub">Total passenger-seats offered</span>
                  </div>
                </div>

                <RecordSection
                  title="Routes served"
                  description="Distinct routes and service sectors operated by this bus."
                >
                  {distinctRoutes.length > 0 ? (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
                        gap: "12px",
                        marginTop: "10px",
                      }}
                    >
                      {distinctRoutes.map((routeStr) => {
                        const count = trips.filter(
                          (t) => `${t.route.source} ➔ ${t.route.destination}` === routeStr,
                        ).length;
                        return (
                          <div
                            key={routeStr}
                            style={{
                              padding: "14px",
                              border: "1px solid var(--line)",
                              borderRadius: "10px",
                              background: "white",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                            }}
                          >
                            <div>
                              <strong>{routeStr}</strong>
                              <div
                                style={{
                                  fontSize: "11px",
                                  color: "var(--muted)",
                                  marginTop: "2px",
                                }}
                              >
                                {count} {count === 1 ? "journey" : "journeys"} scheduled
                              </div>
                            </div>
                            <Badge>{count}</Badge>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="record-help">No routes recorded yet for this vehicle.</p>
                  )}
                </RecordSection>

                <RecordSection
                  title="Vehicle specifications & operational status"
                  description="Hardware and fleet configuration profile."
                >
                  <RecordFields
                    fields={[
                      {
                        label: "Make & Model",
                        value: [bus.make, bus.model].filter(Boolean).join(" ") || "—",
                      },
                      { label: "Manufacturing year", value: bus.year || "—" },
                      { label: "Exterior color", value: bus.color || "—" },
                      {
                        label: "Climate comfort",
                        value: bus.climate === "AC" ? "Air Conditioned (AC)" : "Non-AC",
                      },
                      { label: "Operating branch", value: bus.branch.name },
                      {
                        label: "Operator attribution",
                        value: bus.operatorId
                          ? (bus.operator?.name ?? bus.operatorName)
                          : "Self (our fleet)",
                      },
                      { label: "Current status", value: bus.status },
                    ]}
                  />
                </RecordSection>
              </div>
            )}
          </>
        )
      )}
    </RecordPage>
  );
}
