"use client";
import { LocationInput } from "../../ui/LocationInput";
import { RequiredMark } from "../../ui/RequiredMark";
import { DeleteRecordButton } from "../../ui/DeleteRecordButton";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { BranchMultiSelect } from "../../ui/BranchMultiSelect";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Ban, CheckCircle, Save, Trash2 } from "lucide-react";
import { useAuth } from "../auth/components/AuthProvider";
import * as api from "../auth/services/api-client";
import { DeactivateRecordModal } from "./DeactivateRecordModal";
import {
  useConfirmation,
  confirmStatusChange,
} from "../../ui/ConfirmationModal";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { PasswordControl } from "../../ui/PasswordControl";
import {
  EditRecordLink,
  RecordFields,
  RecordPage,
  RecordSection,
} from "../../ui/RecordPage";
import { useFormattingLocale } from "../../i18n/format-client";
import { useTranslations } from "../../i18n/LocaleProvider";
import { RouteStopsManager } from "../transport/RouteStopsManager";
import { RecordSkeleton } from "../../ui/Skeleton";
import {
  isAgencyOwner,
  canManageTeam,
  standardRoleNames,
  standardRoleDescriptions,
} from "@traos/shared/team-access";
import { generateRouteCode } from "../transport/route-code";

export type EntityResource =
  "agencies" | "branches" | "agents" | "drivers" | "routes" | "buses" | "stops";
type RecordData = api.ManagementRecord;
type Field = {
  key: string;
  label: string;
  required?: boolean;
  type?: "email" | "tel" | "date" | "number" | "password" | "textarea";
  minLength?: number;
  help?: string;
};
const contactFields: Field[] = [
  { key: "phone", label: "Phone", type: "tel" },
  { key: "address", label: "Address", type: "textarea" },
  { key: "city", label: "City" },
  { key: "state", label: "State" },
  { key: "country", label: "Country" },
];
const configurations: Record<
  EntityResource,
  { singular: string; permission: string; fields: Field[] }
> = {
  agencies: {
    singular: "Agency",
    permission: "agency",
    fields: [
      { key: "name", label: "Agency name", required: true, minLength: 2 },
      { key: "slug", label: "Slug", required: true, minLength: 2 },
      { key: "email", label: "Contact email", type: "email" },
      ...contactFields,
    ],
  },
  branches: {
    singular: "Branch",
    permission: "branch",
    fields: [
      { key: "name", label: "Branch name", required: true, minLength: 2 },
      { key: "code", label: "Code", required: true, minLength: 2 },
      { key: "email", label: "Contact email", type: "email" },
      ...contactFields,
    ],
  },
  agents: {
    singular: "Team member",
    permission: "agent",
    fields: [
      { key: "firstName", label: "First name", required: true },
      { key: "lastName", label: "Last name", required: true },
      { key: "email", label: "Email", required: true, type: "email" },
      { key: "phone", label: "Phone", type: "tel", required: true },
      {
        key: "password",
        label: "Temporary password",
        type: "password",
        minLength: 8,
        help: "Leave blank to send an invitation.",
      },
    ],
  },
  drivers: {
    singular: "Driver",
    permission: "driver",
    fields: [
      { key: "firstName", label: "First name", required: true },
      { key: "lastName", label: "Last name", required: true },
      {
        key: "phone",
        label: "Phone",
        required: true,
        type: "tel",
        minLength: 5,
      },
      { key: "email", label: "Email", type: "email" },
      {
        key: "licenseNumber",
        label: "License number",
        required: true,
        minLength: 2,
      },
      { key: "licenseExpiryDate", label: "License expiry", type: "date" },
    ],
  },
  routes: {
    singular: "Route",
    permission: "route",
    fields: [
      { key: "type", label: "Route for", required: true },
      { key: "name", label: "Route name", required: true, minLength: 2 },
      { key: "code", label: "Code", required: true },
      { key: "source", label: "Source", required: true },
      { key: "destination", label: "Destination", required: true },
      { key: "description", label: "Description", type: "textarea" },
    ],
  },
  buses: {
    singular: "Bus",
    permission: "bus",
    fields: [
      { key: "busNumber", label: "Bus number" },
      { key: "operatorName", label: "Operator name" },
      { key: "busType", label: "Bus type" },
      { key: "totalSeats", label: "Total seats" },
      { key: "make", label: "Manufacturer" },
      { key: "model", label: "Model" },
      { key: "year", label: "Year" },
      { key: "amenities", label: "Amenities" },
      { key: "description", label: "Description" },
    ],
  },
  stops: {
    singular: "Stop",
    permission: "stop",
    fields: [
      { key: "city", label: "City", required: true },
      { key: "name", label: "Stop name", required: true },
      { key: "estimatedMinutesToDestination", label: "Approx. time to destination (minutes)", type: "number" },
    ],
  },
};
async function fetchRecord(
  resource: EntityResource,
  id: string,
): Promise<RecordData> {
  const value =
    resource === "agencies"
      ? await api.getAgency(id)
      : resource === "branches"
        ? await api.getBranch(id)
        : resource === "agents"
          ? await api.getAgent(id)
          : resource === "drivers"
            ? await api.getDriver(id)
            : resource === "routes"
              ? await api.getRoute(id)
              : resource === "stops"
                ? await api.getStop(id)
                : await api.getBusById(id);
  return value as unknown as RecordData;
}
function nameOf(record: RecordData, fallback: string) {
  return String(
    record.name ??
      record.busNumber ??
      ([record.firstName, record.lastName].filter(Boolean).join(" ") ||
        fallback),
  );
}

