"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Save, ArrowLeft } from "lucide-react";
import {
  getTeamMemberProfile,
  saveUserPersonalDetails,
  updateAgent,
  getBranches,
  getWorkspaceRoles,
  type WorkspaceRole,
  type TeamMemberProfile,
  type UserPersonalDetails,
} from "../auth/services/api-client";
import { useAuth } from "../auth/components/AuthProvider";
import { useTranslations } from "../../i18n/LocaleProvider";
import { RecordPage, RecordSection } from "../../ui/RecordPage";
import { RequiredMark } from "../../ui/RequiredMark";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { Button } from "../../ui/Button";
import { LocationInput } from "../../ui/LocationInput";
import { BranchMultiSelect } from "../../ui/BranchMultiSelect";
import { RecordSkeleton } from "../../ui/Skeleton";
import { useConfirmation } from "../../ui/ConfirmationModal";
import "../../styles/member-profile.css";

export function MemberEditForm({ id }: { id: string }) {
  const t = useTranslations();
  const router = useRouter();
  const { user } = useAuth();
  const confirm = useConfirmation();

  const [member, setMember] = useState<TeamMemberProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [core, setCore] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    status: "ACTIVE",
    branchId: "",
    branchIds: [] as string[],
    roleId: "",
  });

  const [details, setDetails] = useState<UserPersonalDetails>({
    dateOfBirth: null,
    gender: null,
    jobTitle: null,
    address: null,
    city: null,
    state: null,
    country: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
  });

  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [roles, setRoles] = useState<WorkspaceRole[]>([]);

  const canWrite =
    user?.role === "SUPER_ADMIN" ||
    Boolean(user?.permissions.includes("agent:update"));

  useEffect(() => {
    let active = true;
    void getTeamMemberProfile(id)
      .then((profile) => {
        if (!active) return;
        setMember(profile);
        setCore({
          firstName: profile.firstName,
          lastName: profile.lastName,
          email: profile.email,
          phone: profile.phone ?? "",
          status: profile.status,
          branchId: profile.branchId ?? "",
          branchIds: profile.branchIds?.length
            ? profile.branchIds
            : profile.branchId
              ? [profile.branchId]
              : [],
          roleId: profile.role.id,
        });

        if (profile.personalDetails) {
          setDetails({
            ...profile.personalDetails,
            dateOfBirth:
              profile.personalDetails.dateOfBirth?.slice(0, 10) ?? null,
          });
        }

        void getBranches(profile.agencyId)
          .then((items) => {
            if (active) setBranches(items as { id: string; name: string }[]);
          })
          .catch(() => undefined);

        void getWorkspaceRoles(
          user?.role === "SUPER_ADMIN" ? profile.agencyId : undefined,
        )
          .then((data) => {
            if (active) setRoles(data.roles);
          })
          .catch(() => undefined);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load team member",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, user?.role]);

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!canWrite || saving) return;

    const emailChanging = core.email.trim().toLowerCase() !== member?.email;
    if (
      !(await confirm({
        title: "Save team member changes?",
        description: emailChanging
          ? `The sign-in email will change to ${core.email}. The member will need to verify the new address.`
          : "Review the updated account, role assignment, work details, and personal information before saving.",
        confirmLabel: "Save changes",
      }))
    ) {
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const changes: Record<string, unknown> = {};
      if (core.firstName.trim() !== member?.firstName)
        changes.firstName = core.firstName.trim();
      if (core.lastName.trim() !== member?.lastName)
        changes.lastName = core.lastName.trim();
      if (core.email.trim().toLowerCase() !== member?.email)
        changes.email = core.email.trim().toLowerCase();
      if (core.phone.trim() !== (member?.phone ?? ""))
        changes.phone = core.phone.trim();
      if (core.status !== member?.status) changes.status = core.status;
      if ((core.branchId || null) !== member?.branchId)
        changes.branchId = core.branchId || null;
      if (
        JSON.stringify(core.branchIds) !==
        JSON.stringify(
          member?.branchIds?.length
            ? member.branchIds
            : member?.branchId
              ? [member.branchId]
              : [],
        )
      ) {
        changes.branchIds = core.branchIds;
      }
      if (core.roleId !== member?.role.id) changes.roleId = core.roleId;

      if (Object.keys(changes).length) {
        await updateAgent(id, changes);
      }

      await saveUserPersonalDetails(id, details);

      setSuccess(t("Team member changes saved successfully."));
      setTimeout(() => {
        router.push(`/dashboard/team/${id}`);
      }, 700);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to save team member details",
      );
    } finally {
      setSaving(false);
    }
  }

  const fullName = member
    ? `${member.firstName} ${member.lastName}`
    : "Team member";

  return (
    <RecordPage
      title={`Edit ${fullName}`}
      description="Update account credentials, branch & role assignments, work details, and personal emergency info."
      eyebrow="Team Management"
      backHref={`/dashboard/team/${id}`}
      backLabel="Back to profile"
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
      ) : !canWrite ? (
        <p>{t("You do not have permission to edit this team member.")}</p>
      ) : (
        <ValidatedForm className="record-form" onSubmit={handleSave}>
          <RecordSection
            title="Account & Status"
            description="Manage identity, authentication email, and active status."
          >
            <div className="record-form-grid">
              <label>
                <span className="field-caption">
                  {t("First name")}
                  <RequiredMark required />
                </span>
                <input
                  required
                  value={core.firstName}
                  onChange={(e) =>
                    setCore((v) => ({ ...v, firstName: e.target.value }))
                  }
                />
              </label>
              <label>
                <span className="field-caption">
                  {t("Last name")}
                  <RequiredMark required />
                </span>
                <input
                  required
                  value={core.lastName}
                  onChange={(e) =>
                    setCore((v) => ({ ...v, lastName: e.target.value }))
                  }
                />
              </label>
              <label>
                <span className="field-caption">
                  {t("Sign-in email")}
                  <RequiredMark required />
                </span>
                <input
                  type="email"
                  required
                  value={core.email}
                  onChange={(e) =>
                    setCore((v) => ({ ...v, email: e.target.value }))
                  }
                />
              </label>
              <label>
                {t("Phone number")}
                <input
                  type="tel"
                  value={core.phone}
                  onChange={(e) =>
                    setCore((v) => ({ ...v, phone: e.target.value }))
                  }
                />
              </label>
              <label>
                {t("Account status")}
                <select
                  value={core.status}
                  onChange={(e) =>
                    setCore((v) => ({ ...v, status: e.target.value }))
                  }
                >
                  <option value="ACTIVE">{t("Active")}</option>
                  <option value="INACTIVE">{t("Inactive")}</option>
                </select>
              </label>
            </div>
          </RecordSection>

          <RecordSection
            title="Role & Branch Assignment"
            description="Assign access permissions and operational branches."
          >
            <div className="record-form-grid">
              <label>
                <span className="field-caption">
                  {t("Role")}
                  <RequiredMark required />
                </span>
                <select
                  value={core.roleId}
                  onChange={(e) =>
                    setCore((v) => ({ ...v, roleId: e.target.value }))
                  }
                >
                  {roles.length ? (
                    roles.map((role) => (
                      <option value={role.id} key={role.id}>
                        {role.name} ({role.scope === "BRANCH" ? t("Branch scoped") : t("Agency wide")})
                      </option>
                    ))
                  ) : (
                    <option value={core.roleId}>{member.role.name}</option>
                  )}
                </select>
              </label>
              <BranchMultiSelect
                branches={branches}
                selectedIds={core.branchIds}
                onChange={(ids) =>
                  setCore((value) => ({
                    ...value,
                    branchIds: ids,
                    branchId: ids.includes(value.branchId)
                      ? value.branchId
                      : ids[0] ?? "",
                  }))
                }
                currentBranchId={user?.branchId ?? undefined}
                label={t("Assigned Branches")}
                required={member.role.scope === "BRANCH"}
                disabled={
                  user?.role === "BRANCH_ADMIN" &&
                  core.branchIds.some(
                    (branchId) =>
                      !(user.branchIds?.length
                        ? user.branchIds
                        : user.branchId
                          ? [user.branchId]
                          : []
                      ).includes(branchId),
                  )
                }
              />
            </div>
          </RecordSection>

          <RecordSection
            title="Work & Personal Details"
            description="Job title, gender, and date of birth information."
          >
            <div className="record-form-grid">
              <label>
                {t("Job title")}
                <input
                  type="text"
                  placeholder="e.g. Senior Booking Agent"
                  value={details.jobTitle ?? ""}
                  onChange={(e) =>
                    setDetails((v) => ({ ...v, jobTitle: e.target.value || null }))
                  }
                />
              </label>
              <label>
                {t("Gender")}
                <select
                  value={details.gender ?? ""}
                  onChange={(e) =>
                    setDetails((v) => ({ ...v, gender: e.target.value || null }))
                  }
                >
                  <option value="">{t("Select gender")}</option>
                  {["Female", "Male", "Other", "Prefer not to say"].map(
                    (val) => (
                      <option key={val} value={val}>
                        {t(val)}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label>
                {t("Date of birth")}
                <input
                  type="date"
                  max={new Date().toISOString().slice(0, 10)}
                  value={details.dateOfBirth ?? ""}
                  onChange={(e) =>
                    setDetails((v) => ({
                      ...v,
                      dateOfBirth: e.target.value || null,
                    }))
                  }
                />
              </label>
            </div>
          </RecordSection>

          <RecordSection
            title="Address Information"
            description="Residential or mailing location of the team member."
          >
            <div className="record-form-grid">
              <label style={{ gridColumn: "1 / -1" }}>
                {t("Street address")}
                <textarea
                  maxLength={500}
                  rows={2}
                  value={details.address ?? ""}
                  onChange={(e) =>
                    setDetails((v) => ({ ...v, address: e.target.value || null }))
                  }
                />
              </label>
              <label>
                {t("City")}
                <LocationInput
                  value={details.city ?? ""}
                  kind="city"
                  onValueChange={(val) =>
                    setDetails((v) => ({ ...v, city: val || null }))
                  }
                />
              </label>
              <label>
                {t("State")}
                <LocationInput
                  value={details.state ?? ""}
                  kind="state"
                  onValueChange={(val) =>
                    setDetails((v) => ({ ...v, state: val || null }))
                  }
                />
              </label>
              <label>
                {t("Country")}
                <input
                  type="text"
                  value={details.country ?? ""}
                  onChange={(e) =>
                    setDetails((v) => ({ ...v, country: e.target.value || null }))
                  }
                />
              </label>
            </div>
          </RecordSection>

          <RecordSection
            title="Emergency Contact"
            description="Person to reach in case of an emergency."
          >
            <div className="record-form-grid">
              <label>
                {t("Emergency contact name")}
                <input
                  type="text"
                  value={details.emergencyContactName ?? ""}
                  onChange={(e) =>
                    setDetails((v) => ({
                      ...v,
                      emergencyContactName: e.target.value || null,
                    }))
                  }
                />
              </label>
              <label>
                {t("Emergency contact phone")}
                <input
                  type="tel"
                  maxLength={16}
                  pattern="\\+?[0-9]{7,15}"
                  value={details.emergencyContactPhone ?? ""}
                  onChange={(e) =>
                    setDetails((v) => ({
                      ...v,
                      emergencyContactPhone: e.target.value || null,
                    }))
                  }
                />
              </label>
            </div>
          </RecordSection>

          <div className="record-form-footer">
            <Link
              className="button button-secondary"
              href={`/dashboard/team/${id}`}
            >
              <ArrowLeft size={15} />
              {t("Cancel")}
            </Link>
            <Button type="submit" loading={saving}>
              <Save size={15} />
              {t("Save changes")}
            </Button>
          </div>
        </ValidatedForm>
      )}
    </RecordPage>
  );
}
