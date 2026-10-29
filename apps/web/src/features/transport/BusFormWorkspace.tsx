"use client";
import { LocalizedValue } from "../../i18n/LocalizedValue";
import { localizeText } from "../../i18n/errors";
import { Translate } from "../../i18n/Translate";
import { useTranslations } from "../../i18n/LocaleProvider";

import "../../styles/transport.css";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { StepProgress } from "../../ui/StepProgress";
import { FormError } from "../../ui/FormError";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { useStepFocus } from "../../ui/useStepFocus";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BusFront,
  CheckCircle2,
  ClipboardList,
  ImagePlus,
  Upload,
  Snowflake,
  Sun,
  LayoutGrid,
  LoaderCircle,
  Trash2,
} from "lucide-react";
import {
  useConfirmation,
  confirmStatusChange,
} from "../../ui/ConfirmationModal";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { RecordPage } from "../../ui/RecordPage";
import { RecordSkeleton } from "../../ui/Skeleton";
import { cn } from "../../lib/utils";
import { useAuth } from "../auth/components/AuthProvider";
import {
  createBus,
  createOperator,
  getAgencies,
  getBranches,
  getBusById,
  getSeatLayout,
  getOperators,
  getOperator,
  saveSeatLayout,
  uploadBusPhoto,
  updateBus,
  type Branch,
  type Bus,
  type Operator,
} from "../auth/services/api-client";
import {
  createDefaultSeatLayout,
  SeatLayoutEditor,
  type SeatLayoutData,
} from "./SeatLayoutEditor";

const steps = [
  {
    title: "Bus details",
    description: "Identity and assignment",
    icon: BusFront,
  },
  { title: "Seats & coach", description: "Capacity and arrangement", icon: LayoutGrid },
  { title: "Seat layout", description: "Seats and passenger rules", icon: LayoutGrid },
  {
    title: "Features & photos",
    description: "Optional fleet information",
    icon: ImagePlus,
  },
  { title: "Review", description: "Check before saving", icon: ClipboardList },
];
const amenitiesOptions = [
  "Wi-Fi",
  "USB charging",
  "Reading lights",
  "Water bottle",
  "Blanket",
  "Entertainment",
  "GPS tracking",
];

type BusForm = {
  busNumber: string;
  operatorId: string;
  busType: "SEATER" | "SLEEPER" | "SEATER_SLEEPER";
  climate: "AC" | "NON_AC";
  totalSeats: string;
  branchId: string;
  status: string;
  make: string;
  model: string;
  year: string;
  color: string;
  description: string;
  amenities: string[];
  photos: string[];
};
const emptyForm: BusForm = {
  busNumber: "",
  operatorId: "",
  busType: "SEATER",
  climate: "AC",
  totalSeats: "40",
  branchId: "",
  status: "ACTIVE",
  make: "",
  model: "",
  year: "",
  color: "",
  description: "",
  amenities: [],
  photos: [],
};

const inputClass = "bus-form-input";
const labelClass = "bus-form-label";

