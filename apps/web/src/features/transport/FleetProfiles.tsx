"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowUpRight,
  Building2,
  BusFront,
  CheckCircle2,
  GitBranch,
  Layers,
  MapPin,
  Phone,
  Plus,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import {
  getBusById,
  getBuses,
  getDrivers,
  getTrips,
  deactivateBusById,
  type Bus,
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

function FleetCard({ bus }: { bus: Bus }) {
  const t = useTranslations();
  return (
    <Link href={`/dashboard/buses/${bus.id}`} className="fleet-profile-card">
      <div className="fleet-vehicle-icon">
        <BusFront size={28} />
        <Badge>{t(bus.status)}</Badge>
      </div>
      <h3>{bus.busNumber}</h3>
      <p>{bus.registrationNumber}</p>
      <div className="fleet-card-specs">
        <span>{t(bus.busType.replaceAll("_", " "))}</span>
        <span>
          {bus.totalSeats} {t("Seats")}
        </span>
      </div>
      <div className="fleet-card-footer">
        <span>
          <MapPin size={14} />
          {bus.branch.name}
        </span>
        <ArrowUpRight size={18} />
      </div>
    </Link>
  );
}
export function OperatorProfile({ name }: { name: string }) {
  const t = useTranslations();
  const { user } = useAuth();
  let operatorName = name;
  try {
    operatorName = decodeURIComponent(name);
  } catch {
    /* Preserve literal percent signs in an operator name. */
  }
  const [buses, setBuses] = useState<Bus[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [activeTab, setActiveTab] = useState<"buses" | "drivers" | "info">("buses");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const busList: Bus[] = [];
        let page = 1;
        let pages: number;
        do {
          const result = await getBuses({ limit: "100", page: String(page) });
          busList.push(...result.data);
          pages = result.meta.totalPages;
          page++;
        } while (page <= pages && active);

        const matchedBuses = busList.filter(
          (bus) => bus.operatorName?.trim().toLowerCase() === operatorName.toLowerCase(),
        );

        if (active) setBuses(matchedBuses);

        // Fetch drivers
        const driverResult = await getDrivers({ limit: "100" }).catch(() => ({ data: [] }));
        const busBranchIds = new Set(matchedBuses.map((b) => b.branch.id));
        const matchedDrivers = driverResult.data.filter(
          (d) => busBranchIds.has(d.branch.id) || matchedBuses.length === 0,
        );

        if (active) setDrivers(matchedDrivers);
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
  }, [operatorName]);

  const activeBuses = buses.filter((bus) => bus.status === "ACTIVE");
  const totalSeats = buses.reduce((sum, bus) => sum + bus.totalSeats, 0);
  const distinctBranches = Array.from(new Set(buses.map((bus) => bus.branch.name)));

  return (
    <RecordPage
      title={operatorName}
      description="Operator profile, fleet vehicles, and drivers"
      eyebrow="Fleet Operator"
      backHref="/dashboard/operators"
      actions={
        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          {(user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:create")) && (
            <Link href="/dashboard/buses/new" className="button button-primary">
              <Plus size={16} /> Add bus
            </Link>
          )}
          {!loading &&
            buses.length > 0 &&
            (user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:delete")) && (
              <DeleteRecordButton
                resource="operators"
                id={operatorName}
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
          {/* Operator Info Card */}
          <div
            style={{
              padding: "24px",
              background: "var(--card, #fff)",
              border: "1px solid var(--line, #e2e8f0)",
              borderRadius: "16px",
              marginBottom: "24px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "16px" }}>
              <div
                style={{
                  width: "56px",
                  height: "56px",
                  borderRadius: "14px",
                  background: "var(--brand-soft, #fef2f2)",
                  color: "var(--brand, #c62828)",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <Building2 size={28} />
              </div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <h2 style={{ margin: 0, fontSize: "22px", fontWeight: 700 }}>{operatorName}</h2>
                  <Badge className="badge-success">Verified Operator</Badge>
                </div>
                <p style={{ margin: "4px 0 0", color: "var(--muted)", fontSize: "14px" }}>
                  Commercial passenger fleet provider · {buses.length} vehicle(s) registered
                </p>
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                gap: "14px",
                paddingTop: "16px",
                borderTop: "1px solid var(--line, #e2e8f0)",
              }}
            >
              <div>
                <span style={{ fontSize: "11px", color: "var(--muted)", textTransform: "uppercase", fontWeight: 700 }}>Fleet status</span>
                <div style={{ fontWeight: 600, fontSize: "14px", marginTop: "2px" }}>
                  {activeBuses.length} of {buses.length} operational
                </div>
              </div>
              <div>
                <span style={{ fontSize: "11px", color: "var(--muted)", textTransform: "uppercase", fontWeight: 700 }}>Seater vs Sleeper</span>
                <div style={{ fontWeight: 600, fontSize: "14px", marginTop: "2px" }}>
                  {buses.filter((b) => b.busType === "SEATER").length} Seater · {buses.filter((b) => b.busType.includes("SLEEPER")).length} Sleeper
                </div>
              </div>
              <div>
                <span style={{ fontSize: "11px", color: "var(--muted)", textTransform: "uppercase", fontWeight: 700 }}>Service branches</span>
                <div style={{ fontWeight: 600, fontSize: "14px", marginTop: "2px" }}>
                  {distinctBranches.length ? distinctBranches.join(", ") : "All branches"}
                </div>
              </div>
            </div>
          </div>

          {/* Section Tabs */}
          <div
            className="workspace-tabs"
            role="tablist"
            style={{ marginBottom: "20px" }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "buses"}
              onClick={() => setActiveTab("buses")}
            >
              <BusFront size={16} /> Approved buses ({buses.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "drivers"}
              onClick={() => setActiveTab("drivers")}
            >
              <Users size={16} /> Drivers ({drivers.length})
            </button>
          </div>

          {activeTab === "buses" && (
            <RecordSection
              title="Approved buses"
              description="Vehicles operated by this provider. Click a vehicle to inspect or manage its seat layout."
            >
              {buses.length ? (
                <div className="fleet-profile-grid">
                  {buses.map((bus) => (
                    <div
                      key={bus.id}
                      style={{
                        padding: "20px",
                        background: "var(--card, #fff)",
                        border: "1px solid var(--line, #e2e8f0)",
                        borderRadius: "14px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "12px",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                        <div>
                          <span style={{ fontSize: "10px", color: "var(--muted)", textTransform: "uppercase", fontWeight: 700, letterSpacing: "1px" }}>
                            {bus.registrationNumber}
                          </span>
                          <h3 style={{ margin: "4px 0", fontSize: "18px" }}>
                            <Link href={`/dashboard/buses/${bus.id}`} style={{ textDecoration: "none", color: "inherit" }}>
                              {bus.busNumber}
                            </Link>
                          </h3>
                        </div>
                        <Badge className={bus.status === "ACTIVE" ? "badge-success" : "badge-neutral"}>
                          {t(bus.status)}
                        </Badge>
                      </div>

                      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", fontSize: "13px", color: "var(--muted)" }}>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                          <BusFront size={14} /> {bus.busType.replaceAll("_", " ")}
                        </span>
                        <span>·</span>
                        <span>{bus.totalSeats} seats</span>
                        <span>·</span>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                          <GitBranch size={14} /> {bus.branch.name}
                        </span>
                      </div>

                      {Array.isArray(bus.amenities) && bus.amenities.length > 0 && (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "4px" }}>
                          {bus.amenities.slice(0, 4).map((amenity, i) => (
                            <span
                              key={i}
                              style={{
                                fontSize: "11px",
                                background: "var(--surface-subtle, #f1f5f9)",
                                padding: "2px 8px",
                                borderRadius: "6px",
                                color: "var(--ink)",
                              }}
                            >
                              {amenity}
                            </span>
                          ))}
                        </div>
                      )}

                      <div style={{ display: "flex", gap: "10px", marginTop: "auto", paddingTop: "10px" }}>
                        <Link
                          href={`/dashboard/buses/${bus.id}`}
                          className="button button-secondary"
                          style={{ flex: 1, justifyContent: "center" }}
                        >
                          View bus <ArrowUpRight size={14} />
                        </Link>
                        <Link
                          href={`/dashboard/buses/${bus.id}/edit?step=layout`}
                          className="button button-secondary"
                          style={{ flex: 1, justifyContent: "center" }}
                        >
                          Layout
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ textAlign: "center", padding: "40px", border: "1px dashed var(--line)", borderRadius: "14px" }}>
                  <BusFront size={32} style={{ margin: "0 auto 10px", color: "var(--muted)" }} />
                  <p>{t("No buses registered under this operator.")}</p>
                  <Link href="/dashboard/buses/new" className="button button-secondary" style={{ marginTop: "10px" }}>
                    <Plus size={15} /> Add first bus
                  </Link>
                </div>
              )}
            </RecordSection>
          )}

          {activeTab === "drivers" && (
            <RecordSection
              title="Fleet drivers"
              description="Drivers associated with this operator's routes and branches."
            >
              {drivers.length ? (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "16px" }}>
                  {drivers.map((driver) => (
                    <div
                      key={driver.id}
                      style={{
                        padding: "18px",
                        background: "var(--card, #fff)",
                        border: "1px solid var(--line, #e2e8f0)",
                        borderRadius: "14px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "10px",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                          <div
                            style={{
                              width: "38px",
                              height: "38px",
                              borderRadius: "10px",
                              background: "#e0f2fe",
                              color: "#0369a1",
                              display: "grid",
                              placeItems: "center",
                              fontWeight: 700,
                              fontSize: "14px",
                            }}
                          >
                            {driver.firstName[0]}
                            {driver.lastName[0]}
                          </div>
                          <div>
                            <strong style={{ fontSize: "15px", display: "block" }}>
                              {driver.firstName} {driver.lastName}
                            </strong>
                            <small style={{ color: "var(--muted)", fontSize: "12px" }}>
                              Licence: {driver.licenseNumber || "Verified"}
                            </small>
                          </div>
                        </div>
                        <Badge className={driver.status === "ACTIVE" ? "badge-success" : "badge-neutral"}>
                          {t(driver.status)}
                        </Badge>
                      </div>

                      <div style={{ fontSize: "13px", color: "var(--muted)", display: "flex", flexDirection: "column", gap: "4px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <Phone size={13} />
                          <a href={`tel:${driver.phone}`} style={{ color: "var(--ink)", textDecoration: "none" }}>
                            {driver.phone}
                          </a>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <GitBranch size={13} /> {driver.branch.name}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ textAlign: "center", padding: "40px", border: "1px dashed var(--line)", borderRadius: "14px" }}>
                  <Users size={32} style={{ margin: "0 auto 10px", color: "var(--muted)" }} />
                  <p>{t("No drivers assigned to this operator's branches.")}</p>
                </div>
              )}
            </RecordSection>
          )}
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
                    value: bus.operatorName ? (
                      <Link
                        className="text-link"
                        href={`/dashboard/operators/${encodeURIComponent(bus.operatorName.trim())}`}
                      >
                        {bus.operatorName}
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
                      src={src}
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
                          {new Date(trip.departureTime).toLocaleString(locale, {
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
                <p>{t("No trips scheduled.")}</p>
              )}
            </RecordSection>
            {canEdit && (
              <RecordSection title="Seat layout">
                <p className="record-help">
                  {t(
                    "Manage seat names, availability and the passenger layout.",
                  )}
                </p>
                <Link
                  className="button button-secondary"
                  href={`/dashboard/buses/${id}/edit?step=layout`}
                >
                  {t("Edit seat layout")}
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
