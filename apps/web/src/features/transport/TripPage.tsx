"use client";
import { DataTable } from "../../ui/DataTable";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import "../../styles/record-ownership.css";
import { RestoreRecordButton } from "../../ui/RestoreRecordButton";
import { fetchAllPages } from "../../ui/fetch-all-pages";
import { useTablePageSize } from "../../ui/useTablePageSize";
import { LocalizedValue } from "../../i18n/LocalizedValue";
import { localizeText } from "../../i18n/errors";
import { useFormattingLocale } from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";
import { useTranslations } from "../../i18n/LocaleProvider";
import { useAgencyBranchesAndEmployees } from "../../ui/useAgencyBranchesAndEmployees";

import "../../styles/transport.css";

import { cn } from "../../lib/utils";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Plus, Save, Share2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { TripWizard } from "./TripWizard";
import { DuplicateTripDialog } from "./DuplicateTripDialog";
import { TripPriceDialog } from "./TripPriceDialog";
import { TripShareModal } from "./TripShareModal";
import { isPastTrip } from "./trip-timing";
import { EditRecordLink } from "../../ui/RecordPage";
import {
  useConfirmation,
  confirmStatusChange,
} from "../../ui/ConfirmationModal";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { PageHeader } from "../../ui/PageHeader";
import { SectionHeader } from "../../ui/SectionHeader";
import { RecordSkeleton } from "../../ui/Skeleton";
import "../../styles/experience.css";
import { useAuth } from "../auth/components/AuthProvider";
import {
  createTrip,
  createRecurringTrips,
  getBuses,
  getBranches,
  getAgencies,
  getDrivers,
  getRoutes,
  getTrips,
  getTrip,
  getTripDrafts,
  deleteTripDraft,
  restoreTripDraft,
  restoreTransportRecord,
  previewRecurringTrips,
  updateTrip,
  type Branch,
  type Bus,
  type Driver,
  type Route,
  type Trip,
  type TripDraft,
  type PageResult,
  type RecurringTripInput,
} from "../auth/services/api-client";