export function EntityRecordPage({
  resource,
  id,
  mode = "detail",
  routeId,
  initialAgencyId,
  initialBranchId,
  initialOperatorId,
  initialRoleCode,
  onSaved,
  optionalFields = [],
  routeCodes = [],
  onCancel,
}: {
  resource: EntityResource;
  id?: string;
  mode?: "detail" | "edit" | "new";
  routeId?: string;
  initialAgencyId?: string;
  initialBranchId?: string;
  initialOperatorId?: string;
  initialRoleCode?: string;
  onSaved?: (record: RecordData) => void;
  optionalFields?: string[];
  routeCodes?: string[];
  onCancel?: () => void;
}) {
  const t = useTranslations();
  const locale = useFormattingLocale();
  const { user } = useAuth();
  const router = useRouter();
  const confirm = useConfirmation();
  const config = configurations[resource];
  const base =
    resource === "agents" ? "/dashboard/team" : `/dashboard/${resource}`;
  const [record, setRecord] = useState<RecordData | null>(null);
  const [form, setForm] = useState<Record<string, string>>({
    status: "ACTIVE",
    type: "TRANSPORT",
    branchId: initialBranchId ?? user?.branchId ?? "",
    operatorId: (initialOperatorId && initialOperatorId.toLowerCase() !== "self") ? initialOperatorId : "",
  });
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([initialBranchId ?? user?.branchId ?? ""].filter(Boolean));
  const manageableBranchIds = user?.branchIds?.length ? user.branchIds : user?.branchId ? [user.branchId] : [];
  const canEditBranchAssignment = user?.role !== "BRANCH_ADMIN" || mode === "new" || selectedBranchIds.every((branchId) => manageableBranchIds.includes(branchId));
  const [agencyId, setAgencyId] = useState(
    initialAgencyId ?? user?.agencyId ?? "",
  );
  const [agencies, setAgencies] = useState<{ id: string; name: string }[]>([]);
  const [branches, setBranches] = useState<api.Branch[]>([]);
  const [operators, setOperators] = useState<api.Operator[]>([]);
  const [operatorsLoading, setOperatorsLoading] = useState(false);
  const [addBranchOpen, setAddBranchOpen] = useState(false);
  const [newBranchName, setNewBranchName] = useState("");
  const [newBranchCode, setNewBranchCode] = useState("");
  const [branchCreateError, setBranchCreateError] = useState("");
  const [branchCreating, setBranchCreating] = useState(false);
  const [roles, setRoles] = useState<api.WorkspaceRole[]>([]);
  const [deactivateModalOpen, setDeactivateModalOpen] = useState(false);
  const [loading, setLoading] = useState(Boolean(id));
  const [optionsLoading, setOptionsLoading] = useState(mode !== "detail");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const can = (action: string) =>
    (resource !== "agents" ||
      (canManageTeam(user?.role) && (action === "read" || id !== user?.id))) &&
    (user?.role === "SUPER_ADMIN" ||
      Boolean(user?.permissions.includes(`${config.permission}:${action}`)));
  const editableFields = config.fields.filter(
    (field) => !(field.key === "password" && mode !== "new"),
  ).map(field => optionalFields.includes(field.key) ? { ...field, required: false } : field);
  const generatedRouteCode = resource === "routes" && mode === "new"
    ? generateRouteCode(form.source ?? "", form.destination ?? "", !form.destination?.trim(), routeCodes)
    : "";
  const createBranchFromTeamForm = async () => {
    if (!agencyId || !newBranchName.trim() || !newBranchCode.trim()) return;
    setBranchCreating(true);
    setBranchCreateError("");
    try {
      const created = await api.createBranch(agencyId, {
        name: newBranchName.trim(),
        code: newBranchCode.trim(),
      }) as api.Branch;
      setBranches((current) => [...current, created]);
      update("branchId", created.id);
      setSelectedBranchIds((current) => [...new Set([...current, created.id])]);
      setNewBranchName("");
      setNewBranchCode("");
      setAddBranchOpen(false);
    } catch (cause) {
      setBranchCreateError(cause instanceof Error ? cause.message : "Unable to create branch");
    } finally {
      setBranchCreating(false);
    }
  };
  const parentHref =
    resource === "stops"
      ? `/dashboard/routes/${routeId ?? record?.routeId ?? ""}`
      : base;
  const detailHref = `${base}/${id}`;

  useEffect(() => {
    if (!id) return;
    let active = true;
    void fetchRecord(resource, id)
      .then((value) => {
        if (!active) return;
        setRecord(value);
        setAgencyId(value.agencyId ?? user?.agencyId ?? "");
        const draft: Record<string, string> = {};
        for (const field of config.fields)
          draft[field.key] = String(value[field.key] ?? "");
        draft.status = value.status;
        draft.branchId = String(value.branchId ?? value.branch?.id ?? "");
        if (resource === "drivers") draft.operatorId = String(value.operatorId ?? "");
        setSelectedBranchIds(Array.isArray(value.branchIds) && value.branchIds.length ? value.branchIds.map(String) : draft.branchId ? [draft.branchId] : []);
        draft.roleId = String(value.roleId ?? "");
        if (draft.licenseExpiryDate)
          draft.licenseExpiryDate = draft.licenseExpiryDate.slice(0, 10);
        setForm(draft);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error ? cause.message : "Unable to load record",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [resource, id, config, user?.agencyId]);
  useEffect(() => {
    if (
      mode === "detail" ||
      user?.role !== "SUPER_ADMIN" ||
      resource === "agencies" ||
      resource === "stops"
    )
      return;
    let active = true;
    void api
      .getAgencies()
      .then((values) => {
        if (active) setAgencies(values as { id: string; name: string }[]);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error ? cause.message : "Unable to load agencies",
          );
      });
    return () => {
      active = false;
    };
  }, [mode, user?.role, resource]);
  useEffect(() => {
    if (mode === "detail") return;
    let active = true;
    void Promise.all([
      agencyId && (resource === "agents" || resource === "drivers")
        ? api.getBranches(agencyId)
        : Promise.resolve([]),
      agencyId && resource === "agents"
        ? api.getWorkspaceRoles(
            user?.role === "SUPER_ADMIN" ? agencyId : undefined,
          )
        : Promise.resolve({ roles: [] }),
    ])
      .then(([branchRows, roleRows]) => {
        if (active) {
          setBranches(branchRows as api.Branch[]);
          setRoles(roleRows.roles);
          if (mode === "new" && initialRoleCode) {
            const initialRole = roleRows.roles.find(
              (role) => role.code === initialRoleCode,
            );
            if (initialRole)
              setForm((current) => ({ ...current, roleId: initialRole.id }));
          }
        }
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load record options",
          );
      })
      .finally(() => {
        if (active) setOptionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, agencyId, resource, user?.role, initialRoleCode]);

  useEffect(() => {
    if (resource !== "drivers" || mode === "detail" || !agencyId) return;
    let active = true;
    setOperators([]);
    setOperatorsLoading(true);
    (async () => {
      const rows: api.Operator[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const result = await api.getOperators({ agencyId, page: String(page), limit: "100" });
        rows.push(...result.data);
        totalPages = result.meta.totalPages;
        page++;
      } while (page <= totalPages && active);
      if (active) setOperators(rows);
    })().catch(() => { if (active) setError("Unable to load operators."); })
      .finally(() => { if (active) setOperatorsLoading(false); });
    return () => { active = false; };
  }, [resource, mode, agencyId]);

  function update(key: string, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !can(mode === "new" ? "create" : "update") ||
      saving ||
      loading ||
      optionsLoading
    )
      return;
    if (resource !== "agencies" && resource !== "stops" && !agencyId) {
      setError("Agency is required.");
      return;
    }
    if (resource === "stops" && !routeId && !record?.routeId) {
      setError("Select a route before adding a stop.");
      return;
    }
    if (resource === "drivers" && (operatorsLoading || (form.operatorId && !operators.some((operator) => operator.id === form.operatorId)))) {
      setError(operatorsLoading ? "Wait for operator options to load." : "Select an operator from this agency or choose Self.");
      return;
    }
    const assignedBranchIds = selectedBranchIds.length ? selectedBranchIds : user?.role === "BRANCH_ADMIN" && mode === "new" && user.branchId ? [user.branchId] : [];
    if ((resource === "drivers" || (resource === "agents" && (mode === "new" || record?.role?.isSystem || record?.role?.scope === "BRANCH"))) && !assignedBranchIds.length) {
      setError("Select at least one branch.");
      return;
    }
    const input: Record<string, unknown> = {};
    for (const field of editableFields) {
      if (
        field.key === "password" ||
        (mode === "edit" && resource === "agents" && field.key === "email")
      )
        continue;
      input[field.key] = (form[field.key] ?? "").trim();
    }
    if (resource === "routes" && mode === "new") input.code = generatedRouteCode;
    input.status = form.status;
    if (resource === "drivers") {
      input.operatorId = form.operatorId || null;
      if (canEditBranchAssignment) {
        input.branchId = assignedBranchIds.includes(form.branchId) ? form.branchId : assignedBranchIds[0] ?? "";
        input.branchIds = assignedBranchIds;
      }
      input.licenseExpiryDate = form.licenseExpiryDate
        ? `${form.licenseExpiryDate}T00:00:00.000Z`
        : undefined;
    }
    if (resource === "agents") {
      if (canEditBranchAssignment) {
        const primary = assignedBranchIds.includes(form.branchId) ? form.branchId : assignedBranchIds[0] || "";
        const previousIds = Array.isArray(record?.branchIds) && record.branchIds.length ? record.branchIds.map(String) : record?.branchId ? [String(record.branchId)] : [];
        if (mode === "new" || primary !== String(record?.branchId ?? "")) input.branchId = primary || (mode === "edit" ? null : "");
        if (mode === "new" || JSON.stringify(assignedBranchIds) !== JSON.stringify(previousIds)) input.branchIds = assignedBranchIds;
      }
      input.roleId = form.roleId || undefined;
      if (mode === "new") input.password = form.password || undefined;
    }
    if (resource === "stops") input.estimatedMinutesToDestination = form.estimatedMinutesToDestination ? Number(form.estimatedMinutesToDestination) : null;
    if (mode === "new" && (resource === "drivers" || resource === "routes"))
      input.agencyId = agencyId;
    if (
      !(await confirmStatusChange(
        confirm,
        record ? nameOf(record, config.singular) : config.singular,
        record?.status,
        form.status,
      ))
    )
      return;
    setSaving(true);
    setError("");
    try {
      let result: unknown;
      if (mode === "edit" && id) {
        result =
          resource === "agencies"
            ? await api.updateAgency(id, input)
            : resource === "branches"
              ? await api.updateBranch(id, input)
              : resource === "agents"
                ? await api.updateAgent(id, input)
                : resource === "drivers"
                  ? await api.updateDriver(id, input)
                  : resource === "routes"
                    ? await api.updateRoute(id, input)
                    : await api.updateStop(id, input);
      } else {
        if (resource === "agencies")
          result = await api.createAgency(
            input as { name: string; slug: string; email?: string },
          );
        if (resource === "branches")
          result = await api.createBranch(
            agencyId,
            input as { name: string; code: string; email?: string },
          );
        if (resource === "agents")
          result = await api.createAgent(
            agencyId,
            input as { firstName: string; lastName: string; email: string },
          );
        if (resource === "drivers") result = await api.createDriver(input);
        if (resource === "routes") result = await api.createRoute(input);
        if (resource === "stops")
          result = await api.createStop(
            routeId ?? String(record?.routeId),
            input,
          );
      }
      const savedId = id ?? (result as { id?: string } | undefined)?.id;
      if (onSaved && result) { onSaved(result as RecordData); return; }
      router.push(savedId ? `${base}/${savedId}` : parentHref);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to save record",
      );
      setSaving(false);
    }
  }
  async function performDeactivation() {
    if (!id || !record) return;
    setSaving(true);
    setError("");
    try {
      if (resource === "agencies") await api.deactivateAgency(id);
      if (resource === "branches") await api.deactivateBranch(id);
      if (resource === "agents") await api.deactivateAgent(id);
      if (resource === "drivers") await api.deactivateDriverById(id);
      if (resource === "routes") await api.deactivateRouteById(id);
      if (resource === "buses") await api.deactivateBusById(id);
      if (resource === "stops") await api.deactivateStop(id);
      setRecord(await fetchRecord(resource, id));
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to deactivate record",
      );
      throw cause;
    } finally {
      setSaving(false);
    }
  }
  async function activateRecord() {
    if (!id || !record || saving) return;
    setSaving(true);
    setError("");
    try {
      if (resource === "agencies") await api.updateAgency(id, { status: "ACTIVE" });
      if (resource === "branches") await api.updateBranch(id, { status: "ACTIVE" });
      if (resource === "agents") await api.updateAgent(id, { status: "ACTIVE" });
      if (resource === "drivers") await api.updateDriver(id, { status: "ACTIVE" });
      if (resource === "routes") await api.updateRoute(id, { status: "ACTIVE" });
      if (resource === "buses") await api.updateBus(id, { status: "ACTIVE" });
      if (resource === "stops") await api.updateStop(id, { status: "ACTIVE" });
      setRecord(await fetchRecord(resource, id));
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to activate record",
      );
    } finally {
      setSaving(false);
    }
  }
  async function removeManagementRecord() {
    if (!id || !["agencies", "branches", "agents"].includes(resource) || !can("delete")) return;
    if (!(await confirm({ title: "Delete record?", description: "This record and its linked operational records can be restored for six calendar months, then they are automatically purged.", confirmLabel: "Delete", destructive: true }))) return;
    setSaving(true); setError("");
    try {
      await api.deleteManagementRecord(resource as "agencies" | "branches" | "agents", id);
      router.replace(base);
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to delete record"); }
    finally { setSaving(false); }
  }
  const title =
    mode === "detail"
      ? record
        ? nameOf(record, config.singular)
        : config.singular
      : `${mode === "new" ? "Add" : "Edit"} ${config.singular.toLowerCase()}`;
  const stops = (record?.stops ?? []) as api.Stop[];
  const editingRoute = resource === "routes" && mode === "edit" && Boolean(id);
  const formFooter = (
    <div className="record-form-footer">
      {onCancel ? <Button type="button" variant="secondary" onClick={onCancel}>{t("Cancel")}</Button> : <Link
        href={mode === "edit" ? detailHref : parentHref}
        className="button button-secondary"
      >
        {t("Cancel")}
      </Link>}
      <Button type="submit" form={editingRoute ? "route-edit-form" : undefined} loading={saving} disabled={optionsLoading}>
        <Save size={15} />
        {t(mode === "new" ? "Create record" : "Save changes")}
      </Button>
    </div>
  );
  const counts = record?._count as
    { users?: number; branches?: number } | undefined;
  const branchAdmins = (record?.users ?? []) as {
    id: string;
    firstName: string;
    lastName: string;
  }[];
  const summary =
    !record || mode !== "detail"
      ? undefined
      : resource === "branches"
        ? [
            { label: "Team members", value: counts?.users ?? 0 },
            {
              label: "Branch admin",
              value: branchAdmins.length
                ? branchAdmins
                    .map((member) => `${member.firstName} ${member.lastName}`)
                    .join(", ")
                : t("Admin not assigned"),
            },
            { label: "City", value: String(record.city || "—") },
          ]
        : resource === "agencies"
          ? [
              { label: "Branches", value: counts?.branches ?? 0 },
              { label: "Team members", value: counts?.users ?? 0 },
              { label: "Status", value: t(record.status) },
            ]
          : resource === "agents"
            ? [
                {
                  label: "Role",
                  value: record.role
                    ? t(standardRoleNames[record.role.code] ?? record.role.name)
                    : "—",
                },
                { label: "Branch", value: record.branch?.name ?? "—" },
                { label: "Status", value: t(record.status) },
              ]
            : resource === "routes"
              ? [
                  { label: "Source", value: String(record.source ?? "—") },
                  {
                    label: "Destination",
                    value: String(record.destination ?? "—"),
                  },
                  { label: "Stops", value: stops.length },
                ]
              : resource === "buses"
                ? [
                    {
                      label: "Registration number",
                      value: String(record.registrationNumber ?? "—"),
                    },
                    {
                      label: "Total seats",
                      value: String(record.totalSeats ?? "—"),
                    },
                    {
                      label: "Bus type",
                      value: String(record.busType ?? "—").replaceAll("_", " "),
                    },
                  ]
                : [
                    { label: "Status", value: t(record.status) },
                    { label: "Branch", value: record.branch?.name ?? "—" },
                  ];
  return (
    <>
      <RecordPage
      title={title}
      summary={summary}
      description={
        mode === "detail"
          ? "Record information and related activity."
          : "Complete the required information below and save your changes."
      }
      backHref={mode === "edit" ? detailHref : parentHref}
      onBack={onCancel}
      backLabel={mode === "edit" ? "Back to details" : "Back to list"}
      eyebrow={
        mode === "new"
          ? "New record"
          : mode === "edit"
            ? "Edit record"
            : config.singular
      }
      hideHero={resource === "agents" && mode === "new"}
      actions={
        mode === "detail" && record ? (
          <>
            <Badge>{record.status}</Badge>
            {can("update") && <EditRecordLink href={`${detailHref}/edit`} />}
            {(can("update") || can("delete")) &&
              id &&
              (record.status === "INACTIVE" ? (
                <Button
                  variant="secondary"
                  disabled={saving}
                  onClick={() => void activateRecord()}
                >
                  <CheckCircle size={15} />
                  {t("Activate")}
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  disabled={saving}
                  onClick={() => setDeactivateModalOpen(true)}
                >
                  <Ban size={15} />
                  {t("Deactivate")}
                </Button>
              ))}
            {can("delete") &&
              id &&
              (resource === "buses" ||
                resource === "drivers" ||
                resource === "routes" ||
                resource === "stops") && (
                <DeleteRecordButton
                  resource={resource}
                  id={id}
                  returnHref={
                    resource === "stops"
                      ? `/dashboard/routes/${String(record.routeId)}`
                      : base
                  }
                />
              )}
            {can("delete") && id && ["agencies", "branches", "agents"].includes(resource) &&
              <Button variant="destructive" disabled={saving} onClick={() => void removeManagementRecord()}><Trash2 size={16} /> Delete</Button>}
          </>
        ) : undefined
      }
    >
      {error && (
        <div className="state-message state-error" role="alert">
          {t(error)}
        </div>
      )}
      {loading ? (
        <RecordSkeleton />
      ) : mode === "detail" ? (
        record && (
          <>
            <RecordSection title="Overview">
              <RecordFields
                fields={[
                  ...editableFields.map((field) => ({
                    label: field.label,
                    value: Array.isArray(record[field.key])
                      ? (record[field.key] as string[]).join(", ")
                      : field.type === "date" && record[field.key]
                        ? new Date(
                            String(record[field.key]),
                          ).toLocaleDateString(locale, { timeZone: "UTC" })
                        : String(record[field.key] ?? "—"),
                  })),
                  ...(resource === "drivers" ? [{ label: "Operator", value: (record.operator as { name?: string } | null)?.name ?? "Self (our fleet)" }] : []),
                  ...(resource === "stops" ? [{ label: "Stop type", value: record.category === "HOTEL" ? "Hotel" : record.category === "REST_STOP" ? "Rest stop" : "Stop" }] : []),

                  ...(resource === "agents" && record.role
                    ? [
                        {
                          label: "Role",
                          value: t(
                            standardRoleNames[record.role.code] ??
                              record.role.name,
                          ),
                        },
                      ]
                    : []),
                  ...(record.branch
                    ? [
                        {
                          label: "Branch",
                          value: (
                            <Link
                              className="text-link"
                              href={`/dashboard/branches/${record.branch.id}`}
                            >
                              {record.branch.name}
                            </Link>
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            </RecordSection>
            {resource === "buses" && can("update") && (
              <RecordSection title="Seat layout">
                <p className="record-help">
                  {t(
                    "Manage seat names, availability and the passenger layout.",
                  )}
                </p>
                <Link
                  className="button button-secondary"
                  href={`${detailHref}/edit?step=layout`}
                >
                  {t("Edit seat layout")}
                </Link>
              </RecordSection>
            )}
            {resource === "routes" && (
              <RecordSection title="Stops">
                <RouteStopsManager
                  routeId={id!}
                  initialStops={stops}
                  canAdd={user?.role === "SUPER_ADMIN" || Boolean(user?.permissions.includes("stop:create"))}
                  canUpdate={user?.role === "SUPER_ADMIN" || Boolean(user?.permissions.includes("stop:update"))}
                  canDelete={user?.role === "SUPER_ADMIN" || Boolean(user?.permissions.includes("stop:delete"))}
                  onChange={(rows) => setRecord((current) => current ? { ...current, stops: rows } : current)}
                />
              </RecordSection>
            )}
            {resource === "stops" && (
              <StopPoints id={id!} record={record} canEdit={can("update")} />
            )}
            {resource === "branches" && canManageTeam(user?.role) && (
              <RecordSection
                title="Branch team"
                description="View the people assigned to this operating location."
              >
                <Link
                  className="record-related-link"
                  href={`/dashboard/team?agencyId=${encodeURIComponent(String(record.agencyId))}&branchId=${encodeURIComponent(record.id)}`}
                >
                  {t("View team members")} <ArrowUpRight size={17} />
                </Link>
                {!branchAdmins.length && isAgencyOwner(user?.role) && (
                  <Link
                    className="button button-secondary"
                    href={`/dashboard/team/new?agencyId=${encodeURIComponent(String(record.agencyId))}&branchId=${encodeURIComponent(record.id)}&role=BRANCH_ADMIN`}
                  >
                    {t("Appoint admin")}
                  </Link>
                )}
              </RecordSection>
            )}
            <RecordSection title="Record information">
              <RecordFields
                fields={[
                  { label: "Record ID", value: record.id },
                  {
                    label: "Created",
                    value: record.createdAt
                      ? new Date(String(record.createdAt)).toLocaleDateString(
                          locale,
                        )
                      : "—",
                  },
                ]}
              />
            </RecordSection>
          </>
        )
      ) : !can(mode === "new" ? "create" : "update") ? (
        <div className="state-message">
          {t("You do not have permission to change this record.")}
        </div>
      ) : (
        <>
        <ValidatedForm
          id={editingRoute ? "route-edit-form" : undefined}
          className="record-form"
          onSubmit={(event) => void save(event)}
        >
          <RecordSection
            title="Record information"
            description="Fields marked with * are required."
          >
            <div className="record-form-grid">
              {user?.role === "SUPER_ADMIN" &&
                resource !== "agencies" &&
                resource !== "stops" && (
                  <label>
                    <span className="field-caption">
                      {t("Agency")}
                      <RequiredMark required />
                    </span>
                    <select
                      required
                      value={agencyId}
                      disabled={mode === "edit"}
                      onChange={(event) => {
                        setAgencyId(event.target.value);
                        setOptionsLoading(true);
                        update("branchId", "");
                        update("operatorId", "");
                        setSelectedBranchIds([]);
                        update("roleId", "");
                      }}
                    >
                      <option value="">{t("Select agency")}</option>
                      {agencies.map((agency) => (
                        <option key={agency.id} value={agency.id}>
                          {agency.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              {editableFields.map((field) => (
                <label
                  key={field.key}
                  htmlFor={
                    field.type === "password"
                      ? `record-${field.key}`
                      : undefined
                  }
                >
                  <span>
                    {t(field.label)}
                    {field.required && (
                      <span className="record-required"> *</span>
                    )}
                  </span>
                  {resource === "routes" && field.key === "type" ? (
                    <select value={form.type ?? "TRANSPORT"} onChange={(event) => update("type", event.target.value)}>
                      <option value="TRANSPORT">Normal trips</option>
                      <option value="TOUR">Tour packages</option>
                    </select>
                  ) : ["city", "state", "source", "destination"].includes(
                    field.key,
                  ) ? (
                    <LocationInput
                      value={form[field.key] ?? ""}
                      kind={field.key === "state" ? "state" : "city"}
                      required={field.required && !(resource === "routes" && field.key === "destination" && form.type === "TOUR")}
                      onValueChange={(value) => update(field.key, value)}
                    />
                  ) : field.type === "textarea" ? (
                    <textarea
                      value={form[field.key] ?? ""}
                      onChange={(event) =>
                        update(field.key, event.target.value)
                      }
                    />
                  ) : field.type === "password" ? (
                    <PasswordControl
                      id={`record-${field.key}`}
                      value={form[field.key] ?? ""}
                      required={field.required}
                      minLength={field.minLength}
                      autoComplete="new-password"
                      onChange={(event) =>
                        update(field.key, event.target.value)
                      }
                    />
                  ) : (
                    <input
                      type={field.type ?? "text"}
                      value={resource === "routes" && mode === "new" && field.key === "code" ? generatedRouteCode : form[field.key] ?? ""}
                      required={field.required}
                      minLength={field.minLength}
                      min={field.type === "number" ? 0 : undefined}
                      step={field.type === "number" ? 1 : undefined}
                      readOnly={resource === "routes" && mode === "new" && field.key === "code"}
                      disabled={
                        mode === "edit" &&
                        resource === "agents" &&
                        field.key === "email"
                      }
                      onChange={(event) =>
                        update(field.key, event.target.value)
                      }
                    />
                  )}
                  {resource === "routes" && mode === "new" && field.key === "code" && <small className="record-help">Generated from the source and destination. It updates as you fill in the route.</small>}
                  {field.help && (
                    <small className="record-help">{t(field.help)}</small>
                  )}
                </label>
              ))}
              {resource === "drivers" && (
                <label>
                  <span>{t("Operator")}</span>
                  <select value={form.operatorId ?? ""} disabled={operatorsLoading} onChange={(event) => update("operatorId", event.target.value)}>
                    <option value="">Self (our fleet)</option>
                    {operators.map((operator) => <option key={operator.id} value={operator.id}>{operator.name}</option>)}
                  </select>
                </label>
              )}
              {(resource === "agents" || resource === "drivers") && (
                <div className="record-branch-field">
                  <BranchMultiSelect
                    branches={branches.filter((branch) => branch.status !== "INACTIVE" || selectedBranchIds.includes(branch.id)).map((branch) => ({ id: branch.id, name: branch.status === "INACTIVE" ? `${branch.name} (Inactive)` : branch.name }))}
                    selectedIds={selectedBranchIds.length ? selectedBranchIds : user?.role === "BRANCH_ADMIN" && mode === "new" && user.branchId ? [user.branchId] : []}
                    onChange={(ids) => {
                      setSelectedBranchIds(ids);
                      update("branchId", ids.includes(form.branchId) ? form.branchId : ids[0] ?? "");
                    }}
                    currentBranchId={user?.branchId ?? undefined}
                    disabled={optionsLoading || !canEditBranchAssignment}
                    label="Branches"
                    required={resource === "drivers" || mode === "new" || !record?.role || record.role.isSystem || record.role.scope === "BRANCH"}
                  />
                  {resource === "agents" && isAgencyOwner(user?.role) && agencyId && <button className="record-add-branch-button" type="button" onClick={() => { setAddBranchOpen(true); setBranchCreateError(""); }}>+ Add new branch</button>}
                  {addBranchOpen && resource === "agents" && (
                    <div className="record-inline-branch-form">
                      <label>
                        <span>{t("Branch name")} *</span>
                        <input required minLength={2} value={newBranchName} onChange={(event) => setNewBranchName(event.target.value)} />
                      </label>
                      <label>
                        <span>{t("Code")} *</span>
                        <input required minLength={2} value={newBranchCode} onChange={(event) => setNewBranchCode(event.target.value)} />
                      </label>
                      {branchCreateError && <p className="state-message state-error" role="alert">{branchCreateError}</p>}
                      <div className="record-inline-branch-actions">
                        <Button type="button" variant="secondary" onClick={() => setAddBranchOpen(false)}>{t("Cancel")}</Button>
                        <Button type="button" disabled={branchCreating || newBranchName.trim().length < 2 || newBranchCode.trim().length < 2} onClick={() => void createBranchFromTeamForm()}>{branchCreating ? t("Creating…") : t("Add branch")}</Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {resource === "agents" && (
                <label>
                  {t("Role")}
                  <select
                    value={form.roleId ?? ""}
                    disabled={optionsLoading || user?.role === "BRANCH_ADMIN"}
                    onChange={(event) => update("roleId", event.target.value)}
                  >
                    <option value="">{t("Employee (default)")}</option>
                    {roles
                      .filter(
                        (role) =>
                          role.code === "AGENT" ||
                          (isAgencyOwner(user?.role) &&
                            (role.code === "BRANCH_ADMIN" ||
                              role.id === record?.roleId)),
                      )
                      .map((role) => (
                        <option key={role.id} value={role.id}>
                          {t(standardRoleNames[role.code] ?? role.name)}
                        </option>
                      ))}
                  </select>
                  <small>
                    {t(
                      standardRoleDescriptions[
                        roles.find((role) => role.id === form.roleId)?.code ??
                          "AGENT"
                      ] ?? "Custom access is managed by the agency owner.",
                    )}
                  </small>
                </label>
              )}
              {mode === "edit" && (
                <label>
                  {t("Status")}
                  <select
                    value={form.status}
                    onChange={(event) => update("status", event.target.value)}
                  >
                    <option value="ACTIVE">{t("Active")}</option>
                    <option value="INACTIVE">{t("Inactive")}</option>
                  </select>
                </label>
              )}
            </div>
          </RecordSection>
          {!editingRoute && formFooter}
        </ValidatedForm>
        {editingRoute && (
          <RecordSection
            title="Stops"
            description="Add, edit, or arrange stops on this route. Stop changes save immediately."
          >
            <RouteStopsManager
              routeId={id!}
              initialStops={stops}
              canAdd={user?.role === "SUPER_ADMIN" || Boolean(user?.permissions.includes("stop:create"))}
              canUpdate={user?.role === "SUPER_ADMIN" || Boolean(user?.permissions.includes("stop:update"))}
              canDelete={user?.role === "SUPER_ADMIN" || Boolean(user?.permissions.includes("stop:delete"))}
              onChange={(rows) => setRecord((current) => current ? { ...current, stops: rows } : current)}
            />
          </RecordSection>
        )}
        {editingRoute && formFooter}
        </>
      )}
    </RecordPage>
    {deactivateModalOpen && record && id && (
      <DeactivateRecordModal
        open={deactivateModalOpen}
        resource={resource}
        id={id}
        recordName={nameOf(record, config.singular)}
        onClose={() => setDeactivateModalOpen(false)}
        onConfirm={performDeactivation}
      />
    )}
  </>
  );
}

function StopPoints({
  id,
  record,
  canEdit,
}: {
  id: string;
  record: RecordData;
  canEdit: boolean;
}) {
  const t = useTranslations();
  const [pointType, setPointType] = useState("BOARDING");
  const [timeOffset, setTimeOffset] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [points, setPoints] = useState(
    (record.points ?? []) as api.Stop["points"],
  );
  return (
    <RecordSection title="Boarding / drop-off">
      <div className="record-permissions">
        {points.map((point) => (
          <Badge key={point.pointType}>{point.pointType}</Badge>
        ))}
      </div>
      {canEdit && (
        <ValidatedForm
          className="record-form"
          onSubmit={(event) => {
            event.preventDefault();
            setBusy(true);
            setMessage("");
            void api
              .configurePoint(id, {
                pointType,
                timeOffset: timeOffset ? Number(timeOffset) : undefined,
                status: "ACTIVE",
              })
              .then(() => api.getStop(id))
              .then((value) => {
                setPoints(value.points);
                setMessage("Point saved.");
              })
              .catch((cause) =>
                setMessage(
                  cause instanceof Error
                    ? cause.message
                    : "Unable to configure point",
                ),
              )
              .finally(() => setBusy(false));
          }}
        >
          <div className="record-form-grid">
            <label>
              {t("Point type")}
              <select
                value={pointType}
                onChange={(event) => setPointType(event.target.value)}
              >
                {["BOARDING", "DROP_OFF", "BOTH"].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              {t("Minutes from route origin")}
              <input
                type="number"
                min="0"
                value={timeOffset}
                onChange={(event) => setTimeOffset(event.target.value)}
              />
            </label>
          </div>
          <Button type="submit" loading={busy}>
            {t("Configure point")}
          </Button>
        </ValidatedForm>
      )}
      {message && <p role="status">{t(message)}</p>}
    </RecordSection>
  );
}
