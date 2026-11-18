"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Activity,
  ArrowUpRight,
  BusFront,
  CalendarClock,
  Plus,
  Power,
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
  deactivateBusById,
  deactivateDriverById,
  type Bus,
  type Operator,
  type Driver,
  type Trip,
} from "../auth/services/api-client";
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
import { DataTable } from "../../ui/DataTable";
import { ViewRecordLink } from "../../ui/RecordPage";
import { fetchAllPages } from "../../ui/fetch-all-pages";

export function OperatorProfile({ name }: { name: string }) {
  const t = useTranslations();
  const locale = useFormattingLocale();
  const { user } = useAuth();
  const [operator, setOperator] = useState<Operator | null>(null);
  const [buses, setBuses] = useState<Bus[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [activeTab, setActiveTab] = useState<"buses" | "drivers" | "stats" | "updates">("buses");
  const [linkedTrips, setLinkedTrips] = useState<Trip[]>([]);
  const [quickView, setQuickView] = useState<{ kind: "bus" | "driver"; id: string } | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const confirm = useConfirmation();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const operatorRecord = await getOperator(name);
        if (active) setOperator(operatorRecord);
        const busList: Bus[] = [];
        let page = 1;
        let pages: number;
        do {
          const result = await getBuses({ limit: "100", page: String(page), operatorId: name });
          busList.push(...result.data);
          pages = result.meta.totalPages;
          page++;
        } while (page <= pages && active);

        const matchedBuses = busList;

        if (active) setBuses(matchedBuses);

        const tripResults = await Promise.all(matchedBuses.map((bus) => fetchAllPages((page) => getTrips({ busId: bus.id, limit: "100", page: String(page) }))));
        const trips = tripResults.flat();
        const tripById = new Map(trips.map((trip) => [trip.id, trip]));
        const uniqueTrips = Array.from(tripById.values());
        const driverIds = new Set(uniqueTrips.flatMap((trip) => trip.driver ? [trip.driver.id] : []));
        const allDrivers = await fetchAllPages((page) => getDrivers({ limit: "100", page: String(page) })).catch(() => [] as Driver[]);
        const matchedDrivers = allDrivers.filter((driver) => driverIds.has(driver.id));

        if (active) {
          setDrivers(matchedDrivers);
          setLinkedTrips(uniqueTrips);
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
  }, [name]);

  useEffect(() => {
    if (!quickView) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setQuickView(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [quickView]);

  const operatorName = operator?.name ?? "Operator";

  const activeBuses = buses.filter((bus) => bus.status === "ACTIVE");
  const totalSeats = buses.reduce((sum, bus) => sum + bus.totalSeats, 0);
  const distinctBranches = Array.from(new Set(buses.map((bus) => bus.branch.name)));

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

  const updatedRecords = [
    ...buses.map((record) => ({ id: record.id, kind: "Bus", name: record.busNumber, updatedAt: record.updatedAt, href: `/dashboard/buses/${record.id}` })),
    ...drivers.map((record) => ({ id: record.id, kind: "Driver", name: `${record.firstName} ${record.lastName}`, updatedAt: record.updatedAt, href: `/dashboard/drivers/${record.id}` })),
  ].filter((record) => record.updatedAt).sort((a, b) => Date.parse(b.updatedAt!) - Date.parse(a.updatedAt!));

  return (
    <RecordPage
      title={operatorName}
      description="Operator profile, fleet vehicles, and drivers"
      eyebrow="Fleet Operator"
      backHref="/dashboard/operators"
      actions={
        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          {(user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:create")) && (
            <Link href={`/dashboard/buses/new?operatorId=${name}`} className="button button-primary">
              <Plus size={16} /> Add bus
            </Link>
          )}
          {(user?.role === "SUPER_ADMIN" || user?.role === "AGENCY_ADMIN") && (
            <EditRecordLink href={`/dashboard/operators/${encodeURIComponent(name)}/edit`} label="Edit operator" />
          )}
          {!loading &&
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
          <div className="workspace-tabs" role="tablist" aria-label="Operator sections" style={{ marginBottom: "20px" }}>
            <button type="button" role="tab" aria-selected={activeTab === "buses"} onClick={() => setActiveTab("buses")}><BusFront size={16} /> Approved buses ({buses.length})</button>
            <button type="button" role="tab" aria-selected={activeTab === "drivers"} onClick={() => setActiveTab("drivers")}><Users size={16} /> Drivers ({drivers.length})</button>
            <button type="button" role="tab" aria-selected={activeTab === "stats"} onClick={() => setActiveTab("stats")}><Activity size={16} /> Stats</button>
            <button type="button" role="tab" aria-selected={activeTab === "updates"} onClick={() => setActiveTab("updates")}><CalendarClock size={16} /> Recent updates</button>
          </div>

          {activeTab === "buses" && (
            <div className="operator-fleet-table">
              <DataTable
                mobileCards title="Operator buses" data={buses} rowKey={(row) => row.id} loading={loading}
                emptyMessage="No buses registered under this operator."
                searchPlaceholder="Search bus number, registration or branch"
                searchText={(row) => `${row.busNumber} ${row.registrationNumber ?? ""} ${row.branch.name} ${row.busType}`}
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
                mobileCards title="Operator drivers" data={drivers} rowKey={(row) => row.id} loading={loading}
                emptyMessage="No drivers are assigned to this operator's trips."
                searchPlaceholder="Search driver, licence, phone or branch"
                searchText={(row) => `${row.firstName} ${row.lastName} ${row.licenseNumber} ${row.phone} ${row.branch.name}`}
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
            <RecordSection title="Operator statistics" description="Fleet, capacity and assignment overview for this operator.">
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
            <RecordSection title="Recent updates" description="Most recently updated buses and drivers associated with this operator.">
              <DataTable mobileCards title="Recent operator updates" data={updatedRecords} rowKey={(row) => `${row.kind}-${row.id}`} loading={loading} emptyMessage="No update timestamps are available for this operator's fleet yet." searchText={(row) => `${row.kind} ${row.name}`} searchPlaceholder="Search updated records" columns={[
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
  );
}
export function BusProfile({ id }: { id: string }) {
  const t = useTranslations();
  const locale = useFormattingLocale();
  const { user } = useAuth();
  const confirm = useConfirmation();
  const [bus, setBus] = useState<Bus | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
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
      getTrips({ busId: id, limit: "10" }),
    ]).then(([vehicle, journeys]) => {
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
  return (
    <RecordPage
      title={bus?.busNumber ?? "Bus details"}
      description="Vehicle information, facilities and related journeys."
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
              { label: "Registration number", value: bus.registrationNumber },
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
            <RecordSection title="Vehicle details">
              <RecordFields
                fields={[
                  { label: "Make", value: bus.make },
                  { label: "Model", value: bus.model },
                  { label: "Year", value: bus.year },
                  { label: "Color", value: bus.color },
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
                      "—"
                    ),
                  },
                  { label: "Branch", value: bus.branch.name },
                ]}
              />
              {bus.description && (
                <p className="fleet-description">{bus.description}</p>
              )}
            </RecordSection>
            <RecordSection title="Facilities & photos">
              <div className="fleet-amenities">
                {bus.amenities?.length ? (
                  bus.amenities.map((item) => <span key={item}>{t(item)}</span>)
                ) : (
                  <p className="record-help">{t("No facilities added.")}</p>
                )}
              </div>
              {!!bus.photos?.length && (
                <div className="fleet-photo-grid">
                  {bus.photos.map((src, index) => (
                    <Image
                      key={`${src}-${index}`}
                      src={busPhotoUrl(src)}
                      alt={`${bus.busNumber} · ${index + 1}`}
                      width={480}
                      height={300}
                      unoptimized
                    />
                  ))}
                </div>
              )}
            </RecordSection>
            <RecordSection
              title="Related journeys"
              description="Recent journeys assigned to this vehicle."
            >
              {trips.length ? (
                <div className="fleet-journeys">
                  {trips.map((trip) => (
                    <Link
                      key={trip.id}
                      className="record-related-link"
                      href={`/dashboard/trips/${trip.id}`}
                    >
                      <span>
                        <strong>
                          {trip.route.source} → {trip.route.destination}
                        </strong>
                        <small>
                          {trip.tripCode} ·{" "}
                          {new Date(trip.departureTime ?? trip.travelDate).toLocaleString(locale, {
                            timeZone: "Asia/Kolkata",
                          })}{" "}
                          · ₹{Number(trip.fare).toLocaleString(locale)}
                        </small>
                      </span>
                      <Badge>{t(trip.status)}</Badge>
                      <ArrowUpRight size={16} />
                    </Link>
                  ))}
                </div>
              ) : (
                <p>{t("No normal trips scheduled.")}</p>
              )}
            </RecordSection>
            {canEdit && (
              <RecordSection title="Seat layout">
                <p className="record-help">
                  {bus.totalSeats === 0 ? "Seats have not been set up. Add them before scheduling this bus for a trip." : t("Manage seat names, availability and the passenger layout.")}
                </p>
                <Link
                  className="button button-secondary"
                  href={`/dashboard/buses/${id}/edit?step=${bus.totalSeats === 0 ? "seats" : "layout"}`}
                >
                  {bus.totalSeats === 0 ? "Add seats" : t("Edit seat layout")}
                </Link>
              </RecordSection>
            )}
            {canDelete && bus.status === "ACTIVE" && (
              <RecordSection title="Record status">
                <Button
                  variant="secondary"
                  disabled={saving}
                  onClick={() => void deactivate()}
                >
                  {t("Deactivate")}
                </Button>
              </RecordSection>
            )}
          </>
        )
      )}
    </RecordPage>
  );
}