export function BusFormWorkspace({
  busId,
  initialStep = 0,
  initialAgencyId,
  initialBranchId,
  initialOperatorId,
  onSaved,
  onCancel,
}: {
  busId?: string;
  initialStep?: number;
  initialAgencyId?: string;
  initialBranchId?: string;
  initialOperatorId?: string;
  onSaved?: (bus: Bus) => void;
  onCancel?: () => void;
}) {
  const t = useTranslations();
  const router = useRouter();
  const confirm = useConfirmation();
  const [originalStatus, setOriginalStatus] = useState<string>();
  const { user } = useAuth();
  const editing = Boolean(busId);
  const [form, setForm] = useState<BusForm>({
    ...emptyForm,
    operatorId: initialOperatorId ?? "",
    branchId: initialBranchId ?? user?.branchId ?? "",
  });
  const [createdBusId, setCreatedBusId] = useState("");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [agencies, setAgencies] = useState<{ id: string; name: string }[]>([]);
  const [operators, setOperators] = useState<Operator[]>([]);
  const [showAddOperator, setShowAddOperator] = useState(false);
  const [newOperatorName, setNewOperatorName] = useState("");
  const [creatingOperator, setCreatingOperator] = useState(false);
  const [selectedAgencyId, setSelectedAgencyId] = useState(initialAgencyId ?? "");
  const [layout, setLayout] = useState<SeatLayoutData>(() =>
    createDefaultSeatLayout(40),
  );
  const [noSeats, setNoSeats] = useState(false);
  const [hadSeatSetup, setHadSeatSetup] = useState(false);
  const [showSeatPreview, setShowSeatPreview] = useState(false);
  const [step, setStep] = useState(Math.max(0, Math.min(4, initialStep)));
  const panelRef = useStepFocus(step);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [draggingPhotos, setDraggingPhotos] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadOptions() {
      try {
        if (user?.role === "SUPER_ADMIN") {
          const rows = (await getAgencies()) as { id: string; name: string }[];
          if (!active) return;
          setAgencies(rows);
          setSelectedAgencyId((current) => current || initialAgencyId || rows[0]?.id || "");
          const branchLists = await Promise.all(
            rows.map((agency) => getBranches(agency.id)),
          );
          if (active) setBranches(branchLists.flat() as Branch[]);
        } else if (user?.agencyId) {
          const rows = await getBranches(user.agencyId);
          if (active) setBranches(rows as Branch[]);
        }
      } catch {
        if (active) {
          setBranches([]);
          setError(
            "Unable to load branch options. Refresh the page to try again.",
          );
        }
      }
    }
    void loadOptions();
    return () => {
      active = false;
    };
  }, [user?.agencyId, user?.role, initialAgencyId]);

  useEffect(() => {
    if (user?.role === "SUPER_ADMIN" && !selectedAgencyId) return;
    let active = true;
    getOperators({ agencyId: user?.role === "SUPER_ADMIN" ? selectedAgencyId : undefined })
      .then((result) => { if (active) setOperators(result.data); })
      .catch(() => { if (active) setOperators([]); });
    return () => { active = false; };
  }, [selectedAgencyId, user?.role]);

  useEffect(() => {
    if (!initialOperatorId || editing) return;
    let active = true;
    getOperator(initialOperatorId)
      .then((operator) => {
        if (!active) return;
        setForm((current) => ({ ...current, operatorId: operator.id }));
        if (user?.role === "SUPER_ADMIN") setSelectedAgencyId(operator.agencyId);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [initialOperatorId, editing, user?.role]);

  useEffect(() => {
    if (!busId) return;
    let active = true;
    Promise.all([getBusById(busId), getSeatLayout(busId)])
      .then(([bus, seatLayout]) => {
        if (!active) return;
        setSelectedAgencyId(bus.branch.agencyId ?? user?.agencyId ?? "");
        setOriginalStatus(bus.status);
        setNoSeats(bus.totalSeats === 0);
        setHadSeatSetup(bus.totalSeats > 0);
        setForm({
          busNumber: bus.busNumber,
          operatorId: bus.operatorId ?? "",
          busType: bus.busType as BusForm["busType"],
          climate: bus.climate ?? "AC",
          totalSeats: String(bus.totalSeats),
          branchId: bus.branch.id,
          status: bus.status,
          make: bus.make ?? "",
          model: bus.model ?? "",
          year: bus.year ? String(bus.year) : "",
          color: bus.color ?? "",
          description: bus.description ?? "",
          amenities: bus.amenities ?? [],
          photos: bus.photos ?? [],
        });
        setLayout({ ...seatLayout, seatDetails: seatLayout.seatDetails ?? {} });
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : localizeText("Unable to load bus details"),
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [busId, user?.agencyId]);

  const availableBranches = useMemo(
    () =>
      branches.filter(
        (branch) =>
          user?.role !== "SUPER_ADMIN" || branch.agencyId === selectedAgencyId,
      ),
    [branches, selectedAgencyId, user?.role],
  );
  const defaultBranch =
    availableBranches.find(
      (branch) => branch.id === user?.branchId && branch.status !== "INACTIVE",
    ) ?? availableBranches.find((branch) => branch.status !== "INACTIVE");
  const effectiveBranchId = form.branchId || defaultBranch?.id || "";
  const setField = <K extends keyof BusForm>(key: K, value: BusForm[K]) => {
    setError("");
    setForm((current) => ({ ...current, [key]: value }));
  };
  function selectCoachType(type: BusForm["busType"]) {
    setField("busType", type);
    const count = Number(form.totalSeats) || 40;
    const columns = layout.columns;
    setLayout((current) => ({
      ...current,
      seatDetails: Object.fromEntries(Array.from({ length: count }, (_, index) => {
        const kind = type === "SEATER" || (type === "SEATER_SLEEPER" && index < Math.ceil(count / 2))
          ? "SINGLE"
          : index % 2 === 0 ? "SLEEPER_LOWER" : "SLEEPER_UPPER";
        return [`${String.fromCharCode(65 + Math.floor(index / columns))}${(index % columns) + 1}`, { type: kind, restriction: "ALL" }];
      })),
    }));
  }

  function validateDetails() {
    const missing = [
      [form.busNumber, "Bus number"],
      [form.operatorId, "Operator"],
      ...(!noSeats ? [[form.totalSeats, "Seat count"]] : []),
    ].find(([value]) => !value.trim());
    if (missing) {
      setError(`${missing[1]} is required.`);
      return false;
    }
    if (!effectiveBranchId) {
      setError(
        "No branch is available for this agency. Add an active branch before saving a bus.",
      );
      return false;
    }
    if (!noSeats && (
      Number(form.totalSeats) < 1 ||
      !Number.isInteger(Number(form.totalSeats)) ||
      Number(form.totalSeats) > 1000
    )) {
      setError(localizeText("Enter a seat count from 1 to 1,000."));
      return false;
    }
    setError("");
    return true;
  }

  async function addOperator() {
    const name = newOperatorName.trim();
    if (!name || creatingOperator) return;
    setCreatingOperator(true);
    setError("");
    try {
      const operator = await createOperator({
        name,
        ...(user?.role === "SUPER_ADMIN" ? { agencyId: selectedAgencyId } : {}),
      });
      setOperators((current) => [...current, operator].sort((a, b) => a.name.localeCompare(b.name)));
      setField("operatorId", operator.id);
      setNewOperatorName("");
      setShowAddOperator(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to add operator");
    } finally {
      setCreatingOperator(false);
    }
  }

  function validateFeatures() {
    if (
      form.year &&
      (!Number.isInteger(Number(form.year)) ||
        Number(form.year) < 1950 ||
        Number(form.year) > 2100)
    ) {
      setError(localizeText("Enter a valid manufacturing year."));
      return false;
    }
    return true;
  }

  function nextStep() {
    if (step === 0 && !validateDetails()) return;
    if (step === 3 && !validateFeatures()) return;
    setError("");
    setStep((current) => current === 1 && noSeats ? 3 : Math.min(steps.length - 1, current + 1));
  }

  async function uploadPhotos(files: FileList | File[]) {
    const images = Array.from(files);
    if (!images.length) return;
    if (form.photos.length + images.length > 12) {
      setError("You can add up to 12 bus photos.");
      return;
    }
    if (images.some((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024)) {
      setError("Use JPEG, PNG, or WebP images up to 8 MB each.");
      return;
    }
    setUploadingPhotos(true);
    setError("");
    try {
      const uploaded: string[] = [];
      for (const file of images) uploaded.push(await uploadBusPhoto(file));
      setField("photos", [...form.photos, ...uploaded]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Image upload failed.");
    } finally {
      setUploadingPhotos(false);
    }
  }

  async function save() {
    if (
      saving ||
      !(
        user?.role === "SUPER_ADMIN" ||
        user?.permissions.includes(editing ? "bus:update" : "bus:create")
      )
    )
      return;
    if (!validateDetails()) {
      setStep(0);
      return;
    }
    if (!validateFeatures()) {
      setStep(3);
      return;
    }
    if (
      !(await confirmStatusChange(
        confirm,
        form.busNumber,
        originalStatus,
        form.status,
      ))
    )
      return;
    setSaving(true);
    setError("");
    const payload = {
      busNumber: form.busNumber.trim(),
      operatorId: form.operatorId || null,
      busType: form.busType,
      climate: form.climate,
      totalSeats: noSeats ? 0 : Number(form.totalSeats),
      branchId: effectiveBranchId,
      status: form.status,
      ...(user?.role === "SUPER_ADMIN" ? { agencyId: selectedAgencyId } : {}),
      make: form.make.trim() || null,
      model: form.model.trim() || null,
      year: form.year ? Number(form.year) : null,
      color: form.color.trim() || null,
      description: form.description.trim() || null,
      amenities: form.amenities,
      photos: form.photos,
    };
    try {
      let savedId = busId || createdBusId;
      let savedBus: Bus | undefined;
      if (savedId) savedBus = await updateBus(savedId, payload);
      else {
        savedBus = await createBus(payload);
        savedId = savedBus.id;
        setCreatedBusId(savedId);
      }
      if (!noSeats) await saveSeatLayout(savedId!, layout);
      if (onSaved) { onSaved(await getBusById(savedId!)); return; }
      router.push(`/dashboard/buses/${savedId}`);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to save bus"),
      );
    } finally {
      setSaving(false);
    }
  }

  if (!(
    user?.role === "SUPER_ADMIN" ||
    user?.permissions.includes(editing ? "bus:update" : "bus:create")
  ))
    return (
      <Card>
        <p>You do not have permission to change this record.</p>
        <Link className="text-link" href="/dashboard/buses">
          Back to buses
        </Link>
      </Card>
    );

  if (loading)
    return (
      <Card>
        <RecordSkeleton />
      </Card>
    );

  return (
    <RecordPage
      title={editing ? "Edit bus" : "Add a bus"}
      description={
        editing
          ? "Update vehicle information, photos, or passenger layout."
          : "Set up the vehicle, add optional fleet details, then map its seats."
      }
      backHref={busId ? `/dashboard/buses/${busId}` : "/dashboard/buses"}
      backLabel={busId ? "Back to details" : "Back to list"}
      eyebrow={editing ? "Edit vehicle" : "New vehicle"}
    >
      <Card className="bus-form-style-218 bus-form-workspace">
        <StepProgress
          steps={steps}
          current={step}
          label="Bus setup steps"
          busy={saving}
          onStepChange={(index) => {
            if (noSeats && index === 2) return;
            setError("");
            setStep(index);
          }}
        />
        <div ref={panelRef} className="bus-form-style-237 step-form-panel">
          <ValidatedForm
            key={step}
            onSubmit={(event) => {
              event.preventDefault();
              if (step < 4) nextStep();
              else void save();
            }}
          >
            <FormError message={error} />
            {step === 0 && (
              <section
                className="bus-form-style-241"
                aria-labelledby="bus-details-heading"
              >
                <div>
                  <h2 id="bus-details-heading" className="bus-form-style-242">
                    <Translate text={"Vehicle and assignment"} />
                  </h2>
                  <p className="bus-form-style-242-2">
                    <Translate
                      text={
                        "Enter the identifiers needed to add a vehicle to the fleet."
                      }
                    />
                  </p>
                </div>
                {user?.role === "SUPER_ADMIN" && (
                  <label className={labelClass}>
                    <Translate text={"Agency"} />{" "}
                    <span className="bus-form-style-243">*</span>
                    <select
                      required
                      className={inputClass}
                      value={selectedAgencyId}
                      onChange={(event) => {
                        setOperators([]);
                        setSelectedAgencyId(event.target.value);
                        setField("branchId", "");
                        setField("operatorId", "");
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
                <div className="bus-form-style-244">
                  <label className={labelClass}>
                    <Translate text={"Bus number"} />{" "}
                    <span className="bus-form-style-245">*</span>
                    <input
                      required
                      className={inputClass}
                      value={form.busNumber}
                      onChange={(event) =>
                        setField("busNumber", event.target.value)
                      }
                      placeholder="e.g. AT-204"
                      autoComplete="off"
                    />
                  </label>
                  <div className={labelClass}>
                    <label htmlFor="bus-operator"><Translate text={"Operator"} /> <span className="bus-form-style-245">*</span></label>
                    <select id="bus-operator" className={inputClass} required value={form.operatorId} onChange={(event) => {
                      if (event.target.value === "__add_operator__") {
                        setShowAddOperator(true);
                        return;
                      }
                      setShowAddOperator(false);
                      setField("operatorId", event.target.value);
                    }}>
                      <option value=""><Translate text={"Select an operator"} /></option>
                      {(user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:create")) && <option value="__add_operator__">＋ {t("Add new operator")}</option>}
                      {operators.map((operator) => <option key={operator.id} value={operator.id}>{operator.name}</option>)}
                    </select>
                    {showAddOperator && (
                      <div className="bus-operator-quick-add">
                        <input className={inputClass} value={newOperatorName} onChange={(event) => setNewOperatorName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void addOperator(); } }} placeholder={t("Operator name")} aria-label={t("Operator name")} maxLength={160} autoFocus />
                        <Button type="button" onClick={() => void addOperator()} loading={creatingOperator} disabled={!newOperatorName.trim()}><Translate text={"Save operator"} /></Button>
                        <button type="button" className="text-link" onClick={() => { setShowAddOperator(false); setNewOperatorName(""); }}><Translate text={"Cancel"} /></button>
                      </div>
                    )}
                    {!operators.length && <small className="record-help"><Translate text={"No operators yet. Add an operator, then assign it to this bus."} /></small>}
                  </div>
                  <fieldset className="bus-climate-field">
                    <legend>Bus type</legend>
                    <div className="bus-climate-options">
                      {(["AC", "NON_AC"] as const).map((climate) => (
                        <button key={climate} type="button" aria-pressed={form.climate === climate} className={form.climate === climate ? "active" : ""} onClick={() => setField("climate", climate)}>
                          {climate === "AC" ? <Snowflake size={18} /> : <Sun size={18} />}
                          {climate === "AC" ? "AC" : "Non-AC"}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  <label className={labelClass}>
                    <span className="field-caption">
                      <Translate text={"Branch"} /> <span className="record-optional">(Optional)</span>
                    </span>
                    <select
                      className={inputClass}
                      value={form.branchId}
                      onChange={(event) =>
                        setField("branchId", event.target.value)
                      }
                    >
                      <option value="">
                        {defaultBranch
                          ? `Optional · Default (${defaultBranch.name})`
                          : "Optional · Default agency branch"}
                      </option>
                      {availableBranches.map((branch) => (
                        <option key={branch.id} value={branch.id}>
                          {branch.name}
                        </option>
                      ))}
                    </select>
                    <small className="record-help">
                      Branch assignment is optional. Leave blank to automatically use{" "}
                      {defaultBranch?.name ? `"${defaultBranch.name}"` : "the default branch"}.
                    </small>
                  </label>
                  {editing && (
                    <label className={labelClass}>
                      <Translate text={"Status"} />
                      <select
                        className={inputClass}
                        value={form.status}
                        onChange={(event) =>
                          setField("status", event.target.value)
                        }
                      >
                        <option value="ACTIVE">
                          <Translate text={"Active"} />
                        </option>
                        <option value="INACTIVE">
                          <Translate text={"Inactive"} />
                        </option>
                      </select>
                    </label>
                  )}
                </div>
              </section>
            )}

            {step === 1 && (
              <section className="bus-form-style-257" aria-labelledby="bus-seating-heading">
                <div>
                  <h2 id="bus-seating-heading" className="bus-form-style-258">Seats and coach layout</h2>
                  <p className="bus-form-style-258-2">Optional setup. Choose a seat count or define rows and positions; changing seater/sleeper style never changes the count.</p>
                </div>
                <label className="bus-no-seats-choice">
                  <input type="checkbox" checked={noSeats} disabled={editing && hadSeatSetup} onChange={(event) => {
                    const skip = event.target.checked;
                    setNoSeats(skip);
                    setShowSeatPreview(false);
                    if (skip) setField("totalSeats", "0");
                    else { setField("totalSeats", "40"); setLayout(createDefaultSeatLayout(40)); }
                  }} />
                  <span><strong>Set up seats later</strong><small>Save this bus without seats. Add capacity and a seat map before assigning it to a trip.</small></span>
                </label>
                {!noSeats && <>
                <div className="bus-seating-config">
                  <label className={labelClass}>Total seats / berths (optional)
                    <input className={inputClass} type="number" min="1" max="1000" value={form.totalSeats} onChange={(event) => {
                      const count = Math.max(1, Number(event.target.value) || 1);
                      setField("totalSeats", event.target.value);
                      setLayout((current) => ({ ...current, rows: Math.max(1, Math.ceil(count / current.columns)) }));
                    }} />
                  </label>
                  <label className={labelClass}>Rows (optional)
                    <input className={inputClass} type="number" min="1" max="125" value={layout.rows} onChange={(event) => {
                      const rows = Math.max(1, Number(event.target.value) || 1);
                      setLayout((current) => ({ ...current, rows }));
                      setField("totalSeats", String(rows * layout.columns));
                    }} />
                  </label>
                  <label className={labelClass}>Seats per row (optional)
                    <input className={inputClass} type="number" min="1" max="8" value={layout.columns} onChange={(event) => {
                      const columns = Math.max(1, Math.min(8, Number(event.target.value) || 1));
                      setLayout((current) => ({ ...current, columns }));
                      setField("totalSeats", String(layout.rows * columns));
                    }} />
                  </label>
                </div>
                <fieldset className="bus-climate-field"><legend>Seat arrangement (optional)</legend><div className="bus-climate-options">
                  <button type="button" aria-pressed={form.busType === "SEATER"} className={form.busType === "SEATER" ? "active" : ""} onClick={() => selectCoachType("SEATER")}>Seater</button>
                  <button type="button" aria-pressed={form.busType === "SLEEPER"} className={form.busType === "SLEEPER" ? "active" : ""} onClick={() => selectCoachType("SLEEPER")}>Sleeper</button>
                  <button type="button" aria-pressed={form.busType === "SEATER_SLEEPER"} className={form.busType === "SEATER_SLEEPER" ? "active" : ""} onClick={() => selectCoachType("SEATER_SLEEPER")}>Seater + sleeper</button>
                </div></fieldset>
                <div className="bus-seat-calculation" aria-live="polite">
                  <strong>{layout.rows} rows × {layout.columns} positions = {layout.rows * layout.columns} spaces</strong>
                  <span>{form.totalSeats || 0} seats / berths planned · {Math.max(0, layout.rows * layout.columns - (Number(form.totalSeats) || 0))} unused spaces</span>
                </div>
                <button type="button" className="button button-secondary bus-seat-preview-toggle" aria-expanded={showSeatPreview} onClick={() => setShowSeatPreview((value) => !value)}>{showSeatPreview ? "Hide seat preview" : "Preview seats"}</button>
                {showSeatPreview && <div className="bus-seat-preview"><SeatLayoutEditor totalSeats={Number(form.totalSeats) || 1} value={layout} onChange={setLayout} showGeometryControls={false} /></div>}
                </>}
              </section>
            )}

            {step === 3 && (
              <section
                className="bus-form-style-257"
                aria-labelledby="bus-features-heading"
              >
                <div>
                  <h2 id="bus-features-heading" className="bus-form-style-258">
                    <Translate text={"Fleet details and photos"} />
                  </h2>
                  <p className="bus-form-style-258-2">
                    <Translate
                      text={
                        "Everything on this step is optional. Add useful specifications, features, and bus photos."
                      }
                    />
                  </p>
                </div>
                <div className="bus-form-style-259">
                  <label className={labelClass}>
                    <Translate text={"Manufacturer"} />
                    <input
                      className={inputClass}
                      value={form.make}
                      onChange={(event) => setField("make", event.target.value)}
                      placeholder="Volvo"
                    />
                  </label>
                  <label className={labelClass}>
                    <Translate text={"Model"} />
                    <input
                      className={inputClass}
                      value={form.model}
                      onChange={(event) =>
                        setField("model", event.target.value)
                      }
                      placeholder="9400 B8R"
                    />
                  </label>
                  <label className={labelClass}>
                    <Translate text={"Year"} />
                    <input
                      className={inputClass}
                      type="number"
                      min="1950"
                      max="2100"
                      value={form.year}
                      onChange={(event) => setField("year", event.target.value)}
                      placeholder="2025"
                    />
                  </label>
                  <label className={labelClass}>
                    <Translate text={"Color"} />
                    <input
                      className={inputClass}
                      value={form.color}
                      onChange={(event) =>
                        setField("color", event.target.value)
                      }
                      placeholder="White / blue"
                    />
                  </label>
                </div>
                <label className={labelClass}>
                  <Translate text={"Description"} />{" "}
                  <span className="bus-form-style-265">
                    <Translate text={"Optional"} />
                  </span>
                  <textarea
                    aria-label={`${t("Description")} (${t("Optional")})`}
                    className={cn(inputClass, "bus-form-style-265-2")}
                    maxLength={2000}
                    value={form.description}
                    onChange={(event) =>
                      setField("description", event.target.value)
                    }
                    placeholder="Notes about the vehicle, configuration, or service class"
                  />
                </label>
                <fieldset>
                  <legend className="bus-form-style-267">
                    <Translate text={"Amenities"} />{" "}
                    <span className="bus-form-style-267-2">
                      <Translate text={"Optional"} />
                    </span>
                  </legend>
                  <div className="bus-form-style-268">
                    {amenitiesOptions.map((amenity) => (
                      <label
                        key={amenity}
                        className={cn(
                          "bus-form-style-269",
                          form.amenities.includes(amenity)
                            ? "bus-form-style-269-2"
                            : "bus-form-style-269-3",
                        )}
                      >
                        <input
                          type="checkbox"
                          className="bus-form-style-269-4"
                          checked={form.amenities.includes(amenity)}
                          onChange={(event) =>
                            setField(
                              "amenities",
                              event.target.checked
                                ? [...form.amenities, amenity]
                                : form.amenities.filter(
                                    (item) => item !== amenity,
                                  ),
                            )
                          }
                        />
                        {amenity}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="bus-form-style-272">
                  <label htmlFor="bus-photo-files" className="bus-photo-dropzone" onDragOver={(event) => { event.preventDefault(); setDraggingPhotos(true); }} onDragLeave={() => setDraggingPhotos(false)} onDrop={(event) => { event.preventDefault(); setDraggingPhotos(false); void uploadPhotos(event.dataTransfer.files); }} data-dragging={draggingPhotos}>
                    <Upload size={24} />
                    <strong>{uploadingPhotos ? "Uploading photos…" : "Drop bus photos here or choose files"}</strong>
                    <span>JPEG, PNG, or WebP · up to 8 MB each · 12 photos maximum</span>
                    <input id="bus-photo-files" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploadingPhotos} onChange={(event) => { if (event.target.files) void uploadPhotos(event.target.files); event.currentTarget.value = ""; }} />
                  </label>
                  {form.photos.length > 0 ? (
                    <div className="bus-form-style-275">
                      {form.photos.map((photo, index) => (
                        <figure
                          key={photo}
                          className="group bus-form-style-275-2"
                        >
                          <img
                            loading="lazy"
                            decoding="async"
                            src={photo}
                            alt={`Bus photo ${index + 1}`}
                            className="bus-form-style-275-3"
                          />
                          <figcaption className="bus-form-style-275-4">
                            <Translate text={"Photo"} /> {index + 1}
                          </figcaption>
                          <button
                            type="button"
                            aria-label={`Remove bus photo ${index + 1}`}
                            onClick={async () => {
                              if (
                                await confirm({
                                  title: "Remove photo?",
                                  description: `Remove photo ${index + 1} from this bus? Save the bus to apply this change.`,
                                  confirmLabel: "Remove",
                                  destructive: true,
                                })
                              )
                                setField(
                                  "photos",
                                  form.photos.filter(
                                    (value) => value !== photo,
                                  ),
                                );
                            }}
                            className="bus-form-style-275-5 button-destructive"
                            style={{ background: "#dc2626", color: "#fff", borderColor: "#b91c1c" }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </figure>
                      ))}
                    </div>
                  ) : (
                    <div className="bus-form-style-275-6">
                      <ImagePlus size={18} />{" "}
                      <Translate text={"No bus photos added"} />
                    </div>
                  )}
                </div>
              </section>
            )}

            {step === 2 && (
              <section
                className="bus-form-style-280"
                aria-labelledby="seat-layout-heading"
              >
                <div>
                  <h2 id="seat-layout-heading" className="bus-form-style-280-2">
                    <Translate text={"Seat layout"} />
                  </h2>
                  <p className="bus-form-style-280-3">
                    <Translate
                      text={
                        "Map each seat or berth. This layout will be saved with the bus."
                      }
                    />
                  </p>
                </div>
                <SeatLayoutEditor
                  totalSeats={Number(form.totalSeats) || 40}
                  value={layout}
                  onChange={setLayout}
                  showGeometryControls={false}
                />
              </section>
            )}

            {step === 4 && (
              <section
                className="bus-form-style-283"
                aria-labelledby="bus-review-heading"
              >
                <div>
                  <h2 id="bus-review-heading" className="bus-form-style-284">
                    <Translate text={"Review bus setup"} />
                  </h2>
                  <p className="bus-form-style-284-2">
                    <Translate
                      text={
                        "Confirm the required details and the seat plan before saving."
                      }
                    />
                  </p>
                </div>
                <div className="bus-form-style-285">
                  <div className="bus-form-style-286">
                    <div className="bus-form-style-286-2">
                      <div>
                        <p className="bus-form-style-286-3">
                          <Translate text={"Vehicle"} />
                        </p>
                        <h3 className="bus-form-style-286-4">
                          {form.busNumber || "Bus number not set"}
                        </h3>
                      </div>
                      <Badge>{form.status}</Badge>
                    </div>
                    <dl className="bus-form-style-286-5">
                      <div>
                        <dt className="bus-form-style-286-8">
                          <Translate text={"Type"} />
                        </dt>
                        <dd className="bus-form-style-286-9">
                          {form.climate === "AC" ? "AC" : "Non-AC"} · {form.busType.replaceAll("_", " + ")}
                        </dd>
                      </div>
                      <div>
                        <dt className="bus-form-style-286-10">
                          <Translate text={"Seats"} />
                        </dt>
                        <dd className="bus-form-style-286-11">
                          {form.totalSeats}
                        </dd>
                      </div>
                      <div>
                        <dt className="bus-form-style-286-12">
                          <Translate text={"Branch"} />
                        </dt>
                        <dd className="bus-form-style-286-13">
                          {availableBranches.find(
                            (branch) => branch.id === effectiveBranchId,
                          )?.name ?? "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="bus-form-style-286-14">
                          <Translate text={"Make / model"} />
                        </dt>
                        <dd className="bus-form-style-286-15">
                          {[form.make, form.model].filter(Boolean).join(" ") ||
                            "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="bus-form-style-286-16">
                          <Translate text={"Year / color"} />
                        </dt>
                        <dd className="bus-form-style-286-17">
                          {[form.year, form.color]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <div className="bus-form-style-287">
                    <p className="bus-form-style-287-2">
                      <Translate text={"Seat plan"} />
                    </p>
                    <div className="bus-form-style-287-3">
                      <strong className="bus-form-style-287-4">
                        {form.totalSeats}
                      </strong>
                      <span className="bus-form-style-287-5">
                        <Translate text={"seats / berths"} />
                      </span>
                    </div>
                    <p className="bus-form-style-287-6">{noSeats ? "Seat setup postponed. Add seats before assigning this bus to a trip." : <>{layout.rows} <Translate text={"rows ·"} /> {layout.columns} <Translate text={"positions per row ·"} /> {Number(form.totalSeats) - layout.disabledSeats.length} <Translate text={"available"} /></>}</p>
                    <p className="bus-form-style-287-7">
                      <LocalizedValue
                        value={
                          form.amenities.length
                            ? form.amenities.join(" · ")
                            : "No optional amenities added"
                        }
                      />
                    </p>
                    <p className="bus-form-style-287-8">
                      {form.photos.length}{" "}
                      <LocalizedValue
                        value={
                          form.photos.length === 1 ? "bus photo" : "bus photos"
                        }
                      />
                    </p>
                  </div>
                </div>
                {form.photos.length > 0 && (
                  <div className="bus-form-style-289">
                    {form.photos.map((photo, index) => (
                      <img
                        loading="lazy"
                        decoding="async"
                        key={photo}
                        src={photo}
                        alt={`Bus photo ${index + 1}`}
                        className="bus-form-style-289-2"
                      />
                    ))}
                  </div>
                )}
                <div className="bus-form-style-290">
                  <CheckCircle2 size={17} />{" "}
                  <LocalizedValue
                    value={
                      editing
                        ? "Changes will update this bus record."
                        : noSeats
                          ? "The bus will be saved without seats. Add them before scheduling a trip."
                          : "The bus and its seat map will be saved together."
                    }
                  />
                </div>
              </section>
            )}

            <div className="bus-form-style-294">
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                      step === 0
                    ? onCancel ? onCancel() : router.push(
                        busId
                          ? `/dashboard/buses/${busId}`
                          : "/dashboard/buses",
                      )
                    : setStep((current) => current === 3 && noSeats ? 1 : current - 1)
                }
                disabled={saving}
              >
                <ArrowLeft size={16} />{" "}
                <LocalizedValue value={step === 0 ? "Cancel" : "Back"} />
              </Button>
              <div className="bus-form-style-296">
                {step < steps.length - 1 ? (
                  <Button type="submit">
                    <LocalizedValue
                      value={
                        step === 0
                          ? "Continue to seats"
                          : step === 1
                            ? noSeats ? "Continue to details" : "Continue to seat layout"
                            : step === 2
                              ? "Continue to details"
                              : "Review bus"
                      }
                    />{" "}
                    <ArrowRight size={16} />
                  </Button>
                ) : (
                  <Button type="submit" disabled={saving}>
                    {saving ? (
                      <>
                        <LoaderCircle
                          className="bus-form-style-297"
                          size={16}
                        />{" "}
                        <Translate text={"Saving bus…"} />
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={16} />{" "}
                        <LocalizedValue
                          value={editing ? "Save bus changes" : "Save bus"}
                        />
                      </>
                    )}
                  </Button>
                )}
              </div>
            </div>
          </ValidatedForm>
        </div>
      </Card>
    </RecordPage>
  );
}
