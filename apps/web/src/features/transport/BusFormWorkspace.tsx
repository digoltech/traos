"use client";
import { LocalizedValue } from "../../i18n/LocalizedValue";
import { localizeText } from "../../i18n/errors";
import { Translate } from "../../i18n/Translate";
import { useTranslations } from "../../i18n/LocaleProvider";

import "../../styles/transport.css";
import "../../styles/trip-wizard.css";
import "../../styles/bus-wizard.css";

import { useEffect, useMemo, useRef, useState } from "react";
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
  Armchair, BedDouble, Wifi, Plug, Lightbulb, GlassWater, Tv, MapPin, Layers,
  Expand, X,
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
import { BranchMultiSelect } from "../../ui/BranchMultiSelect";
import { cn } from "../../lib/utils";
import { useAuth } from "../auth/components/AuthProvider";
import {
  createBus,
  busPhotoUrl,
  getAgencies,
  getBranches,
  getBusById,
  getSeatLayout,
  getOperator,
  getOperators,
  saveSeatLayout,
  uploadBusPhoto,
  updateBus,
  type Branch,
  type Bus,
  type Operator,
} from "../auth/services/api-client";
import { SeatGlyph, SeatMap } from "./SeatMap";
import { AddOperatorModal } from "./AddOperatorModal";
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
  { title: "Bus layout items", description: "Entrances, exits and storage", icon: LayoutGrid },
  {
    title: "Features & photos",
    description: "Optional fleet information",
    icon: ImagePlus,
  },
  { title: "Review", description: "Check before saving", icon: ClipboardList },
];
const amenityIcons = [Wifi, Plug, Lightbulb, GlassWater, Layers, Tv, MapPin];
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
  branchIds: string[];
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
  branchIds: [],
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
  const canCreateOperator =
    user?.role === "SUPER_ADMIN" || Boolean(user?.permissions.includes("bus:create"));
  const editing = Boolean(busId);
  const [form, setForm] = useState<BusForm>({
    ...emptyForm,
    operatorId: (initialOperatorId && initialOperatorId.toLowerCase() !== "self") ? initialOperatorId : "",
    branchId: initialBranchId ?? user?.branchId ?? "",
    branchIds: [initialBranchId ?? user?.branchId ?? ""].filter(Boolean),
  });
  const [createdBusId, setCreatedBusId] = useState("");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [agencies, setAgencies] = useState<{ id: string; name: string }[]>([]);
  const [operators, setOperators] = useState<Operator[]>([]);
  const [operatorsLoading, setOperatorsLoading] = useState(false);
  const [showAddOperator, setShowAddOperator] = useState(false);
  const [selectedAgencyId, setSelectedAgencyId] = useState(initialAgencyId ?? "");
  useEffect(() => {
    const agencyId = selectedAgencyId || user?.agencyId;
    if (!agencyId) { setOperators([]); setOperatorsLoading(false); return; }
    let active = true;
    setOperators([]);
    setOperatorsLoading(true);
    (async () => {
      const rows: Operator[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const result = await getOperators({ agencyId, page: String(page), limit: "100" });
        rows.push(...result.data);
        totalPages = result.meta.totalPages;
        page++;
      } while (page <= totalPages && active);
      if (active) setOperators(rows);
    })().catch(() => { if (active) setError("Unable to load operators."); })
      .finally(() => { if (active) setOperatorsLoading(false); });
    return () => { active = false; };
  }, [selectedAgencyId, user?.agencyId]);
  const [layout, setLayout] = useState<SeatLayoutData>(() =>
    createDefaultSeatLayout(40),
  );
  const [allowSeaterBerths, setAllowSeaterBerths] = useState(false);
  const [itemType, setItemType] = useState("Bus entrance");
  const [customItem, setCustomItem] = useState("");
  const [itemDeck, setItemDeck] = useState<"LOWER" | "UPPER">("LOWER");
  const [itemRow, setItemRow] = useState(1);
  const [itemSide, setItemSide] = useState<"LEFT" | "AISLE" | "RIGHT">("LEFT");
  const [step, setStepState] = useState(Math.max(0, Math.min(5, initialStep)));
  const [showSeatPreview, setShowSeatPreview] = useState(false);
  const [error, setError] = useState("");
  const previewCloseRef = useRef<HTMLButtonElement>(null);
  const previewDialogRef = useRef<HTMLElement>(null);
  const [draftReady, setDraftReady] = useState(false);
  const draftCompleted = useRef(false);
  const draftKey = `traos:bus-draft:${user?.id ?? ""}`;
  const standaloneNew = !editing && !onSaved;
  const setStep = (next: number | ((current: number) => number)) => {
    const target = typeof next === "function" ? next(step) : next;
    setStepState(target);
    if (standaloneNew) {
      const url = new URL(window.location.href);
      url.searchParams.set("step", String(target + 1));
      window.history.pushState(null, "", url);
    }
  };

  useEffect(() => {
    if (!showSeatPreview) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowSeatPreview(false);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = previewDialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    previewCloseRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus();
    };
  }, [showSeatPreview]);

  useEffect(() => {
    if (!standaloneNew || !user?.id) return;
    try {
      const draft = JSON.parse(sessionStorage.getItem(draftKey) || "null");
      if (draft) {
        // Restore a persisted browser draft when the wizard mounts.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setForm({ ...draft.form, branchIds: Array.isArray(draft.form?.branchIds) ? draft.form.branchIds : draft.form?.branchId ? [draft.form.branchId] : [] });
        setLayout(draft.layout);
        setSelectedAgencyId(draft.selectedAgencyId || "");
        setAllowSeaterBerths(Boolean(draft.allowSeaterBerths));
        setCreatedBusId(draft.createdBusId || "");
      }
      const requested = Number(new URL(window.location.href).searchParams.get("step"));
      if (draft && Number.isInteger(requested) && requested >= 1 && requested <= steps.length) setStepState(requested - 1);
      else {
        const url = new URL(window.location.href);
        url.searchParams.set("step", "1");
        window.history.replaceState(null, "", url);
      }
    } catch {
      sessionStorage.removeItem(draftKey);
    }
    setDraftReady(true);
    const onPopState = () => {
      const requested = Number(new URL(window.location.href).searchParams.get("step"));
      if (Number.isInteger(requested) && requested >= 1 && requested <= steps.length) setStepState(requested - 1);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [standaloneNew, user?.id, draftKey]);

  useEffect(() => {
    if (!standaloneNew || !draftReady || draftCompleted.current) return;
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ form, layout, selectedAgencyId, allowSeaterBerths, createdBusId }));
    } catch {
      // Report browser storage failures to the person filling this draft.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError("Unable to save your draft in this browser. Your changes may be lost if you refresh.");
    }
  }, [standaloneNew, draftReady, draftKey, form, layout, selectedAgencyId, allowSeaterBerths, createdBusId]);
  const panelRef = useStepFocus(step);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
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
    if (!initialOperatorId || editing || initialOperatorId.toLowerCase() === "self") return;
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
        setForm({
          busNumber: bus.busNumber,
          operatorId: bus.operatorId ?? "",
          busType: bus.busType as BusForm["busType"],
          climate: bus.climate ?? "AC",
          totalSeats: String(bus.totalSeats),
          branchId: bus.branch.id,
          branchIds: bus.branchIds?.length ? bus.branchIds : [bus.branch.id],
          status: bus.status,
          make: bus.make ?? "",
          model: bus.model ?? "",
          year: bus.year ? String(bus.year) : "",
          color: bus.color ?? "",
          description: bus.description ?? "",
          amenities: bus.amenities ?? [],
          photos: (bus.photos ?? []).map(busPhotoUrl),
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
  const effectiveBranchId =
    (form.branchId && availableBranches.some((branch) => branch.id === form.branchId)
      ? form.branchId
      : defaultBranch?.id) ?? "";
  const validSelectedBranchIds = form.branchIds.filter((id) =>
    availableBranches.some((branch) => branch.id === id),
  );
  const effectiveBranchIds = validSelectedBranchIds.length
    ? validSelectedBranchIds
    : effectiveBranchId
      ? [effectiveBranchId]
      : [];
  const mixedTotal = Number(form.totalSeats) || 0;
  const mixedSeaterCount = Array.from({ length: mixedTotal }, (_, index) => {
    const name = `${String.fromCharCode(65 + Math.floor(index / layout.columns))}${index % layout.columns + 1}`;
    const type = layout.seatDetails[name]?.type;
    return type ? type === "SINGLE" || type === "DOUBLE" : index < Math.ceil(mixedTotal / 2);
  }).filter(Boolean).length;
  const mixedSleeperCount = mixedTotal - mixedSeaterCount;
  const hasUpperDeck = form.busType !== "SEATER" && Array.from({ length: mixedTotal }, (_, index) => {
    const name = `${String.fromCharCode(65 + Math.floor(index / layout.columns))}${index % layout.columns + 1}`;
    return layout.seatDetails[name]?.type === "SLEEPER_UPPER";
  }).some(Boolean);
  const selectedItemDeck = hasUpperDeck ? itemDeck : "LOWER";
  const setField = <K extends keyof BusForm>(key: K, value: BusForm[K]) => {
    setError("");
    setForm((current) => ({ ...current, [key]: value }));
  };
  function changeMixedCount(kind: "seater" | "sleeper", raw: string) {
    const other = kind === "seater" ? mixedSleeperCount : mixedSeaterCount;
    const requested = Number(raw);
    const changed = Math.min(Math.max(0, Number.isFinite(requested) ? Math.trunc(requested) : 0), Math.max(0, layout.columns * 26 - other));
    const seaterCount = kind === "seater" ? changed : mixedSeaterCount;
    const total = seaterCount + (kind === "sleeper" ? changed : mixedSleeperCount);
    const berths = layout.mapData?.berths?.length ? layout.mapData.berths : ["LOWER", "UPPER"];
    setField("totalSeats", String(total));
    setLayout((current) => {
      const names = Array.from({ length: total }, (_, index) => `${String.fromCharCode(65 + Math.floor(index / current.columns))}${index % current.columns + 1}`);
      return {
        ...current,
        rows: Math.max(1, Math.ceil(total / current.columns)),
        disabledSeats: current.disabledSeats.filter((name) => names.includes(name)),
        seatDetails: Object.fromEntries(names.map((name, index) => [name, {
          type: index < seaterCount ? "SINGLE" : berths[(index - seaterCount) % berths.length] === "UPPER" ? "SLEEPER_UPPER" : "SLEEPER_LOWER",
          restriction: current.seatDetails[name]?.restriction ?? "ALL",
        }])),
      };
    });
  }
  async function changeConfiguration(columns: number, leftSeats: number, type: BusForm["busType"], berths: ("LOWER" | "UPPER")[]) {
    const changed = columns !== layout.columns || leftSeats !== (layout.mapData?.leftSeats ?? Math.floor(layout.columns / 2)) || type !== form.busType || JSON.stringify(berths) !== JSON.stringify(layout.mapData?.berths ?? []);
    if (!changed) return;
    const berthOnly = columns === layout.columns && leftSeats === (layout.mapData?.leftSeats ?? Math.floor(layout.columns / 2)) && type === form.busType;
    if (berthOnly) {
      const choices = berths.length ? berths : ["LOWER", "UPPER"];
      setLayout((current) => ({
        ...current,
        mapData: { ...current.mapData, berths },
        seatDetails: Object.fromEntries(Object.entries(current.seatDetails).map(([name, detail], index) => [
          name,
          detail.type === "SLEEPER_LOWER" || detail.type === "SLEEPER_UPPER"
            ? { ...detail, type: choices[index % choices.length] === "UPPER" ? "SLEEPER_UPPER" : "SLEEPER_LOWER" }
            : detail,
        ])),
      }));
      return;
    }
    const count = Number(form.totalSeats) || 40;
    const choices = berths.length ? berths : ["LOWER", "UPPER"];
    const seaterCount = type === "SEATER_SLEEPER" && form.busType === "SEATER_SLEEPER" ? mixedSeaterCount : Math.ceil(count / 2);
    setField("busType", type);
    setLayout((current) => ({ ...current, columns, rows: Math.ceil(count / columns), disabledSeats: [], mapData: { ...current.mapData, leftSeats, berths }, seatDetails: Object.fromEntries(Array.from({ length: count }, (_, index) => {
      const isSeat = type === "SEATER" || (type === "SEATER_SLEEPER" && index < seaterCount);
      const deck = choices[index % choices.length];
      return [`${String.fromCharCode(65 + Math.floor(index / columns))}${(index % columns) + 1}`, { type: isSeat ? "SINGLE" : deck === "UPPER" ? "SLEEPER_UPPER" : "SLEEPER_LOWER", restriction: "ALL" }];
    })) }));
  }

  function validateDetails() {
    if (operatorsLoading) {
      setError("Wait for operator options to load.");
      return false;
    }
    if (form.operatorId && !operators.some((operator) => operator.id === form.operatorId)) {
      setError("Select an operator from this agency or choose Self.");
      return false;
    }
    const missing = [
      [form.busNumber, "Bus number"],
      [form.totalSeats, "Seat count"],
    ].find(([value]) => !value.trim());
    if (missing) {
      setError(`${missing[1]} is required.`);
      return false;
    }
    if (!effectiveBranchIds.length) {
      setError(
        "No branch is available for this agency. Add an active branch before saving a bus.",
      );
      return false;
    }
    if ((
      Number(form.totalSeats) < 1 ||
      !Number.isInteger(Number(form.totalSeats)) ||
      Number(form.totalSeats) > layout.columns * 26
    )) {
      setError(localizeText("Enter a seat count that fits within 26 rows for the selected layout."));
      return false;
    }
    setError("");
    return true;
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

  function validateLayout() {
    if (form.busType === "SEATER_SLEEPER" && (mixedSeaterCount < 1 || mixedSleeperCount < 1)) { setError("Enter at least one seater seat and one sleeper berth."); return false; }
    if (layout.disabledSeats.length >= Number(form.totalSeats)) { setError("At least one seat must be available."); return false; }
    if (layout.rows * layout.columns < Number(form.totalSeats)) { setError("The layout does not fit the configured seat count."); return false; }
    if (form.busType !== "SEATER" && !layout.mapData?.berths?.length && Object.keys(layout.seatDetails).length === 0) { setError("Choose at least one berth deck."); return false; }
    return true;
  }

  function nextStep() {
    if (step === 0 && (!validateDetails() || !validateFeatures())) return;
    if (step === 1 && !validateDetails()) return;
    if (step === 1 && !validateLayout()) return;
    if (step === 2 && !validateLayout()) return;
    if (step === 4 && !validateFeatures()) return;
    setError("");
    setStep((current) => Math.min(steps.length - 1, current + 1));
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
    if (!validateLayout()) {
      setStep(2);
      return;
    }
    if (!validateFeatures()) {
      setStep(0);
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
      busNumber: (editing ? form.busNumber : form.busNumber.toUpperCase()).trim(),
      operatorId: form.operatorId || null,
      busType: form.busType,
      climate: form.climate,
      totalSeats: Number(form.totalSeats),
      branchId: effectiveBranchId,
      branchIds: effectiveBranchIds,
      status: form.status,
      ...(user?.role === "SUPER_ADMIN" ? { agencyId: selectedAgencyId } : {}),
      make: form.make.trim() || null,
      model: form.model.trim() || null,
      year: form.year ? Number(form.year) : null,
      color: form.color.trim() || null,
      description: form.description.trim() || null,
      amenities: form.amenities,
      photos: form.photos.map(busPhotoUrl),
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
      await saveSeatLayout(savedId!, layout);
      if (standaloneNew) {
        draftCompleted.current = true;
        sessionStorage.removeItem(draftKey);
      }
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

  const renderSeatMapPreview = (compact = false) => (
    <SeatMap
      compact={compact}
      columns={layout.columns}
      mapData={layout.mapData}
      seats={Array.from({ length: Number(form.totalSeats) || 0 }, (_, index) => {
        const name = `${String.fromCharCode(65 + Math.floor(index / layout.columns))}${index % layout.columns + 1}`;
        return { name, type: layout.seatDetails[name]?.type ?? "SINGLE" };
      })}
      renderSeat={(seat) => <div className={`bus-preview-seat seat-${seat.type.toLowerCase().replaceAll("_", "-")}`} aria-label={compact ? `Seat ${seat.name}` : undefined} title={compact ? `Seat ${seat.name}` : undefined}><SeatGlyph type={seat.type} />{!compact && <span>{seat.name}</span>}</div>}
    />
  );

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
      hideHero
    >
      <Card
        className="bus-form-style-218 bus-form-workspace"
        data-standalone={onSaved ? "false" : "true"}
      >
        <StepProgress
          steps={steps}
          current={step}
          label="Bus setup steps"
          busy={saving}
          onStepChange={(index) => {
            if (index > step && (!validateDetails() || !validateFeatures())) return;
            if (index > 2 && !validateLayout()) return;
            if (index > 4 && !validateFeatures()) return;
            setError("");
            setStep(index);
          }}
        />
        <div ref={panelRef} className="bus-form-style-237 step-form-panel">
          <ValidatedForm
            key={step}
            onSubmit={(event) => {
              event.preventDefault();
              if (step < 5) nextStep();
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
                    <Translate text={"Bus details"} />
                  </h2>
                  <p className="bus-form-style-242-2">
                    <Translate
                      text={
                        "Enter the basic information about the bus."
                      }
                    />
                  </p>
                </div>
                <div className="bus-details-card">
                  {user?.role === "SUPER_ADMIN" && (
                    <label className={labelClass}>
                      <Translate text={"Agency"} />{" "}
                      <span className="bus-form-style-243">*</span>
                      <select
                        required
                        className={inputClass}
                        value={selectedAgencyId}
                        onChange={(event) => {
                          setSelectedAgencyId(event.target.value);
                          setField("branchId", "");
                          setField("branchIds", []);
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
                          setField("busNumber", editing ? event.target.value : event.target.value.toUpperCase())
                        }
                        placeholder="e.g. AT-204"
                        autoComplete="off"
                      />
                    </label>
                    <label className={labelClass}>
                      <Translate text={"Operator"} />
                      <select
                        className={inputClass}
                        value={form.operatorId}
                        disabled={operatorsLoading}
                        onChange={(event) => {
                          if (event.target.value === "__add_operator__") {
                            setShowAddOperator(true);
                            return;
                          }
                          setField("operatorId", event.target.value);
                        }}
                      >
                        {canCreateOperator && <option value="__add_operator__">+ {t("Add operator")}</option>}
                        <option value="">Self (our fleet)</option>
                        {operators.map((operator) => <option key={operator.id} value={operator.id}>{operator.name}</option>)}
                      </select>
                    </label>
                    <div className="bus-form-branch-field">
                      <BranchMultiSelect
                        className="bus-branch-picker"
                        branches={availableBranches.filter((branch) => branch.status !== "INACTIVE" || effectiveBranchIds.includes(branch.id)).map((branch) => ({ id: branch.id, name: branch.status === "INACTIVE" ? `${branch.name} (Inactive)` : branch.name }))}
                        selectedIds={effectiveBranchIds}
                        onChange={(ids) => setForm((current) => ({ ...current, branchIds: ids, branchId: ids.includes(current.branchId) ? current.branchId : ids[0] ?? "" }))}
                        currentBranchId={user?.branchId ?? undefined}
                        label="Branches"
                        required
                      />
                    </div>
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
                </div>
                <div className="bus-vehicle-card"><div className="bus-card-heading"><span><BusFront size={18} /></span><div><strong>Vehicle information</strong><small>Add the bus vehicle details (optional).</small></div></div>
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
                </div>
              </section>
            )}

            {step === 1 && (
              <section className="bus-form-style-257" aria-label="Seat and coach configuration">
                <div className="bus-coach-grid"><div className="bus-coach-controls">
                <div className="bus-coach-row">
                <fieldset className="bus-climate-field"><legend>Bus type (seat layout)</legend><div className="bus-climate-options">{([[2,2],[2,3],[3,2],[1,2]] as const).map(([left,right]) => <button key={`${left}-${right}`} type="button" aria-pressed={layout.columns === left + right && (layout.mapData?.leftSeats ?? Math.floor(layout.columns / 2)) === left} className={layout.columns === left + right && (layout.mapData?.leftSeats ?? Math.floor(layout.columns / 2)) === left ? "active" : ""} onClick={() => void changeConfiguration(left + right, left, form.busType, layout.mapData?.berths ?? [])}>{left} × {right}</button>)}</div></fieldset>
                  <fieldset className="bus-climate-field">
                    <legend>Bus comfort</legend>
                    <div className="bus-climate-options">
                      {(["AC", "NON_AC"] as const).map((climate) => (
                        <button key={climate} type="button" aria-pressed={form.climate === climate} className={form.climate === climate ? "active" : ""} onClick={() => setField("climate", climate)}>
                          {climate === "AC" ? <Snowflake size={18} /> : <Sun size={18} />}
                          {climate === "AC" ? "AC" : "Non-AC"}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                </div>
                <div className="bus-coach-row">
                <fieldset className="bus-climate-field"><legend>Seat arrangement</legend><div className="bus-climate-options">
                  <button type="button" aria-pressed={form.busType === "SEATER"} className={form.busType === "SEATER" ? "active" : ""} onClick={() => void changeConfiguration(layout.columns, layout.mapData?.leftSeats ?? Math.floor(layout.columns / 2), "SEATER", layout.mapData?.berths ?? [])}><Armchair size={16} /> Seater</button>
                  <button type="button" aria-pressed={form.busType === "SLEEPER"} className={form.busType === "SLEEPER" ? "active" : ""} onClick={() => void changeConfiguration(layout.columns, layout.mapData?.leftSeats ?? Math.floor(layout.columns / 2), "SLEEPER", (layout.mapData?.berths?.length ? layout.mapData.berths : ["LOWER", "UPPER"]))}><BedDouble size={16} /> Sleeper</button>
                  <button type="button" aria-pressed={form.busType === "SEATER_SLEEPER"} className={form.busType === "SEATER_SLEEPER" ? "active" : ""} onClick={() => void changeConfiguration(layout.columns, layout.mapData?.leftSeats ?? Math.floor(layout.columns / 2), "SEATER_SLEEPER", (layout.mapData?.berths?.length ? layout.mapData.berths : ["LOWER", "UPPER"]))}><Layers size={16} /> Seater + sleeper</button>
                </div></fieldset>
                <fieldset className="bus-climate-field"><legend>Berth preference</legend>{form.busType === "SEATER" && <button type="button" className="button button-secondary" onClick={async () => { if (!allowSeaterBerths && !(await confirm({ title: "Allow berth selection?", description: "You can select berth preferences for this bus.", confirmLabel: "Allow selection" }))) return; setAllowSeaterBerths((value) => !value); }}>{allowSeaterBerths ? "Disable selection" : "Allow selection"}</button>}<div className="bus-climate-options">{(["LOWER", "UPPER"] as const).map((deck) => <label key={deck}><input type="checkbox" disabled={form.busType === "SEATER" && !allowSeaterBerths} checked={(layout.mapData?.berths ?? []).includes(deck)} onChange={(event) => { const current = layout.mapData?.berths ?? []; const next = event.target.checked ? [...current, deck] : current.filter((value) => value !== deck); void changeConfiguration(layout.columns, layout.mapData?.leftSeats ?? Math.floor(layout.columns / 2), form.busType, next); }} /> {deck === "LOWER" ? "Lower berth" : "Upper berth"}</label>)}</div></fieldset>
                </div>
                {form.busType === "SEATER_SLEEPER" && (
                  <div className="bus-mixed-capacity" aria-label="Seater and sleeper capacity">
                    <label className={labelClass}>
                      <span><Armchair size={15} /> Seater seats</span>
                      <input className={inputClass} type="number" min="0" max={layout.columns * 26 - mixedSleeperCount} step="1" value={mixedSeaterCount} onChange={(event) => changeMixedCount("seater", event.target.value)} />
                    </label>
                    <label className={labelClass}>
                      <span><BedDouble size={15} /> Sleeper berths</span>
                      <input className={inputClass} type="number" min="0" max={layout.columns * 26 - mixedSeaterCount} step="1" value={mixedSleeperCount} onChange={(event) => changeMixedCount("sleeper", event.target.value)} />
                    </label>
                  </div>
                )}
                <div className="bus-coach-capacity-row">
                <div className="bus-seating-config bus-coach-capacity-input">
                  <label className={labelClass}>{form.busType === "SEATER_SLEEPER" ? "Total seats / berths (calculated)" : "Total seats / berths"}
                    <input className={inputClass} type="number" min="1" max={layout.columns * 26} value={form.totalSeats} readOnly={form.busType === "SEATER_SLEEPER"} onChange={(event) => {
                      const count = Math.max(1, Number(event.target.value) || 1);
                      setField("totalSeats", event.target.value);
                      setLayout((current) => { const names = Array.from({ length: count }, (_, index) => `${String.fromCharCode(65 + Math.floor(index / current.columns))}${index % current.columns + 1}`); const berths = current.mapData?.berths?.length ? current.mapData.berths : ["LOWER", "UPPER"]; return { ...current, rows: Math.max(1, Math.ceil(count / current.columns)), disabledSeats: current.disabledSeats.filter((name) => names.includes(name)), seatDetails: Object.fromEntries(names.map((name, index) => [name, current.seatDetails[name] ?? { type: form.busType === "SEATER" || (form.busType === "SEATER_SLEEPER" && index < Math.ceil(count / 2)) ? "SINGLE" : berths[index % berths.length] === "UPPER" ? "SLEEPER_UPPER" : "SLEEPER_LOWER", restriction: "ALL" }])) }; });
                    }} />
                  </label>

                </div>
                <div className="bus-seat-calculation" aria-live="polite">
                  <strong>{layout.rows} rows × {layout.columns} positions = {layout.rows * layout.columns} spaces</strong>
                  <span>{form.totalSeats || 0} seats / berths planned · {Math.max(0, layout.rows * layout.columns - (Number(form.totalSeats) || 0))} unused spaces</span>
                </div>
                </div>
                </div><aside className="bus-wizard-preview bus-coach-preview" aria-label="Seat layout preview"><div className="bus-preview-heading"><strong>Seat layout preview</strong><div className="bus-preview-heading-actions"><span>{layout.mapData?.leftSeats ?? Math.floor(layout.columns / 2)} × {layout.columns - (layout.mapData?.leftSeats ?? Math.floor(layout.columns / 2))} · {form.busType.replaceAll("_", " + ")} · {form.climate === "AC" ? "AC" : "Non-AC"}</span><Button type="button" variant="secondary" className="bus-preview-expand" onClick={() => setShowSeatPreview(true)}><Expand size={15} /> Enlarge</Button></div></div><div className="bus-preview-map">{renderSeatMapPreview(true)}</div><div className="bus-preview-stats"><span><strong>{form.totalSeats || 0}</strong><small>Total seats</small></span><span><strong>{layout.rows}</strong><small>Rows</small></span><span><strong>{layout.mapData?.leftSeats ?? Math.floor(layout.columns / 2)} × {layout.columns - (layout.mapData?.leftSeats ?? Math.floor(layout.columns / 2))}</strong><small>Layout</small></span></div></aside>
                </div>
              </section>
            )}

            {step === 4 && (
              <section
                className="bus-form-style-257"
                aria-labelledby="bus-features-heading"
              >
                <div>
                  <h2 id="bus-features-heading" className="bus-form-style-258">
                    <Translate text={"Features & photos"} />
                  </h2>
                  <p className="bus-form-style-258-2">
                    <Translate
                      text={
                        "Add optional amenities and photos to help identify the bus."
                      }
                    />
                  </p>
                </div>
                <fieldset className="bus-amenities-card">
                  <legend className="visually-hidden">
                    <Translate text={"Amenities"} />
                  </legend>
                  <div className="bus-card-heading">
                    <span><Wifi size={18} /></span>
                    <div>
                      <strong><Translate text={"Amenities"} /></strong>
                      <small><Translate text={"Optional"} /></small>
                    </div>
                  </div>
                  <div className="bus-form-style-268">
                    {amenitiesOptions.map((amenity, index) => { const Icon = amenityIcons[index]; return (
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
                        <Icon size={16} aria-hidden="true" /> {amenity}
                      </label>
                    ); })}
                  </div>
                </fieldset>
                <div className="bus-form-style-272 bus-photos-card"><div className="bus-card-heading"><span><ImagePlus size={18} /></span><div><strong>Bus photos</strong><small>Upload clear photos of the bus exterior and interior.</small></div></div>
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
                            src={busPhotoUrl(photo)}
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

            {step === 3 && <section className="bus-items-step" aria-label="Optional bus layout items">
              <div className="bus-items-grid"><div className="bus-items-controls"><div className="bus-seating-config bus-items-form-card"><label className={labelClass}>Item<select className={inputClass} value={itemType} onChange={(event) => setItemType(event.target.value)}>{["Bus entrance", "Emergency exit", "Roof exit", "Storage", "Custom"].map((item) => <option key={item}>{item}</option>)}</select></label>{itemType === "Custom" && <label className={labelClass}>Item name<input className={inputClass} value={customItem} maxLength={60} onChange={(event) => setCustomItem(event.target.value)} /></label>}
              <label className={labelClass}>Deck<select className={inputClass} value={selectedItemDeck} onChange={(event) => setItemDeck(event.target.value as "LOWER" | "UPPER")}><option value="LOWER">Lower deck</option>{hasUpperDeck && <option value="UPPER">Upper deck</option>}</select></label><label className={labelClass}>Row<input className={inputClass} type="number" min="1" max={Math.max(1, layout.rows)} value={itemRow} onChange={(event) => setItemRow(Math.max(1, Math.min(layout.rows, Number(event.target.value) || 1)))} /></label><label className={labelClass}>Position<select className={inputClass} value={itemSide} onChange={(event) => setItemSide(event.target.value as "LEFT" | "AISLE" | "RIGHT")}><option value="LEFT">Left</option><option value="AISLE">Aisle</option><option value="RIGHT">Right</option></select></label></div>
              <Button type="button" className="bus-items-add-button" disabled={itemType === "Custom" && !customItem.trim()} onClick={() => setLayout((current) => ({ ...current, mapData: { ...current.mapData, items: [...(current.mapData?.items ?? []), { id: crypto.randomUUID(), type: itemType === "Custom" ? customItem.trim() : itemType, deck: selectedItemDeck, row: itemRow, side: itemSide }] } }))}>Add to map</Button>
              <div className="bus-items-list-heading"><strong>Added items</strong><span>{layout.mapData?.items?.length ?? 0}</span></div>
              <ul className="bus-layout-item-list">{(layout.mapData?.items ?? []).map((item) => <li key={item.id}><strong>{item.type}</strong><select aria-label={`Deck for ${item.type}`} value={item.deck} onChange={(event) => setLayout((current) => ({ ...current, mapData: { ...current.mapData, items: current.mapData?.items?.map((entry) => entry.id === item.id ? { ...entry, deck: event.target.value as "LOWER" | "UPPER" } : entry) } }))}><option value="LOWER">Lower deck</option>{(hasUpperDeck || item.deck === "UPPER") && <option value="UPPER">Upper deck</option>}</select><input aria-label={`Row for ${item.type}`} type="number" min="1" max={layout.rows} value={item.row} onChange={(event) => { const row = Math.max(1, Math.min(layout.rows, Number(event.target.value) || 1)); setLayout((current) => ({ ...current, mapData: { ...current.mapData, items: current.mapData?.items?.map((entry) => entry.id === item.id ? { ...entry, row } : entry) } })); }} /><select aria-label={`Position for ${item.type}`} value={item.side} onChange={(event) => setLayout((current) => ({ ...current, mapData: { ...current.mapData, items: current.mapData?.items?.map((entry) => entry.id === item.id ? { ...entry, side: event.target.value as "LEFT" | "AISLE" | "RIGHT" } : entry) } }))}><option value="LEFT">Left</option><option value="AISLE">Aisle</option><option value="RIGHT">Right</option></select><Button type="button" variant="secondary" onClick={() => setLayout((current) => ({ ...current, mapData: { ...current.mapData, items: current.mapData?.items?.filter((entry) => entry.id !== item.id) } }))}>Remove</Button></li>)}</ul>
              </div><aside className="bus-wizard-preview bus-items-preview"><div className="bus-preview-heading"><strong>Live layout preview</strong><span>{layout.mapData?.items?.length ?? 0} items</span></div><div className="bus-preview-map">{<SeatMap columns={layout.columns} mapData={layout.mapData} fixedSeatWidth={72} onPlace={(deck, row) => { const type = itemType === "Custom" ? customItem.trim() : itemType; if (!type) { setError("Enter a name for the custom item."); return; } setError(""); setLayout((current) => ({ ...current, mapData: { ...current.mapData, items: [...(current.mapData?.items ?? []), { id: crypto.randomUUID(), type, deck, row, side: itemSide }] } })); }} seats={Array.from({ length: Number(form.totalSeats) || 0 }, (_, index) => { const name = `${String.fromCharCode(65 + Math.floor(index / layout.columns))}${index % layout.columns + 1}`; return { name, type: layout.seatDetails[name]?.type ?? "SINGLE" }; })} renderSeat={(seat) => <div className={`bus-preview-seat seat-${seat.type.toLowerCase().replaceAll("_", "-")}`}><SeatGlyph type={seat.type} /><span>{seat.name}</span></div>} />}</div></aside></div>
            </section>}

            {step === 2 && (
              <section
                className="bus-form-style-280"
                aria-label="Seat map and seat settings"
              >
                <SeatLayoutEditor
                  totalSeats={Number(form.totalSeats) || 40}
                  busType={form.busType}
                  value={layout}
                  onChange={setLayout}
                  showGeometryControls={false}
                />
              </section>
            )}

            {step === 5 && (
              <section
                className="bus-form-style-283"
                aria-label="Review bus information and seat map"
              >
                <div className="bus-review-intro">
                  <div>
                    <h2><Translate text={"Review"} /></h2>
                    <p><Translate text={"Check before saving"} /></p>
                  </div>
                  <span className="bus-review-plate">{form.busNumber || "—"}</span>
                </div>
                <div className="bus-review-grid"><div className="bus-review-details"><div className="bus-form-style-285">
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
                        <dt className="bus-form-style-286-12">
                          <Translate text={"Branches"} />
                        </dt>
                        <dd className="bus-form-style-286-13">
                          {availableBranches.filter((branch) => effectiveBranchIds.includes(branch.id)).map((branch) => branch.name).join(", ") || "—"}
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
                    <p className="bus-form-style-287-6">{layout.rows} <Translate text={"rows ·"} /> {layout.columns} <Translate text={"positions per row ·"} /> {Number(form.totalSeats) - layout.disabledSeats.length} <Translate text={"available"} /></p>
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

                <div className="bus-review-amenities"><div className="bus-card-heading"><span><Wifi size={17} /></span><div><strong>Amenities & photos</strong><small>{form.amenities.length ? "Selected for this bus" : "No amenities added"} · {form.photos.length} {form.photos.length === 1 ? "photo" : "photos"}</small></div></div>{form.amenities.length > 0 && <div className="bus-review-chips">{form.amenities.map((amenity) => <span key={amenity}>{amenity}</span>)}</div>}
                {form.photos.length > 0 && (
                  <div className="bus-form-style-289">
                    {form.photos.map((photo, index) => (
                      <img
                        loading="lazy"
                        decoding="async"
                        key={photo}
                        src={busPhotoUrl(photo)}
                        alt={`Bus photo ${index + 1}`}
                        className="bus-form-style-289-2"
                      />
                    ))}
                  </div>
                )}
                </div>
                </div><aside className="bus-wizard-preview bus-review-preview"><div className="bus-preview-heading"><strong><Armchair size={17} /> Seat map preview</strong><div className="bus-preview-heading-actions"><span>{form.totalSeats} seats</span><Button type="button" variant="secondary" className="bus-preview-expand" onClick={() => setShowSeatPreview(true)}><Expand size={15} /> Enlarge</Button></div></div><div className="bus-preview-map"><SeatMap upperFirst columns={layout.columns} mapData={layout.mapData} seats={Array.from({ length: Number(form.totalSeats) || 0 }, (_, index) => { const name = `${String.fromCharCode(65 + Math.floor(index / layout.columns))}${index % layout.columns + 1}`; return { name, type: layout.seatDetails[name]?.type ?? "SINGLE" }; })} renderSeat={(seat) => <div className={`seat-button seat-preview-illustrated seat-${seat.type.toLowerCase().replaceAll("_", "-")}`}><SeatGlyph type={seat.type} /><span>{seat.name}</span></div>} /></div></aside></div>
                <div className="bus-form-style-290">
                  <CheckCircle2 size={17} />{" "}
                  <LocalizedValue
                    value={
                      editing
                        ? "Changes will update this bus record."
                        : "The bus and its seat map will be saved together."
                    }
                  />
                </div>
              </section>
            )}

            <div className="bus-form-style-294 bus-wizard-actions">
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
                    : setStep((current) => current - 1)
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
                            ? "Continue to seat layout"
                            : step === 2
                              ? "Continue to bus layout items"
                              : "Skip"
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
        {showSeatPreview && (
          <div
            className="bus-preview-modal-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget)
                setShowSeatPreview(false);
            }}
          >
            <section
              className="bus-preview-dialog"
              ref={previewDialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="bus-preview-dialog-title"
              tabIndex={-1}
            >
              <header className="bus-preview-dialog-header">
                <div>
                  <span>Bus configuration</span>
                  <h2 id="bus-preview-dialog-title">Full seat layout preview</h2>
                  <p>Review every deck, seat position, and added layout item.</p>
                </div>
                <button
                  ref={previewCloseRef}
                  type="button"
                  className="bus-preview-modal-close"
                  aria-label="Close seat layout preview"
                  onClick={() => setShowSeatPreview(false)}
                >
                  <X size={20} />
                </button>
              </header>
              <div className="bus-preview-dialog-summary">
                <span><strong>{form.totalSeats}</strong> seats / berths</span>
                <span><strong>{layout.rows}</strong> rows</span>
                <span><strong>{layout.columns}</strong> positions per row</span>
                <span><strong>{form.busType.replaceAll("_", " + ")}</strong> · {form.climate === "AC" ? "AC" : "Non-AC"}</span>
              </div>
              <div className="bus-preview-dialog-map">{renderSeatMapPreview()}</div>
            </section>
          </div>
        )}
        {showAddOperator && (
          <AddOperatorModal
            initialAgencyId={selectedAgencyId || user?.agencyId || ""}
            onClose={() => setShowAddOperator(false)}
            onCreated={(operator) => {
              if (user?.role === "SUPER_ADMIN" && operator.agencyId !== selectedAgencyId) {
                setSelectedAgencyId(operator.agencyId);
                setField("branchId", "");
                setField("branchIds", []);
              }
              setOperators((current) =>
                [...current.filter((item) => item.id !== operator.id), operator].sort(
                  (left, right) => left.name.localeCompare(right.name),
                ),
              );
              setField("operatorId", operator.id);
              setShowAddOperator(false);
            }}
          />
        )}
      </Card>
    </RecordPage>
  );
}
