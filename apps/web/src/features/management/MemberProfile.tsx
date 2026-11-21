"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import {
  FileImage,
  Upload,
  Eye,
  Trash2,
  Plus,
  Pencil,
  Power,
  PowerOff,
  Layers,
  Activity,
} from "lucide-react";
import {
  getTeamMemberProfile,
  getUserDocuments,
  readUserDocument,
  uploadUserDocument,
  deleteUserDocument,
  restoreUserDocument,
  deactivateAgent,
  activateAgent,
  deleteAgent,
  getBookings,
  getAgentPerformance,
  getAuditLogs,
  getWorkspaceRoles,
  assignWorkspaceRole,
  customizeWorkspaceMember,
  type TeamMemberProfile,
  type WorkspaceRole,
  type PermissionOption,
  type UserDocument,
  type AgentPerformance,
  type BookingRecord,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { useTranslations } from "../../i18n/LocaleProvider";
import { useFormattingLocale } from "../../i18n/format-client";
import { RecordPage, RecordSection, RecordFields } from "../../ui/RecordPage";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { DataTable } from "../../ui/DataTable";
import { RecordSkeleton } from "../../ui/Skeleton";
import { RestoreRecordButton } from "../../ui/RestoreRecordButton";
import { RequiredMark } from "../../ui/RequiredMark";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { useConfirmation } from "../../ui/ConfirmationModal";
import "../../styles/member-profile.css";
import "../../styles/record-ownership.css";

const documentTypeLabels: Record<string, string> = {
  IDENTITY: "Identity document",
  ADDRESS: "Address proof",
  EMPLOYMENT: "Employment document",
  OTHER: "Other document",
};

const VALID_TABS = ["roles", "docs", "bookings", "performance", "logs", "info"] as const;
type TabKey = (typeof VALID_TABS)[number];

export function MemberProfile({ id }: { id: string }) {
  const t = useTranslations();
  const locale = useFormattingLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const confirm = useConfirmation();

  // Tab state synced with URL search params
  const tabParam = searchParams.get("tab") as TabKey | null;
  const initialTab: TabKey = tabParam && VALID_TABS.includes(tabParam) ? tabParam : "info";
  const [tab, setTab] = useState<TabKey>(initialTab);

  useEffect(() => {
    const currentParam = searchParams.get("tab") as TabKey | null;
    if (currentParam && VALID_TABS.includes(currentParam) && currentParam !== tab) {
      setTab(currentParam);
    }
  }, [searchParams]);

  function handleTabChange(nextTab: TabKey) {
    setTab(nextTab);
    const params = new URLSearchParams(window.location.search);
    params.set("tab", nextTab);
    router.replace(`?${params.toString()}`, { scroll: false });
  }

  // Profile data
  const [member, setMember] = useState<TeamMemberProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editingAccess, setEditingAccess] = useState(false);
  const [accessLoading, setAccessLoading] = useState(false);
  const [accessSaving, setAccessSaving] = useState(false);
  const [accessError, setAccessError] = useState("");
  const [availableRoles, setAvailableRoles] = useState<WorkspaceRole[]>([]);
  const [permissionOptions, setPermissionOptions] = useState<PermissionOption[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);

  // Action states
  const [statusActionLoading, setStatusActionLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Documents state
  const [documents, setDocuments] = useState<UserDocument[]>([]);
  const [documentVisibility, setDocumentVisibility] = useState("active");
  const [savingDoc, setSavingDoc] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [docLabel, setDocLabel] = useState("");
  const [documentType, setDocumentType] = useState("IDENTITY");
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState<string | null>(null);

  // Bookings state
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [bookingsMeta, setBookingsMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingPage, setBookingPage] = useState(1);
  const [bookingSearch, setBookingSearch] = useState("");
  const [bookingStatus, setBookingStatus] = useState("");
  const [bookingType, setBookingType] = useState("");
  const [bookingDate, setBookingDate] = useState("");

  // Performance state
  const [performance, setPerformance] = useState<AgentPerformance | null>(null);
  const [performanceLoading, setPerformanceLoading] = useState(false);

  // Logs state
  const [logs, setLogs] = useState<
    Array<{
      id: string;
      action: string;
      entityType: string;
      entityId: string | null;
      branch?: { id: string; name: string } | null;
      createdAt: string;
      actor?: { id: string; firstName: string; lastName: string } | null;
    }>
  >([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const canWrite =
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes("agent:update"));
  const canEditAccess = Boolean(
    member &&
      canWrite &&
      (user?.role === "AGENCY_ADMIN" || user?.role === "SUPER_ADMIN") &&
      member.id !== user?.id &&
      member.role.code !== "SUPER_ADMIN",
  );

  async function openAccessEditor() {
    if (!member || !canEditAccess) return;
    setEditingAccess(true);
    setAccessLoading(true);
    setAccessError("");
    try {
      const data = await getWorkspaceRoles(
        user?.role === "SUPER_ADMIN" ? member.agencyId : undefined,
      );
      setAvailableRoles(data.roles);
      setPermissionOptions(data.permissions);
      setSelectedRoleId(member.role.id);
      setSelectedPermissions(
        member.role.permissions.map(({ permission }) => permission.code),
      );
    } catch (cause) {
      setAccessError(
        cause instanceof Error ? cause.message : "Unable to load permissions",
      );
    } finally {
      setAccessLoading(false);
    }
  }

  async function saveAccessChanges() {
    if (!member || !canEditAccess || accessSaving || accessLoading) return;
    const role = availableRoles.find((item) => item.id === selectedRoleId);
    if (!role) {
      setAccessError("Select an available role before saving.");
      return;
    }
    const selected = [...new Set(selectedPermissions)].sort();
    const rolePermissions = [...role.permissions].sort();
    const custom = selected.join("|") !== rolePermissions.join("|");
    if (custom && role.scope === "BRANCH" && !member.branchId) {
      setAccessError("Assign this member to a branch before customizing a branch role.");
      return;
    }
    if (!custom && selectedRoleId === member.role.id) {
      setEditingAccess(false);
      return;
    }
    if (
      !(await confirm({
        title: "Save access changes?",
        description: "The selected role and permissions control this member's access to agency records and workflows.",
        confirmLabel: "Save changes",
      }))
    ) return;
    setAccessSaving(true);
    setAccessError("");
    try {
      if (custom) {
        await customizeWorkspaceMember(member.id, {
          agencyId: user?.role === "SUPER_ADMIN" ? member.agencyId : undefined,
          name: `${role.name} for ${member.firstName} ${member.lastName}`.slice(0, 80),
          scope: role.scope === "BRANCH" ? "BRANCH" : "AGENCY",
          permissions: selected,
        });
      } else {
        await assignWorkspaceRole(
          member.id,
          role.id,
          user?.role === "SUPER_ADMIN" ? member.agencyId : undefined,
        );
      }
      setMember(await getTeamMemberProfile(member.id));
      setEditingAccess(false);
      setSuccess(t("Role and permissions updated."));
    } catch (cause) {
      setAccessError(
        cause instanceof Error ? cause.message : "Unable to save role and permissions",
      );
    } finally {
      setAccessSaving(false);
    }
  }

  // Fetch Member Profile
  useEffect(() => {
    let active = true;
    setLoading(true);
    void Promise.all([getTeamMemberProfile(id), getUserDocuments(id, documentVisibility)])
      .then(([profile, files]) => {
        if (!active) return;
        setMember(profile);
        setDocuments(files);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error ? cause.message : "Unable to load team member profile",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, documentVisibility]);

  // Fetch Bookings when tab === "bookings"
  useEffect(() => {
    if (tab !== "bookings") return;
    let active = true;
    setBookingsLoading(true);
    const params: Record<string, string> = {
      employee: id,
      page: String(bookingPage),
      limit: "10",
    };
    if (bookingSearch.trim()) params.search = bookingSearch.trim();
    if (bookingStatus) params.status = bookingStatus;
    if (bookingType) params.type = bookingType;
    if (bookingDate) params.date = bookingDate;

    void getBookings(params)
      .then((res) => {
        if (!active) return;
        setBookings(res.data);
        setBookingsMeta(res.meta);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setBookingsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, tab, bookingPage, bookingSearch, bookingStatus, bookingType, bookingDate]);

  // Fetch Performance when tab === "performance"
  useEffect(() => {
    if (tab !== "performance") return;
    let active = true;
    setPerformanceLoading(true);
    void getAgentPerformance(id)
      .then((data) => {
        if (!active) return;
        setPerformance(data);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setPerformanceLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, tab]);

  // Fetch Audit Logs when tab === "logs"
  useEffect(() => {
    if (tab !== "logs") return;
    let active = true;
    setLogsLoading(true);
    void getAuditLogs({ actorId: id })
      .then((data) => {
        if (!active) return;
        setLogs(data);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLogsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, tab]);

  const fullName = member
    ? `${member.firstName} ${member.lastName}`
    : "Team member";

  // Deactivate handler
  async function handleDeactivate() {
    if (
      !(await confirm({
        title: "Deactivate team member?",
        description: `Are you sure you want to deactivate ${fullName}? They will be immediately logged out and will not be able to access the system until reactivated.`,
        confirmLabel: "Deactivate member",
        destructive: true,
      }))
    )
      return;

    setStatusActionLoading(true);
    setError("");
    setSuccess("");
    try {
      await deactivateAgent(id);
      const refreshed = await getTeamMemberProfile(id);
      setMember(refreshed);
      setSuccess(t("Team member has been deactivated."));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to deactivate member");
    } finally {
      setStatusActionLoading(false);
    }
  }

  // Activate handler
  async function handleActivate() {
    if (
      !(await confirm({
        title: "Activate team member?",
        description: `Are you sure you want to activate ${fullName}? They will be able to log in and access the system according to their assigned role.`,
        confirmLabel: "Activate member",
      }))
    )
      return;

    setStatusActionLoading(true);
    setError("");
    setSuccess("");
    try {
      await activateAgent(id);
      const refreshed = await getTeamMemberProfile(id);
      setMember(refreshed);
      setSuccess(t("Team member has been activated."));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to activate member");
    } finally {
      setStatusActionLoading(false);
    }
  }

  // Delete handler
  async function handleDelete() {
    if (
      !(await confirm({
        title: "Delete team member?",
        description: `This moves ${fullName} to Deleted state. Their active sessions will be revoked. Deleted members can be restored for six calendar months.`,
        confirmLabel: "Delete member",
        destructive: true,
      }))
    )
      return;

    setDeleting(true);
    setError("");
    try {
      await deleteAgent(id);
      router.replace("/dashboard/team");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete member");
      setDeleting(false);
    }
  }

  // Document upload handler
  async function handleUploadDoc(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || savingDoc) return;
    const form = event.currentTarget;
    setError("");
    setSuccess("");

    if (
      file.size > 1048576 ||
      !["image/png", "image/jpeg", "image/webp"].includes(file.type)
    ) {
      setError(t("Choose a PNG, JPEG or WebP image up to 1 MB."));
      return;
    }

    setSavingDoc(true);
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(new Error("Unable to read image"));
        reader.readAsDataURL(file);
      });
      const doc = await uploadUserDocument(id, {
        label: docLabel.trim(),
        documentType,
        fileName: file.name,
        mimeType: file.type,
        base64: data,
      });
      setDocuments((current) => [doc, ...current]);
      setPreviews((current) => ({
        ...current,
        [doc.id]: `data:${file.type};base64,${data}`,
      }));
      setFile(null);
      setDocLabel("");
      setDocumentType("IDENTITY");
      form.reset();
      setSuccess(t("Document uploaded successfully."));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to upload document");
    } finally {
      setSavingDoc(false);
    }
  }

  // Document preview handler
  async function previewDoc(doc: UserDocument) {
    setActiveDocumentId(doc.id);
    if (previews[doc.id]) return;
    setPreviewing(doc.id);
    try {
      const result = await readUserDocument(id, doc.id);
      setPreviews((current) => ({ ...current, [doc.id]: result.dataUrl }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to preview document");
    } finally {
      setPreviewing(null);
    }
  }

  // Document remove handler
  async function removeDoc(doc: UserDocument) {
    if (
      !(await confirm({
        title: "Delete document?",
        description: "This moves the document to Deleted. It can be restored for six calendar months.",
        confirmLabel: "Delete document",
        destructive: true,
      }))
    )
      return;

    setSavingDoc(true);
    try {
      await deleteUserDocument(id, doc.id);
      setDocuments((current) => current.filter((item) => item.id !== doc.id));
      if (activeDocumentId === doc.id) setActiveDocumentId(null);
      setSuccess(t("Document deleted."));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to delete document");
    } finally {
      setSavingDoc(false);
    }
  }

  const shownPermissions = editingAccess && permissionOptions.length
    ? permissionOptions
    : (member?.role.permissions.map(({ permission }) => permission) ?? []);
  const permissionsByGroup = shownPermissions.reduce((acc, permission) => {
    const parts = permission.code.split(":");
    const group = parts[0] || "general";
    if (!acc[group]) acc[group] = [];
    acc[group].push(permission);
    return acc;
  }, {} as Record<string, Array<{ code: string; description: string }>>);
  const selectedRole = availableRoles.find((role) => role.id === selectedRoleId);
  const hasCustomPermissions = Boolean(
    selectedRole &&
      [...selectedPermissions].sort().join("|") !==
        [...selectedRole.permissions].sort().join("|"),
  );

  return (
    <RecordPage
      title={fullName}
      description="Personal information, organization access, assigned documents, performance, and activity."
      eyebrow="Team member"
      backHref="/dashboard/team"
      backLabel="Back to team members"
      actions={
        member ? (
          <div className="member-header-actions">
            <Badge>{t(member.status)}</Badge>
            {canWrite && (
              <Link
                className="button button-secondary"
                href={`/dashboard/team/${id}/edit`}
              >
                <Pencil size={15} />
                {t("Edit")}
              </Link>
            )}
            {canWrite && member.id !== user?.id && (
              <>
                {member.status === "ACTIVE" ? (
                  <Button
                    variant="secondary"
                    loading={statusActionLoading}
                    onClick={handleDeactivate}
                  >
                    <PowerOff size={15} />
                    {t("Deactivate")}
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    loading={statusActionLoading}
                    onClick={handleActivate}
                  >
                    <Power size={15} />
                    {t("Activate")}
                  </Button>
                )}
                <Button
                  variant="destructive"
                  loading={deleting}
                  onClick={handleDelete}
                >
                  <Trash2 size={15} />
                  {t("Delete")}
                </Button>
              </>
            )}
          </div>
        ) : undefined
      }
      summary={
        member
          ? [
              { label: "Role", value: t(member.role.name) },
              { label: "Agency", value: member.agency.name },
              {
                label: "Branch",
                value: member.branch?.name ?? t("Agency wide"),
              },
              { label: "Documents", value: documents.length },
            ]
          : undefined
      }
    >
      {error && (
        <div className="state-message state-error" role="alert">
          {t(error)}
        </div>
      )}
      {success && (
        <div className="state-message" role="status">
          {success}
        </div>
      )}

      {loading ? (
        <RecordSkeleton />
      ) : !member ? (
        <p>{t("Team member not found.")}</p>
      ) : (
        <>
          {/* Tabs Navigation */}
          <nav className="member-tabs" aria-label={t("User profile sections")}>
            {[
              ["roles", "Role & permissions"],
              ["docs", "Docs"],
              ["bookings", "Booking"],
              ["performance", "Performance"],
              ["logs", "Logs"],
              ["info", "Info"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-current={tab === key ? "page" : undefined}
                className={tab === key ? "active" : ""}
                onClick={() => handleTabChange(key as TabKey)}
              >
                {t(label)}
                {key === "docs" && <span>{documents.length}</span>}
                {key === "bookings" && bookingsMeta.total > 0 && (
                  <span>{bookingsMeta.total}</span>
                )}
              </button>
            ))}
          </nav>

          {/* TAB 1: INFO */}
          {tab === "info" && (
            <div className="member-info-layout">
              <RecordSection
                title="Personal & Contact Information"
                description="Core contact and identity information for this member."
              >
                <RecordFields
                  fields={[
                    { label: "First name", value: member.firstName },
                    { label: "Last name", value: member.lastName },
                    { label: "Email address", value: member.email },
                    { label: "Phone number", value: member.phone || "—" },
                    {
                      label: "Job title",
                      value: member.personalDetails?.jobTitle || "—",
                    },
                    {
                      label: "Gender",
                      value: member.personalDetails?.gender
                        ? t(member.personalDetails.gender)
                        : "—",
                    },
                    {
                      label: "Date of birth",
                      value: member.personalDetails?.dateOfBirth
                        ? new Date(
                            member.personalDetails.dateOfBirth,
                          ).toLocaleDateString(locale, { timeZone: "UTC" })
                        : "—",
                    },
                  ]}
                />
              </RecordSection>

              <div className="member-info-cards-grid">
                <RecordSection title="Address & Location">
                  <RecordFields
                    fields={[
                      {
                        label: "Street address",
                        value: member.personalDetails?.address || "—",
                      },
                      {
                        label: "City",
                        value: member.personalDetails?.city || "—",
                      },
                      {
                        label: "State",
                        value: member.personalDetails?.state || "—",
                      },
                      {
                        label: "Country",
                        value: member.personalDetails?.country || "—",
                      },
                    ]}
                  />
                </RecordSection>

                <RecordSection title="Emergency Contact">
                  <RecordFields
                    fields={[
                      {
                        label: "Contact person",
                        value:
                          member.personalDetails?.emergencyContactName || "—",
                      },
                      {
                        label: "Contact phone",
                        value:
                          member.personalDetails?.emergencyContactPhone || "—",
                      },
                    ]}
                  />
                </RecordSection>
              </div>

              <div className="member-info-cards-grid">
                <RecordSection title="Organization & Branch Assignment">
                  <RecordFields
                    fields={[
                      { label: "Agency", value: member.agency.name },
                      {
                        label: "Primary branch",
                        value: member.branch?.name ?? t("Agency wide"),
                      },
                      {
                        label: "Assigned branches",
                        value: member.branchIds?.length
                          ? `${member.branchIds.length} branches assigned`
                          : member.branch?.name ?? t("Agency wide"),
                      },
                    ]}
                  />
                </RecordSection>

                <RecordSection title="Account & Security Status">
                  <RecordFields
                    fields={[
                      { label: "Account status", value: t(member.status) },
                      {
                        label: "Email verified",
                        value: t(member.emailVerifiedAt ? "Verified" : "Pending"),
                      },
                      {
                        label: "Onboarding completed",
                        value: t(member.onboardingCompleted ? "Yes" : "No"),
                      },
                      {
                        label: "Member since",
                        value: new Date(member.createdAt).toLocaleDateString(
                          locale,
                        ),
                      },
                      {
                        label: "Last updated",
                        value: new Date(member.updatedAt).toLocaleDateString(
                          locale,
                        ),
                      },
                    ]}
                  />
                </RecordSection>
              </div>
            </div>
          )}

          {/* TAB 2: DOCS */}
          {tab === "docs" && (
            <>
              <RecordSection
                title="Documents"
                description="Identity, address, and employment document images for verification."
              >
                <div style={{ marginBottom: 16 }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                    {t("Filter visibility")}:
                    <select
                      value={documentVisibility}
                      onChange={(e) => setDocumentVisibility(e.target.value)}
                    >
                      <option value="active">{t("Active documents")}</option>
                      <option value="deleted">{t("Deleted documents")}</option>
                      <option value="all">{t("All documents")}</option>
                    </select>
                  </label>
                </div>

                {documents.length ? (
                  <div className="member-document-grid">
                    {documents.map((doc) => (
                      <article key={doc.id} className="member-document">
                        <div className="member-document-image">
                          {previews[doc.id] ? (
                            <Image
                              src={previews[doc.id]}
                              alt={doc.label}
                              width={500}
                              height={320}
                              unoptimized
                            />
                          ) : (
                            <FileImage size={40} />
                          )}
                        </div>
                        <h3>{doc.label}</h3>
                        <p>
                          {t(documentTypeLabels[doc.documentType] ?? doc.documentType)}{" "}
                          · {Math.ceil(doc.size / 1024)} KB
                        </p>
                        <small>
                          {doc.fileName} ·{" "}
                          {new Date(doc.createdAt).toLocaleDateString(locale)}
                        </small>
                        <div className="member-document-actions">
                          {!doc.deletedAt && (
                            <Button
                              variant="secondary"
                              loading={previewing === doc.id}
                              onClick={() => void previewDoc(doc)}
                            >
                              <Eye size={15} />
                              {t("Preview")}
                            </Button>
                          )}
                          {doc.deletedAt && canWrite && (
                            <RestoreRecordButton
                              deletedAt={doc.deletedAt}
                              purgeAt={doc.purgeAt}
                              onRestore={async () => {
                                await restoreUserDocument(id, doc.id);
                                setDocuments((rows) =>
                                  rows.filter((row) => row.id !== doc.id),
                                );
                              }}
                            />
                          )}
                          {canWrite && !doc.deletedAt && (
                            <Button
                              variant="destructive"
                              disabled={savingDoc}
                              onClick={() => void removeDoc(doc)}
                              aria-label={`${t("Delete document")}: ${doc.label}`}
                            >
                              <Trash2 size={15} />
                            </Button>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="member-document-empty">
                    <FileImage size={36} />
                    <h3>{t("No documents uploaded")}</h3>
                    <p>
                      {t("Upload government ID, address proof, or employment agreements.")}
                    </p>
                  </div>
                )}
              </RecordSection>

              {activeDocumentId && previews[activeDocumentId] && (
                <RecordSection title="Document Preview">
                  <div className="member-access-actions">
                    <Button
                      variant="secondary"
                      onClick={() => setActiveDocumentId(null)}
                    >
                      {t("Close preview")}
                    </Button>
                    <a
                      className="button button-primary"
                      href={previews[activeDocumentId]}
                      download={
                        documents.find((d) => d.id === activeDocumentId)?.fileName
                      }
                    >
                      {t("Download image")}
                    </a>
                  </div>
                  <Image
                    className="member-document-full"
                    src={previews[activeDocumentId]}
                    alt={
                      documents.find((d) => d.id === activeDocumentId)?.label ??
                      t("Document preview")
                    }
                    width={1200}
                    height={900}
                    unoptimized
                  />
                </RecordSection>
              )}

              {canWrite && documents.length < 10 && (
                <RecordSection
                  title="Add Document Image"
                  description="PNG, JPEG or WebP · Up to 1 MB per image · Maximum 10 documents."
                >
                  <ValidatedForm className="record-form" onSubmit={handleUploadDoc}>
                    <div className="record-form-grid">
                      <label>
                        <span className="field-caption">
                          {t("Document title")}
                          <RequiredMark required />
                        </span>
                        <input
                          value={docLabel}
                          required
                          minLength={2}
                          maxLength={100}
                          placeholder="e.g. Aadhar card / Passport / Driver license"
                          onChange={(e) => setDocLabel(e.target.value)}
                        />
                      </label>
                      <label>
                        {t("Document type")}
                        <select
                          value={documentType}
                          onChange={(e) => setDocumentType(e.target.value)}
                        >
                          {["IDENTITY", "ADDRESS", "EMPLOYMENT", "OTHER"].map(
                            (val) => (
                              <option key={val} value={val}>
                                {t(documentTypeLabels[val])}
                              </option>
                            ),
                          )}
                        </select>
                      </label>
                    </div>
                    <label className="member-upload">
                      <span className="field-caption">
                        <Upload size={24} />
                        <strong>{t("Select document image")}</strong>
                        <RequiredMark required />
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        required
                        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                      />
                    </label>
                    <Button
                      type="submit"
                      loading={savingDoc}
                      disabled={!file || !docLabel.trim()}
                    >
                      <Plus size={16} />
                      {t("Upload document")}
                    </Button>
                  </ValidatedForm>
                </RecordSection>
              )}
            </>
          )}

          {/* Roles and permissions */}
          {tab === "roles" && (
            <RecordSection
              title="Role & Assigned Permissions"
              action={
                canEditAccess ? (
                  <div className="member-access-header-actions">
                    {editingAccess ? (
                      <>
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setEditingAccess(false);
                            setAccessError("");
                          }}
                          disabled={accessSaving}
                        >
                          {t("Cancel")}
                        </Button>
                        <Button
                          onClick={() => void saveAccessChanges()}
                          loading={accessSaving}
                          disabled={accessLoading || !selectedRole}
                        >
                          {t("Save changes")}
                        </Button>
                      </>
                    ) : (
                      <Button onClick={() => void openAccessEditor()}>
                        {t("Change role & permissions")}
                      </Button>
                    )}
                  </div>
                ) : undefined
              }
            >
              {accessError && editingAccess && (
                <div className="state-message state-error" role="alert">
                  {accessError}
                </div>
              )}
              <RecordFields
                fields={[
                  {
                    label: "Assigned role",
                    value: editingAccess ? (
                      <select
                        className="member-access-role-select"
                        aria-label={t("Assigned role")}
                        value={selectedRoleId}
                        disabled={accessLoading || accessSaving}
                        onChange={(event) => {
                          const nextRole = availableRoles.find(
                            (role) => role.id === event.target.value,
                          );
                          setSelectedRoleId(event.target.value);
                          setSelectedPermissions(nextRole?.permissions ?? []);
                          setAccessError("");
                        }}
                      >
                        {!availableRoles.some((role) => role.id === member.role.id) && (
                          <option value={member.role.id}>{t(member.role.name)}</option>
                        )}
                        {availableRoles
                          .filter(
                            (role) =>
                              role.code !== "SUPER_ADMIN" &&
                              (role.scope !== "BRANCH" ||
                                member.branchId ||
                                role.id === member.role.id),
                          )
                          .map((role) => (
                            <option key={role.id} value={role.id}>
                              {t(role.name)}
                            </option>
                          ))}
                      </select>
                    ) : t(member.role.name),
                  },
                  {
                    label: "Data scope",
                    value: t(
                      (editingAccess ? selectedRole?.scope : member.role.scope) === "BRANCH"
                        ? "Assigned branch only"
                        : "All agency branches",
                    ),
                  },
                  {
                    label: "Role classification",
                    value: t(
                      editingAccess && hasCustomPermissions
                        ? "Custom access for this member"
                        : (editingAccess ? selectedRole?.isSystem : member.role.isSystem)
                          ? "Standard system role"
                          : "Custom role",
                    ),
                  },
                ]}
              />

              {editingAccess && (
                <p className="member-access-help">
                  {accessLoading
                    ? t("Loading available roles and permissions...")
                    : t("Select a role, then check the permissions this member should have. Unchecked cards are available to add.")}
                </p>
              )}

              <div className="member-permission-section">
                <h3>
                  {t(editingAccess ? "Permissions by module" : "Granted Permissions by Module")}
                  {" "}({editingAccess ? selectedPermissions.length : member.role.permissions.length}
                  {editingAccess ? `/${permissionOptions.length}` : ""})
                </h3>

                {Object.keys(permissionsByGroup).length ? (
                  Object.entries(permissionsByGroup).map(([group, perms]) => (
                    <div key={group} className="member-permission-group">
                      <div className="member-permission-group-title">
                        <Layers size={16} aria-hidden="true" />
                        {t(group)}
                        <span>
                          {editingAccess
                            ? perms.filter((permission) =>
                                selectedPermissions.includes(permission.code),
                              ).length
                            : perms.length}
                          {editingAccess ? `/${perms.length}` : ""} {t("permissions")}
                        </span>
                      </div>
                      <div className="member-permissions">
                        {perms.map((permission) => {
                          const checked = editingAccess
                            ? selectedPermissions.includes(permission.code)
                            : true;
                          const restricted =
                            editingAccess &&
                            selectedRole?.scope === "BRANCH" &&
                            ["agency:create", "agency:update", "agency:delete"].includes(permission.code);
                          const name = t(
                            permission.code.split(":")[1]?.replaceAll("_", " ") ??
                              permission.code,
                          );
                          return editingAccess ? (
                            <label
                              key={permission.code}
                              className={`member-permission-card ${checked ? "is-selected" : ""} ${restricted ? "is-disabled" : ""}`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={accessLoading || accessSaving || restricted}
                                onChange={(event) =>
                                  setSelectedPermissions((current) =>
                                    event.target.checked
                                      ? [...new Set([...current, permission.code])]
                                      : current.filter((code) => code !== permission.code),
                                  )
                                }
                              />
                              <span>
                                <strong>{name}</strong>
                                <small>{t(permission.description)}</small>
                                {restricted && <small>{t("Requires an agency-wide role")}</small>}
                              </span>
                            </label>
                          ) : (
                            <article key={permission.code}>
                              <strong>{name}</strong>
                              <p>{t(permission.description)}</p>
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="record-help">
                    {t(accessLoading ? "Loading permissions..." : "No specific permissions assigned.")}
                  </p>
                )}
              </div>
              {editingAccess && (
                <div className="member-access-footer">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setEditingAccess(false);
                      setAccessError("");
                    }}
                    disabled={accessSaving}
                  >
                    {t("Cancel")}
                  </Button>
                  <Button
                    onClick={() => void saveAccessChanges()}
                    loading={accessSaving}
                    disabled={accessLoading || !selectedRole}
                  >
                    {t("Save changes")}
                  </Button>
                </div>
              )}
            </RecordSection>
          )}

          {/* TAB 4: BOOKINGS */}
          {tab === "bookings" && (
            <RecordSection
              title="Bookings by Member"
              description="Reservations booked or handled by this team member."
            >
              <DataTable
                mobileCards
                compactCards
                className="ownership-table customer-booking-table"
                title="Member Bookings"
                data={bookings}
                rowKey={(row) => row.id}
                loading={bookingsLoading}
                emptyMessage="No bookings created by this team member."
                searchValue={bookingSearch}
                onSearchChange={(val) => {
                  setBookingSearch(val);
                  setBookingPage(1);
                }}
                searchPlaceholder="Search PNR, passenger, or route"
                manualFiltering
                filters={[
                  {
                    id: "status",
                    label: "Status",
                    allLabel: "All statuses",
                    value: bookingStatus,
                    onChange: (val) => {
                      setBookingStatus(val);
                      setBookingPage(1);
                    },
                    options: [
                      { value: "CONFIRMED", label: "Confirmed" },
                      { value: "CANCELLED", label: "Cancelled" },
                    ],
                  },
                  {
                    id: "type",
                    label: "Trip type",
                    allLabel: "All types",
                    value: bookingType,
                    onChange: (val) => {
                      setBookingType(val);
                      setBookingPage(1);
                    },
                    options: [
                      { value: "TRANSPORT", label: "Normal trip" },
                      { value: "TOUR", label: "Tour package" },
                    ],
                  },
                  {
                    id: "date",
                    label: "Travel date",
                    type: "date",
                    value: bookingDate,
                    onChange: (val) => {
                      setBookingDate(val);
                      setBookingPage(1);
                    },
                  },
                ]}
                pagination={{
                  page: bookingPage,
                  pageSize: bookingsMeta.limit,
                  total: bookingsMeta.total,
                  totalPages: bookingsMeta.totalPages,
                  onPageChange: setBookingPage,
                }}
                columns={[
                  {
                    id: "pnr",
                    header: "Booking",
                    render: (row) => (
                      <div className="customer-booking-cell">
                        <Link
                          className="text-link"
                          href={`/dashboard/bookings/${encodeURIComponent(row.pnr)}`}
                        >
                          {row.pnr}
                        </Link>
                        <small>
                          {row.createdAt
                            ? new Date(row.createdAt).toLocaleDateString(locale)
                            : "—"}
                        </small>
                      </div>
                    ),
                  },
                  {
                    id: "trip",
                    header: "Trip · Route · Date",
                    render: (row) =>
                      row.trip ? (
                        <div className="customer-booking-cell">
                          <Link
                            className="text-link"
                            href={`/dashboard/trips/${encodeURIComponent(row.trip.id)}`}
                          >
                            {row.trip.tripCode}
                          </Link>
                          <span>
                            {row.trip.route?.source} → {row.trip.route?.destination}
                          </span>
                          <small>
                            {new Date(row.trip.travelDate).toLocaleDateString(
                              locale,
                            )}{" "}
                            · {row.trip.type === "TOUR" ? "Tour package" : "Normal trip"}
                          </small>
                        </div>
                      ) : (
                        <span>—</span>
                      ),
                  },
                  {
                    id: "passengers",
                    header: "Passengers · Total",
                    render: (row) => (
                      <div className="customer-booking-cell">
                        <strong>
                          {row.passengers?.length || 0} passengers
                        </strong>
                        <span>
                          {row.currency}{" "}
                          {Number(row.totalAmount || 0).toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                    ),
                  },
                  {
                    id: "status",
                    header: "Status",
                    render: (row) => (
                      <span
                        className={`customer-booking-status ${row.status.toLowerCase()}`}
                      >
                        {row.status}
                      </span>
                    ),
                  },
                  {
                    id: "branch",
                    header: "Branch",
                    render: (row) => (
                      <span>{row.branchName || row.branchId || "—"}</span>
                    ),
                  },
                ]}
              />
            </RecordSection>
          )}

          {/* TAB 5: PERFORMANCE */}
          {tab === "performance" && (
            <RecordSection
              title="Agent Performance & Sales Analytics"
              description="Booking volume, total revenue generated, commission earned, and fulfillment metrics."
            >
              {performanceLoading ? (
                <RecordSkeleton />
              ) : performance ? (
                <>
                  <div className="member-kpi-grid">
                    <div className="member-kpi-card">
                      <span>{t("Total Bookings")}</span>
                      <strong>{performance.totalBookings}</strong>
                      <small>
                        {performance.confirmedBookings} {t("confirmed")} ·{" "}
                        {performance.cancelledBookings} {t("cancelled")}
                      </small>
                    </div>

                    <div className="member-kpi-card">
                      <span>{t("Gross Sales Value")}</span>
                      <strong>
                        ₹
                        {performance.totalBookingValue.toLocaleString("en-IN", {
                          maximumFractionDigits: 0,
                        })}
                      </strong>
                      <small>{t("From confirmed bookings")}</small>
                    </div>

                    <div className="member-kpi-card">
                      <span>{t("Agent Commission")}</span>
                      <strong>
                        ₹
                        {performance.totalCommission.toLocaleString("en-IN", {
                          maximumFractionDigits: 0,
                        })}
                      </strong>
                      <small>{t("Net accrued commission")}</small>
                    </div>

                    <div className="member-kpi-card">
                      <span>{t("Cancellation Rate")}</span>
                      <strong>{performance.cancellationRate.toFixed(1)}%</strong>
                      <small>
                        {performance.cancelledBookings} {t("cancelled bookings")}
                      </small>
                    </div>

                    <div className="member-kpi-card">
                      <span>{t("Average Booking Value")}</span>
                      <strong>
                        ₹
                        {performance.averageBookingValue.toLocaleString("en-IN", {
                          maximumFractionDigits: 0,
                        })}
                      </strong>
                      <small>{t("Per confirmed booking")}</small>
                    </div>
                  </div>

                  <div className="member-performance-panels">
                    <div className="member-panel">
                      <h3>{t("Monthly Booking Volume & Value")}</h3>
                      {performance.monthly.length ? (
                        <div className="member-month-bars">
                          {(() => {
                            const maxVal = Math.max(
                              1,
                              ...performance.monthly.map((m) => m.bookings),
                            );
                            return performance.monthly.map((item) => (
                              <div key={item.month} className="member-month-col">
                                <span className="member-month-val">
                                  {item.bookings}
                                </span>
                                <div className="member-bar-track">
                                  <div
                                    className="member-bar-fill"
                                    style={{
                                      height: `${Math.max(6, (item.bookings / maxVal) * 100)}%`,
                                    }}
                                    title={`₹${item.value.toLocaleString("en-IN")}`}
                                  />
                                </div>
                                <span className="member-month-label">
                                  {item.month}
                                </span>
                              </div>
                            ));
                          })()}
                        </div>
                      ) : (
                        <p className="record-help">{t("No monthly trend data available yet.")}</p>
                      )}
                    </div>

                    <div className="member-panel">
                      <h3>{t("Booking Distribution")}</h3>
                      <div className="member-stat-breakdown">
                        <div className="member-stat-row">
                          <div className="member-stat-header">
                            <span>{t("Normal trips")}</span>
                            <strong>{performance.tripTypes.transport}</strong>
                          </div>
                          <div className="member-stat-track">
                            <div
                              className="member-stat-bar"
                              style={{
                                width: `${
                                  performance.totalBookings > 0
                                    ? (performance.tripTypes.transport /
                                        performance.totalBookings) *
                                      100
                                    : 0
                                }%`,
                              }}
                            />
                          </div>
                        </div>

                        <div className="member-stat-row">
                          <div className="member-stat-header">
                            <span>{t("Tour packages")}</span>
                            <strong>{performance.tripTypes.tour}</strong>
                          </div>
                          <div className="member-stat-track">
                            <div
                              className="member-stat-bar tour"
                              style={{
                                width: `${
                                  performance.totalBookings > 0
                                    ? (performance.tripTypes.tour /
                                        performance.totalBookings) *
                                      100
                                    : 0
                                }%`,
                              }}
                            />
                          </div>
                        </div>

                        <div className="member-stat-row">
                          <div className="member-stat-header">
                            <span>{t("Cancellation share")}</span>
                            <strong>
                              {performance.cancellationRate.toFixed(1)}%
                            </strong>
                          </div>
                          <div className="member-stat-track">
                            <div
                              className="member-stat-bar cancel"
                              style={{
                                width: `${Math.min(100, performance.cancellationRate)}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <p className="record-help">{t("No performance analytics available.")}</p>
              )}
            </RecordSection>
          )}

          {/* TAB 6: LOGS */}
          {tab === "logs" && (
            <RecordSection
              title="Activity & Audit Logs"
              description="Complete timeline of system events and operations performed by this team member."
            >
              {logsLoading ? (
                <RecordSkeleton />
              ) : logs.length ? (
                <div className="member-logs-table-container">
                  <table className="member-logs-table">
                    <thead>
                      <tr>
                        <th>{t("Timestamp")}</th>
                        <th>{t("Action")}</th>
                        <th>{t("Target Entity")}</th>
                        <th>{t("Entity ID")}</th>
                        <th>{t("Branch")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {logs.map((log) => (
                        <tr key={log.id}>
                          <td>
                            {new Date(log.createdAt).toLocaleString(locale)}
                          </td>
                          <td>
                            <strong style={{ color: "var(--ink, #1e293b)" }}>
                              {t(log.action.replaceAll("_", " "))}
                            </strong>
                          </td>
                          <td>
                            <Badge>{log.entityType}</Badge>
                          </td>
                          <td>
                            <code style={{ fontSize: 11, background: "#f1f5f9", padding: "2px 6px", borderRadius: 4 }}>
                              {log.entityId ? log.entityId.slice(0, 14) + "…" : "—"}
                            </code>
                          </td>
                          <td>{log.branch?.name ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="member-logs-empty">
                  <Activity size={32} style={{ margin: "0 auto 12px", color: "var(--muted, #94a3b8)" }} />
                  <p>{t("No activity logs recorded for this member yet.")}</p>
                </div>
              )}
            </RecordSection>
          )}
        </>
      )}
    </RecordPage>
  );
}