export function TripPage({
  initialPage,
  initialError = "",
  mode = "list",
  tripId,
}: {
  initialPage?: PageResult<Trip> | null;
  initialError?: string;
  mode?: "list" | "new" | "edit";
  tripId?: string;
}) {
  const t = useTranslations();
  const pageSize = useTablePageSize();
  const router = useRouter();
  const confirm = useConfirmation();
  const [originalStatus, setOriginalStatus] = useState<string>();
  const [optionsReady, setOptionsReady] = useState(false);
  const [recordReady, setRecordReady] = useState(!tripId);
  const formattingLocale = useFormattingLocale();
  const { user } = useAuth();
  const [trips, setTrips] = useState<Trip[]>(initialPage?.data ?? []);
  const [drafts, setDrafts] = useState<TripDraft[]>([]);
  const [tripType, setTripType] = useState("");
  const [priceTrip, setPriceTrip] = useState<Trip|null>(null);
  const [duplicateTrip, setDuplicateTrip] = useState<Trip|null>(null);
  const [shareTrip, setShareTrip] = useState<Trip|null>(null);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [buses, setBuses] = useState<Bus[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const { employees } = useAgencyBranchesAndEmployees();
  const [agencies, setAgencies] = useState<{ id: string; name: string }[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [visibility, setVisibility] = useState("active");
  const [draftVisibility, setDraftVisibility] = useState("active");
  const [travelDateFilter, setTravelDateFilter] = useState("");
  const [routeFilter, setRouteFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(initialPage?.meta.totalPages ?? 1);
  const [total, setTotal] = useState(initialPage?.meta.total ?? 0);
  const [open, setOpen] = useState(mode !== "list");
  const [editingId, setEditingId] = useState<string | null>(tripId ?? null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(initialPage === undefined);
  const [error, setError] = useState(initialError);
  const [message, setMessage] = useState("");
  const skipInitialLoad = useRef(initialPage !== undefined);
  const [form, setForm] = useState<Record<string, string>>({
    branchId: user?.branchId ?? "",
  });
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const [repeatEndDate, setRepeatEndDate] = useState("");
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [recurrencePreview, setRecurrencePreview] = useState<
    Awaited<ReturnType<typeof previewRecurringTrips>>
  >([]);
  const update = (key: string, value: string) => {
    setRecurrencePreview([]);
    setForm((current) => ({ ...current, [key]: value }));
  };
  const can = (action: string) =>
    user?.role === "SUPER_ADMIN" ||
    user?.permissions.includes(`trip:${action}`);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getTrips({
        page: String(page),
        limit: String(pageSize),
        search,
        status,
        visibility,
        travelDate: travelDateFilter,
        routeId: routeFilter,
        type: tripType,
        ...(branchFilter ? { branchId: branchFilter } : {}),
        ...(employeeFilter ? { employee: employeeFilter } : {}),
      });
      const draftRows = await getTripDrafts(draftVisibility);
      setTrips(result.data);
      setDrafts(draftRows);
      setPages(result.meta.totalPages);
      setTotal(result.meta.total);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to load trips"),
      );
    } finally {
      setLoading(false);
    }
  }, [branchFilter, employeeFilter, page, pageSize, search, status, visibility, draftVisibility, travelDateFilter, routeFilter, tripType]);
  useEffect(() => {
    if (mode !== "list") return;
    if (skipInitialLoad.current) {
      skipInitialLoad.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load, mode]);
  useEffect(()=>{ if(mode!=="list")return; void getTripDrafts(draftVisibility).then(setDrafts).catch(()=>{}); },[mode, draftVisibility]);
  useEffect(()=>{ const timer=window.setTimeout(()=>{if(new URLSearchParams(window.location.search).has("draftSaved")) setMessage("Trip draft saved. Resume it from the Drafts list.");},0);return()=>window.clearTimeout(timer); },[]);
  useEffect(() => {
    if (mode !== "list") return;
    const timer = window.setTimeout(() => {
      void Promise.all([
        getRoutes({ limit: "100", status: tripId ? "" : "ACTIVE" }),
        getBuses({ limit: "100", status: tripId ? "" : "ACTIVE" }),
        getDrivers({ limit: "100", status: tripId ? "" : "ACTIVE" }),
        user?.agencyId
          ? getBranches(user.agencyId)
          : user?.role === "SUPER_ADMIN"
            ? getAgencies().then((rows) => {
                const values = rows as { id: string; name: string }[];
                setAgencies(values);
                if (!tripId) update("agencyId", values[0]?.id ?? "");
                return Promise.all(
                  values.map((agency) => getBranches(agency.id)),
                ).then((lists) => lists.flat());
              })
            : Promise.resolve([]),
      ])
        .then(([routePage, busPage, driverPage, branchRows]) => {
          setRoutes(routePage.data);
          setBuses(busPage.data);
          setDrivers(driverPage.data);
          setBranches(branchRows as Branch[]);
          setOptionsReady(true);
        })
        .catch((cause) =>
          setError(
            cause instanceof Error
              ? cause.message
              : localizeText("Unable to load trip options"),
          ),
        );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [mode, tripId, user?.agencyId, user?.role]);
  async function save() {
    if (!can(editingId ? "update" : "create") || !optionsReady || !recordReady)
      return;
    const required = [
      [form.tripCode, "Trip code"],
      [form.branchId, "Branch"],
      [form.routeId, "Route"],
      [form.busId, "Bus"],
      [form.driverId, "Driver"],
      [form.travelDate, "Travel date"],
      [form.departureTime, "Departure"],
      [form.arrivalTime, "Arrival"],
    ] as const;
    const missing = required.find(([value]) => !value?.trim());
    if (missing) {
      setError(`${missing[1]} is required.`);
      return;
    }
    if (user?.role === "SUPER_ADMIN" && !form.agencyId) {
      setError(localizeText("Agency is required."));
      return;
    }
    if (
      !Number.isFinite(Number(form.fare ?? "0")) ||
      Number(form.fare ?? "0") < 0
    ) {
      setError(localizeText("Fare must be zero or greater."));
      return;
    }
    if (new Date(form.arrivalTime) <= new Date(form.departureTime)) {
      setError(localizeText("Arrival must be after departure."));
      return;
    }
    if (
      !(await confirmStatusChange(
        confirm,
        form.tripCode ?? "Trip",
        originalStatus,
        form.status,
      ))
    )
      return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const payload = {
        ...form,
        agencyId: user?.agencyId ?? form.agencyId,
        travelDate: new Date(`${form.travelDate}T00:00:00.000Z`).toISOString(),
        departureTime: new Date(form.departureTime).toISOString(),
        arrivalTime: new Date(form.arrivalTime).toISOString(),
      };
      let savedId = editingId;
      if (editingId) await updateTrip(editingId, payload);
      else if (repeatWeekly) {
        const schedule = recurrencePayload();
        const preview = await previewRecurringTrips(schedule);
        setRecurrencePreview(preview);
        setSaving(false);
        return;
      } else savedId = (await createTrip(payload)).id;
      router.push(`/dashboard/trips/${savedId}`);
      router.refresh();
      setForm({});
      setOpen(false);
      setEditingId(null);
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to save trip"),
      );
    } finally {
      setSaving(false);
    }
  }
  function recurrencePayload(): RecurringTripInput {
    return {
      agencyId: user?.agencyId ?? form.agencyId,
      branchId: form.branchId ?? "",
      routeId: form.routeId ?? "",
      busId: form.busId ?? "",
      driverId: form.driverId ?? "",
      tripCode: form.tripCode ?? "",
      startDate: form.travelDate ?? "",
      endDate: repeatEndDate,
      weekdays,
      departureTime: new Date(form.departureTime ?? "").toISOString(),
      arrivalTime: new Date(form.arrivalTime ?? "").toISOString(),
      fare: Number(form.fare ?? 0),
    };
  }
  async function generateRecurring() {
    if (
      saving ||
      !(await confirm({
        title: "Generate recurring trips?",
        description:
          "Create all available trips in the reviewed schedule. Existing trips will be skipped.",
        confirmLabel: "Generate trips",
        destructive: false,
      }))
    )
      return;
    setSaving(true);
    setError("");
    try {
      const result = await createRecurringTrips(recurrencePayload());
      setMessage(
        `${result.created.length} ${t("trips created")}; ${result.skipped.length} ${t("skipped")}. ${result.skipped
          .slice(0, 3)
          .map((item) => `${item.date}: ${item.reason}`)
          .join(" · ")}`,
      );
      setForm({});
      setOpen(false);
      setRepeatWeekly(false);
      setRecurrencePreview([]);
      router.push("/dashboard/trips");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to generate recurring trips"),
      );
    } finally {
      setSaving(false);
    }
  }
  useEffect(() => {
    if (mode !== "list" || !tripId) return;
    let active = true;
    void getTrip(tripId)
      .then((trip) => {
        if (!active) return;
        const localDate = (value: string | null) => {
          if (!value) return "";
          const date = new Date(value);
          date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
          return date.toISOString().slice(0, 16);
        };
        setOriginalStatus(trip.status);
        setForm({
          type: trip.type,
          tripCode: trip.tripCode,
          agencyId:
            (trip as Trip & { agencyId?: string }).agencyId ??
            user?.agencyId ??
            "",
          branchId: trip.branch.id,
          routeId: trip.route.id,
          busId: trip.bus?.id ?? "",
          driverId: trip.driver?.id ?? "",
          travelDate: trip.travelDate.slice(0, 10),
          departureTime: localDate(trip.departureTime),
          arrivalTime: localDate(trip.arrivalTime),
          status: trip.status,
          fare: String(trip.fare),
        });
        setRecordReady(true);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error ? cause.message : "Unable to load trip",
          );
      });
    return () => {
      active = false;
    };
  }, [mode, tripId, user?.agencyId]);
  const content = (
    <>
      {mode === "list" && (
        <>
          <PageHeader
            eyebrow="OPERATIONS"
            title="Trips"
            description="Manage trips and tour packages in one place."
          />
        </>
      )}
      {open && can(editingId ? "update" : "create") && recordReady && (
        <Card className="record-section record-form">
          <SectionHeader
            eyebrow={
              <LocalizedValue
                value={editingId ? "Update schedule" : "New schedule"}
              />
            }
            title={
              <LocalizedValue value={editingId ? "Edit trip" : "Create trip"} />
            }
            description={
              <Translate text="Set up a normal trip or a tour package." />
            }
          />
          <div className="record-form-grid">
            {user?.role === "SUPER_ADMIN" && (
              <label>
                <Translate text={"Agency"} />
                <select
                  value={form.agencyId ?? ""}
                  onChange={(e) => {
                    update("agencyId", e.target.value);
                    update("branchId", "");
                  }}
                >
                  <option value="">
                    <Translate text={"Select agency"} />
                  </option>
                  {agencies.map((agency) => (
                    <option key={agency.id} value={agency.id}>
                      {agency.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              <Translate text={"Trip code"} />
              <input
                value={form.tripCode ?? ""}
                onChange={(e) => update("tripCode", e.target.value)}
              />
            </label>
            <label>
              <Translate text={"Fare per seat (INR)"} />
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.fare ?? "0"}
                onChange={(e) => update("fare", e.target.value)}
              />
            </label>
            {editingId && (
              <label>
                <Translate text={"Status"} />
                <select
                  value={form.status ?? "SCHEDULED"}
                  onChange={(e) => update("status", e.target.value)}
                >
                  <option>
                    <Translate text={"SCHEDULED"} />
                  </option>
                  <option>
                    <Translate text={"IN_PROGRESS"} />
                  </option>
                  <option>
                    <Translate text={"COMPLETED"} />
                  </option>
                  <option>
                    <Translate text={"CANCELLED"} />
                  </option>
                </select>
              </label>
            )}
            <label>
              <Translate text={"Branch"} />
              <select
                value={form.branchId ?? ""}
                onChange={(e) => update("branchId", e.target.value)}
              >
                <option value="">
                  <Translate text={"Select branch"} />
                </option>
                {branches
                  .filter(
                    (branch) =>
                      user?.role !== "SUPER_ADMIN" ||
                      branch.agencyId === form.agencyId,
                  )
                  .map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              <Translate text={"Route"} />
              <select
                value={form.routeId ?? ""}
                onChange={(e) => update("routeId", e.target.value)}
              >
                <option value="">
                  <Translate text={"Select route"} />
                </option>
                {routes
                  .filter(
                    (route) =>
                      route.type === (form.type || "TRANSPORT") &&
                      (user?.role !== "SUPER_ADMIN" ||
                        (route as Route & { agencyId?: string }).agencyId ===
                          form.agencyId),
                  )
                  .map((route) => (
                    <option key={route.id} value={route.id}>
                      {route.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              <Translate text={"Bus"} />
              <select
                value={form.busId ?? ""}
                onChange={(e) => update("busId", e.target.value)}
              >
                <option value="">
                  <Translate text={"Select active bus"} />
                </option>
                {buses
                  .filter(
                    (bus) =>
                      (!form.branchId || bus.branch.id === form.branchId || bus.branchIds?.includes(form.branchId)) &&
                      (user?.role !== "SUPER_ADMIN" ||
                        (bus as Bus & { agencyId?: string }).agencyId ===
                          form.agencyId),
                  )
                  .map((bus) => (
                    <option key={bus.id} value={bus.id}>
                      {bus.busNumber} · {bus.registrationNumber}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              <Translate text={"Driver"} />
              <select
                value={form.driverId ?? ""}
                onChange={(e) => update("driverId", e.target.value)}
              >
                <option value="">
                  <Translate text={"Select active driver"} />
                </option>
                {drivers
                  .filter(
                    (driver) =>
                      (!form.branchId || driver.branch.id === form.branchId || driver.branchIds?.includes(form.branchId)) &&
                      (user?.role !== "SUPER_ADMIN" ||
                        (driver as Driver & { agencyId?: string }).agencyId ===
                          form.agencyId),
                  )
                  .map((driver) => (
                    <option key={driver.id} value={driver.id}>
                      {driver.firstName} {driver.lastName}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              <Translate text={"Travel date"} />
              <input
                type="date"
                value={form.travelDate ?? ""}
                onChange={(e) => update("travelDate", e.target.value)}
              />
            </label>
            <label>
              <Translate text={"Departure"} />
              <input
                type="datetime-local"
                value={form.departureTime ?? ""}
                onChange={(e) => update("departureTime", e.target.value)}
              />
            </label>
            <label>
              <Translate text={"Arrival"} />
              <input
                type="datetime-local"
                value={form.arrivalTime ?? ""}
                onChange={(e) => update("arrivalTime", e.target.value)}
              />
            </label>
          </div>
          {!editingId && (
            <section className="trip-style-370">
              <label className="trip-style-370-2">
                <input
                  type="checkbox"
                  checked={repeatWeekly}
                  onChange={(event) => {
                    setRepeatWeekly(event.target.checked);
                    setRecurrencePreview([]);
                  }}
                />
                <Translate text={"Repeat weekly"} />
              </label>
              {repeatWeekly && (
                <div className="trip-style-370-3">
                  <label>
                    <Translate text={"Repeat until"} />
                    <input
                      type="date"
                      min={form.travelDate}
                      value={repeatEndDate}
                      onChange={(event) => {
                        setRepeatEndDate(event.target.value);
                        setRecurrencePreview([]);
                      }}
                    />
                  </label>
                  <fieldset>
                    <legend className="trip-style-370-4">
                      <Translate text={"Days of week"} />
                    </legend>
                    <div className="trip-style-370-5">
                      {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                        (day, index) => (
                          <label className="trip-style-370-6" key={day}>
                            <input
                              type="checkbox"
                              checked={weekdays.includes(index)}
                              onChange={(event) => {
                                setWeekdays((current) =>
                                  event.target.checked
                                    ? [...current, index].sort()
                                    : current.filter(
                                        (value) => value !== index,
                                      ),
                                );
                                setRecurrencePreview([]);
                              }}
                            />
                            {day}
                          </label>
                        ),
                      )}
                    </div>
                  </fieldset>
                  {recurrencePreview.length > 0 && (
                    <div className="trip-style-370-7">
                      <strong>
                        {recurrencePreview.filter((item) => item.create).length}{" "}
                        <Translate text={"trips can be created ·"} />{" "}
                        {
                          recurrencePreview.filter((item) => !item.create)
                            .length
                        }{" "}
                        <Translate text={"skipped"} />
                      </strong>
                      <ul className="trip-style-370-8">
                        {recurrencePreview.map((item) => (
                          <li
                            key={item.date}
                            className={
                              item.create
                                ? "trip-style-370-9"
                                : "trip-style-370-10"
                            }
                          >
                            {item.date} · {item.tripCode}
                            {item.reason ? ` · ${item.reason}` : ""}
                          </li>
                        ))}
                      </ul>
                      <Button
                        className="trip-style-370-11"
                        onClick={() => void generateRecurring()}
                        disabled={saving}
                      >
                        <Translate text={"Create valid trips"} />
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
          <div className="trip-style-371">
            <Button
              onClick={() => void save()}
              disabled={saving || !optionsReady || !recordReady}
            >
              <Save size={15} />
              <LocalizedValue
                value={
                  saving
                    ? "Saving..."
                    : editingId
                      ? "Save changes"
                      : repeatWeekly
                        ? "Preview weekly trips"
                        : "Save trip"
                }
              />
            </Button>
            <Link
              prefetch={false}
              className="button button-secondary"
              href={tripId ? `/dashboard/trips/${tripId}` : "/dashboard/trips"}
            >
              <Translate text="Cancel" />
            </Link>
          </div>
        </Card>
      )}
      {message && (
        <div className="state-message" role="status">
          <strong>
            <LocalizedValue value={message} />
          </strong>
        </div>
      )}
      {error && (
        <div className={cn("state-message state-error")}>
          <strong>{error}</strong>
        </div>
      )}
      {mode === "list" && (
        <DataTable
          mobileCards
          compactCards
          className="ownership-table trip-ownership-table"
          title="Normal trips & tour packages"
          exportRows={(scope) => fetchAllPages((nextPage) => getTrips({
            page: String(nextPage), limit: "100",
            search: scope === "filtered" ? search : "",
            status: scope === "filtered" ? status : "",
            travelDate: scope === "filtered" ? travelDateFilter : "",
            routeId: scope === "filtered" ? routeFilter : "",
            type: scope === "filtered" ? tripType : "",
            visibility,
            ...(scope === "filtered" && branchFilter ? { branchId: branchFilter } : {}),
            ...(scope === "filtered" && employeeFilter ? { employee: employeeFilter } : {}),
          }))}
          deletionResource={can("cancel") && visibility === "active" ? "trips" : undefined}
          onBulkDeleteComplete={() => void load()}
          selectionActions={(selectedRows) => can("create") && selectedRows.length === 1 ? (
            <button type="button" className="data-table-selection-action" onClick={() => setDuplicateTrip(selectedRows[0])}>
              <Copy size={16} /> Duplicate {selectedRows[0].type === "TOUR" ? "tour package" : "normal trip"}
            </button>
          ) : null}
          data={trips}
          rowKey={(trip) => trip.id}
          rowClassName={(trip) =>
            trip.status === "CANCELLED" ? "trip-row-cancelled" : isPastTrip(trip) ? "trip-row-past" : undefined
          }
          loading={loading}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search trip code or route"
          filters={[
            { id: "visibility", label: "Records", value: visibility, onChange: value => {setVisibility(value);setPage(1);}, options:[{value:"active",label:"Active records"},{value:"deleted",label:"Deleted records"},{value:"all",label:"All records"}] },
            {
              id: "branch",
              label: "Branch",
              allLabel: "All branches",
              value: branchFilter,
              onChange: (value) => {
                setBranchFilter(value);
                setPage(1);
              },
              options: branches.map((b) => ({ value: b.id, label: b.name })),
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
            { id:"type", label:"Trip type", value:tripType, onChange:value=>{setTripType(value);setPage(1);}, options:[{value:"TOUR",label:"Tour packages"},{value:"TRANSPORT",label:"Normal trips"}] },
            {
              id: "status",
              label: "Status",
              value: status,
              onChange: setStatus,
              options: [
                "SCHEDULED",
                "IN_PROGRESS",
                "COMPLETED",
                "CANCELLED",
              ].map((value) => ({ value, label: value.replaceAll("_", " ") })),
            },
            {
              id: "date",
              label: "Travel date",
              type: "date",
              value: travelDateFilter,
              onChange: setTravelDateFilter,
            },
            {
              id: "route",
              label: "Route",
              value: routeFilter,
              onChange: setRouteFilter,
              options: routes.map((route) => ({
                value: route.id,
                label: route.name,
              })),
            },
          ]}
          pagination={{
            page,
            pageSize,
            total,
            totalPages: pages,
            onPageChange: setPage,
          }}
          toolbarActions={
            <>
              <details className="trip-drafts-menu">
                <summary>Drafts{drafts.length > 0 ? ` (${drafts.length})` : ""}</summary>
                <div className="trip-drafts-menu-content">
                  <label>Records <select value={draftVisibility} onChange={event => setDraftVisibility(event.target.value)}><option value="active">Active</option><option value="deleted">Deleted</option><option value="all">All</option></select></label>
                  {drafts.length === 0 ? <p>No drafts in this view.</p> : <ul>{drafts.map(draft => {
                    const data = draft.data as { draft?: { routeName?: string; source?: string } };
                    return <li key={draft.id}><div><strong>{data.draft?.routeName || data.draft?.source || draft.tripCode}</strong><span>{draft.deletedAt ? `Deleted ${new Date(draft.deletedAt).toLocaleDateString(formattingLocale)}` : `Saved ${new Date(draft.updatedAt).toLocaleDateString(formattingLocale)}`}</span></div>{draft.deletedAt ? <RestoreRecordButton deletedAt={draft.deletedAt} purgeAt={draft.purgeAt} onRestore={async () => { await restoreTripDraft(draft.id); await load(); }} /> : <><Link className="button button-secondary" href={`/dashboard/trips/new?draft=${encodeURIComponent(draft.id)}`}>Resume</Link><button className="trip-draft-delete" type="button" aria-label={`Delete draft ${draft.tripCode}`} onClick={async () => { if (!window.confirm("Move this draft to Deleted? It can be restored for six months.")) return; await deleteTripDraft(draft.id); await load(); }}>Delete</button></>}</li>;
                  })}</ul>}
                </div>
              </details>
              {can("create") && (
              <Link
                prefetch={false}
                className="button button-primary"
                href="/dashboard/trips/new"
              >
                <Plus size={16} />
                <Translate text="Add trip" />
              </Link>
              )}
            </>
          }
          columns={[
            {
              id: "code",
              header: "Trip & route",
              sortValue: (trip) => `${trip.tripCode} ${trip.route.source} ${trip.route.destination} ${trip.route.name}`,
              render: (trip) => (
                <div className="trip-table-journey">
                  {trip.deletedAt ? <strong>{trip.tripCode}</strong> : <Link prefetch={false} className="text-link" href={`/dashboard/trips/${trip.id}`}><strong>{trip.tripCode}</strong></Link>}
                  {isPastTrip(trip) && trip.status !== "CANCELLED" && <span className="trip-past-label">Past {trip.type === "TOUR" ? "tour package" : "normal trip"}</span>}
                  <span>{trip.route.source} → {trip.route.destination || "Multiple locations"}</span>
                  <small>{trip.route.name}</small>
                </div>
              ),
            },
            {
              id: "type",
              header: "Type",
              render: (trip) =>
                <Badge className={trip.type === "TOUR" ? "trip-type-badge trip-type-tour" : "trip-type-badge trip-type-transport"}>{trip.type === "TOUR" ? "Tour package" : "Normal trip"}</Badge>,
            },
            {
              id: "date",
              header: "Date · time · status",
              sortValue: (trip) => new Date(trip.travelDate),
              render: (trip) =>
                <div className="trip-date-status"><span>{new Date(trip.travelDate).toLocaleDateString(formattingLocale, {
                  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
                })}</span><small>{trip.departureTime ? `${new Date(trip.departureTime).toLocaleTimeString(formattingLocale, { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })} – ${trip.arrivalTime ? new Date(trip.arrivalTime).toLocaleTimeString(formattingLocale, { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "Arrival not set"}` : trip.returnDate ? `Return ${new Date(trip.returnDate).toLocaleDateString(formattingLocale,{day:"numeric",month:"short",timeZone:"UTC"})}` : "Time not set"}</small><Badge className={trip.status === "CANCELLED" ? "trip-status-cancelled" : "trip-status-active"}>{trip.status.replaceAll("_", " ")}</Badge>{isPastTrip(trip) && trip.status !== "CANCELLED" && <Badge className="trip-status-past">Past trip</Badge>}</div>,
            },
            { id: "ownership", header: "Branch · added by", exportValue: (trip) => `${(trip.branchNames ?? [trip.branch.name]).join(", ")} · ${trip.addedBy ?? "Unknown"}`, render: (trip) => <RecordOwnershipCell branchNames={trip.branchNames ?? [trip.branch.name]} addedBy={trip.addedBy} /> },
            {
              id: "resources",
              header: "Bus · driver",
              sortValue: (trip) => `${trip.bus?.busNumber ?? ""} ${trip.driver ? `${trip.driver.firstName} ${trip.driver.lastName}` : ""}`,
              render: (trip) => <div className="trip-table-resources"><span><small>Bus</small>{trip.bus?.busNumber ?? "—"}</span><span><small>Driver</small>{trip.driver ? `${trip.driver.firstName} ${trip.driver.lastName}` : "—"}</span></div>,
            },
            {
              id: "fare",
              header: "Prices",
              sortable: false,
              render: (trip) => <button type="button" className="trip-check-prices" onClick={()=>setPriceTrip(trip)}>Check price</button>,
            },
            {
              id: "actions",
              header: "Actions",
              sortable: false,
              render: (trip) => <div className="table-actions">
                {trip.deletedAt ? (
                  can("cancel") && <RestoreRecordButton deletedAt={trip.deletedAt} purgeAt={trip.purgeAt} onRestore={async()=>{await restoreTransportRecord("trips",trip.id);await load();}} />
                ) : (
                  <>
                    <button
                      type="button"
                      className="button button-secondary record-edit-link"
                      onClick={() => setShareTrip(trip)}
                      title="Share trip/tour via WhatsApp or brochure"
                    >
                      <Share2 size={15} /> Share
                    </button>
                    {can("create") && (
                      <button
                        type="button"
                        className="button button-secondary trip-duplicate-row"
                        onClick={() => setDuplicateTrip(trip)}
                        aria-label={`Duplicate ${trip.tripCode}`}
                      >
                        <Copy size={15} /> Duplicate
                      </button>
                    )}
                    {can("update") ? <EditRecordLink href={`/dashboard/trips/${trip.id}/edit`} /> : "—"}
                  </>
                )}
              </div>,
            },
          ]}
        />
      )}
      {priceTrip && <TripPriceDialog trip={priceTrip} locale={formattingLocale} onClose={() => setPriceTrip(null)} />}
      {duplicateTrip && <DuplicateTripDialog trip={duplicateTrip} onClose={() => setDuplicateTrip(null)} />}
      {shareTrip && <TripShareModal trip={shareTrip} onClose={() => setShareTrip(null)} />}
      {mode !== "list" && !can(editingId ? "update" : "create") && (
        <div className="state-message">
          {t("You do not have permission to change this record.")}
        </div>
      )}
      {mode === "edit" && !recordReady && !error && <RecordSkeleton />}
    </>
  );
  return mode === "list" ? content : <TripWizard tripId={tripId} />;
}
