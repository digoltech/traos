import type { AuthUser } from "../types";
import { localizeApiError } from "../../../i18n/errors";
import type {
  FinanceMethod,
  FinanceReportFilters,
  FinanceReportResponse,
  FinanceSettingsContract,
  SettlementParty,
} from "@traos/shared";
import type {
  AgencyBranding,
  NotificationPreferences,
  SubscriptionContract,
} from "@traos/shared";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "";
function browserAuthHeaders(): Record<string, string> {
  return typeof window !== "undefined" &&
    window.location.pathname.startsWith("/super-admin/")
    ? { "X-Auth-Realm": "ADMIN" }
    : {};
}

export type PlatformReportSection =
  | "bookings"
  | "revenue"
  | "buses"
  | "routes"
  | "branches"
  | "agents"
  | "occupancy";
export type PlatformReportFilters = {
  section: PlatformReportSection;
  from: string;
  to: string;
  timezone: string;
  agencyId?: string;
  branchId?: string;
  tripType?: "TRANSPORT" | "TOUR";
  page?: number;
  limit?: number;
};
export type PlatformReportMoney = {
  currency: string;
  grossBooked: number;
  payments: number;
  refunds: number;
  netCollections: number;
};
export type PlatformReport = {
  section: PlatformReportSection;
  summary: {
    bookings: number;
    confirmed: number;
    cancellations: number;
    trips: number;
    sold: number;
    capacity: number;
    occupancyPercent: number | null;
    active: number;
    inactive: number;
    currencies: PlatformReportMoney[];
  };
  rows: {
    id: string;
    name: string;
    agencyName: string | null;
    branchName: string | null;
    status: string;
    bookings: number;
    confirmed: number;
    cancellations: number;
    trips: number;
    sold: number;
    capacity: number;
    occupancyPercent: number | null;
    currencies: PlatformReportMoney[];
  }[];
  trend: {
    day: string;
    currency: string;
    bookings: number;
    payments: number;
    refunds: number;
    netCollections: number;
    sold: number;
    capacity: number;
    occupancyPercent: number | null;
  }[];
  meta: { page: number; limit: number; total: number };
};
function platformReportQuery(filters: PlatformReportFilters) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters))
    if (value !== undefined && value !== "") query.set(key, String(value));
  return query.toString();
}
export function getPlatformReport(
  filters: PlatformReportFilters,
  signal?: AbortSignal,
) {
  return request<PlatformReport>(
    `/api/admin/reports?${platformReportQuery(filters)}`,
    { signal },
  );
}
export function getPlatformReportOptions(agencyId?: string) {
  return request<{
    agencies: { id: string; name: string }[];
    branches: { id: string; name: string }[];
  }>(
    `/api/admin/reports/options${agencyId ? `?agencyId=${encodeURIComponent(agencyId)}` : ""}`,
  );
}
export async function downloadPlatformReport(filters: PlatformReportFilters) {
  const response = await fetch(
    `${apiUrl}/api/admin/reports/export.csv?${platformReportQuery(filters)}`,
    { credentials: "include", headers: browserAuthHeaders() },
  );
  if (!response.ok) throw new Error("Unable to export report");
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `platform-${filters.section}-${filters.from}-${filters.to}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type PrivacyRequestRecord = {
  id: string;
  type: "ACCESS" | "ERASURE";
  status: "PENDING" | "VERIFIED" | "COMPLETED" | "RETAINED" | "REJECTED";
  subjectName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  bookingPnr: string | null;
  reason: string | null;
  reviewNote: string | null;
  agencyId: string | null;
  userId: string | null;
  createdAt: string;
  verifiedAt: string | null;
  completedAt: string | null;
};

type ApiResponse<T> =
  | { success: true; data: T }
  | { success: false; error: { code: string; message: string } };

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${apiUrl}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(options?.body ? { "Content-Type": "application/json" } : {}),
      ...browserAuthHeaders(),
      ...options?.headers,
    },
  });
  const payload = (await response.json()) as ApiResponse<T>;
  if (!response.ok || !payload.success)
    throw new Error(
      payload.success
        ? localizeApiError("UNKNOWN", "Request failed")
        : localizeApiError(payload.error.code, payload.error.message),
    );
  return payload.data;
}

async function requestListPage<T>(path: string): Promise<PageResult<T>> {
  const response = await fetch(`${apiUrl}${path}`, {
    credentials: "include",
    headers: browserAuthHeaders(),
  });
  const payload = (await response.json()) as
    | { success: true; data: T[]; meta: PageResult<T>["meta"] }
    | { success: false; error: { code: string; message: string } };
  if (!response.ok || !payload.success)
    throw new Error(
      payload.success
        ? "Request failed"
        : localizeApiError(payload.error.code, payload.error.message),
    );
  return { data: payload.data, meta: payload.meta };
}

export function login(email: string, password: string) {
  return request<
    | { user: AuthUser; mfa?: never }
    | {
        mfa: { token: string; method: "EMAIL" | "AUTHENTICATOR" };
        user?: never;
      }
  >("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}
export function completeMfaLogin(token: string, code: string) {
  return request<{ user: AuthUser }>("/api/auth/login/mfa", {
    method: "POST",
    body: JSON.stringify({ token, code }),
  });
}
export function saveWalkthroughOutcome(outcome: "COMPLETED" | "SKIPPED") {
  return request<{
    walkthroughVersion: number;
    walkthroughOutcome: "COMPLETED" | "SKIPPED";
  }>("/api/auth/walkthrough", {
    method: "PUT",
    body: JSON.stringify({ outcome }),
  });
}
export type AccountMfaMethod = "EMAIL" | "AUTHENTICATOR";
export function getAccountSecurity() {
  return request<{ method: AccountMfaMethod | null }>("/api/auth/security");
}
export function accountSecurityAction<T = Record<string, never>>(
  action: string,
  input: object,
) {
  return request<T>(`/api/auth/security/${action}`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}
export function register(data: {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
  planSlug?: string;
  interval?: "monthly" | "yearly";
}) {
  return request<{ user: AuthUser }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export function requestPasswordReset(email: string) {
  return request<{ message: string }>("/api/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}
export function verifyPasswordResetOtp(email: string, otp: string) {
  return request<{ verified: boolean }>("/api/auth/forgot-password/verify", {
    method: "POST",
    body: JSON.stringify({ email, otp }),
  });
}
export function resetPassword(email: string, otp: string, password: string) {
  return request<{ reset: boolean }>("/api/auth/forgot-password/reset", {
    method: "POST",
    body: JSON.stringify({ email, otp, password }),
  });
}
export function verifyEmail(token: string) {
  return request<{ verified: boolean; emailChanged: boolean }>(
    "/api/auth/verify-email",
    { method: "POST", body: JSON.stringify({ token }) },
  );
}

export function resendEmailVerification() {
  return request<{ sent: boolean; alreadyVerified: boolean }>(
    "/api/auth/verify-email/resend",
    {
      method: "POST",
    },
  );
}
export function subscribeNewsletter(email: string) {
  return request<{ subscribed: boolean }>("/api/newsletter/subscribe", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}
export function confirmNewsletter(token: string) {
  return request<{ confirmed: boolean }>("/api/newsletter/confirm", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}
export function unsubscribeNewsletter(token: string) {
  return request<{ unsubscribed: boolean }>("/api/newsletter/unsubscribe", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}
export function sendContactInquiry(input: {
  name: string;
  email: string;
  phoneNumber: string;
  subject: string;
  message: string;
}) {
  return request<{ received: boolean }>("/api/contact", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function submitPublicPrivacyRequest(input: {
  type: "ACCESS" | "ERASURE";
  subjectName: string;
  contactEmail?: string;
  contactPhone?: string;
  bookingPnr: string;
  reason?: string;
}) {
  return request<{ id: string }>("/api/privacy/public-requests", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
export function submitStaffPrivacyRequest(input: {
  type: "ACCESS" | "ERASURE";
  reason?: string;
}) {
  return request<{ id: string; status: string }>("/api/privacy/requests", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
export function getPrivacyRequests() {
  return request<PrivacyRequestRecord[]>("/api/privacy/requests");
}
export function reviewPrivacyRequest(
  id: string,
  action: "VERIFY" | "REJECT" | "RETAIN" | "COMPLETE",
  note: string,
) {
  return request<PrivacyRequestRecord>(
    `/api/privacy/requests/${encodeURIComponent(id)}/review`,
    { method: "POST", body: JSON.stringify({ action, note }) },
  );
}
export async function downloadPrivacyExport(id: string) {
  const response = await fetch(
    `${apiUrl}/api/privacy/requests/${encodeURIComponent(id)}/export`,
    { credentials: "include", headers: browserAuthHeaders() },
  );
  if (!response.ok) throw new Error("Unable to export this request");
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `privacy-${id}.json`;
  link.click();
  URL.revokeObjectURL(url);
}
export function getInvitation(token: string) {
  return request<{
    email: string;
    firstName: string;
    lastName: string;
    agencyName: string;
    branchName: string | null;
    roleName: string;
    roleDescription: string;
  }>(`/api/auth/invitations/${encodeURIComponent(token)}`);
}
export function acceptInvitation(token: string, password: string) {
  return request<{ user: AuthUser }>("/api/auth/invitations/accept", {
    method: "POST",
    body: JSON.stringify({ token, password }),
  });
}
export function completeOnboarding(data: {
  agencyName: string;
  branchName: string;
  phone?: string;
}) {
  return request<{ user: AuthUser }>("/api/auth/onboarding", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export function getCurrentUser() {
  return request<AuthUser>("/api/auth/me");
}
export type ProfileDetails = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  emailVerifiedAt: string | null;
  createdAt: string;
  pendingEmail: string | null;
  role: { name: string };
  branch: { name: string } | null;
  agency: {
    name: string;
    email: string | null;
    phone: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
  } | null;
};
export function getProfile() {
  return request<ProfileDetails>("/api/auth/profile");
}
export function saveProfile(input: {
  firstName?: string;
  lastName?: string;
  phone?: string | null;
  agency?: ProfileDetails["agency"];
}) {
  return request<ProfileDetails>("/api/auth/profile", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}
export function requestEmailChange(email: string, password: string) {
  return request<{ pendingEmail: string }>("/api/auth/profile/email-change", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}
export function getNotifications(
  query: {
    cursor?: string;
    search?: string;
    read?: "all" | "read" | "unread";
    category?: string;
    visibility?: "active" | "deleted" | "all";
  } = {},
) {
  const params = new URLSearchParams();
  if (query.cursor) params.set("cursor", query.cursor);
  if (query.search) params.set("search", query.search);
  if (query.read && query.read !== "all") params.set("read", query.read);
  if (query.category) params.set("category", query.category);
  if (query.visibility) params.set("visibility", query.visibility);
  const suffix = params.size ? `?${params.toString()}` : "";
  return request<{
    items: {
      id: string;
      userId: string | null;
      targetPath?: string | null;
      subject: string;
      message: string;
      status: string;
      category: string | null;
      channel: "IN_APP" | "EMAIL" | "SMS" | "WHATSAPP";
      createdAt: string;
      readAt: string | null;
      deletedAt?: string | null;
      purgeAt?: string | null;
      bookingId: string | null;
      booking?: { pnr: string } | null;
    }[];
    nextCursor: string | null;
    unreadCount: number;
    totalCount: number;
  }>(`/api/notifications${suffix}`);
}
export function getNotificationPreferences() {
  return request<NotificationPreferences>("/api/notifications/preferences");
}
export function saveNotificationPreferences(input: NotificationPreferences) {
  return request<NotificationPreferences>("/api/notifications/preferences", {
    method: "PUT",
    body: JSON.stringify(input),
  });
}
export function markAllNotificationsRead() {
  return request<{ count: number }>("/api/notifications/read-all", {
    method: "POST",
  });
}
export function markNotificationRead(id: string) {
  return request<unknown>(`/api/notifications/${encodeURIComponent(id)}/read`, {
    method: "POST",
  });
}
export function markNotificationUnread(id: string) {
  return request<unknown>(
    `/api/notifications/${encodeURIComponent(id)}/unread`,
    { method: "POST" },
  );
}
export function deleteNotification(id: string) {
  return request<unknown>(`/api/notifications/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
export function restoreNotification(id: string) {
  return request<unknown>(`/api/notifications/${encodeURIComponent(id)}/restore`, { method: "POST" });
}
export function getAgencySettings() {
  return request<AgencyBranding>("/api/agency/settings");
}
export function saveAgencySettings(
  input: Pick<
    AgencyBranding,
    | "name"
    | "email"
    | "phone"
    | "address"
    | "city"
    | "state"
    | "country"
    | "gstNumber"
    | "websiteUrl"
    | "facebookUrl"
    | "instagramUrl"
    | "xUrl"
    | "linkedinUrl"
    | "logoUrl"
    | "signatureUrl"
  >,
) {
  return request<AgencyBranding>("/api/agency/settings", {
    method: "PUT",
    body: JSON.stringify(input),
  });
}
export function uploadAgencyAsset(input: {
  kind: "logo" | "signature";
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  base64: string;
}) {
  return request<{ url: string }>("/api/agency/settings/assets", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
export function sendTestEmailNotification() {
  return request<{ retryAfterSeconds: number }>(
    "/api/notifications/test-email",
    {
      method: "POST",
    },
  );
}
export function requestBookingCancellation(id: string, reason: string) {
  return request<{ id: string; status: string }>(
    `/api/bookings/${encodeURIComponent(id)}/cancellation-request`,
    { method: "POST", body: JSON.stringify({ reason }) },
  );
}
export type CancellationPassenger = {
  id: string;
  firstName: string;
  lastName: string;
  age: number;
  gender: string;
  phone: string;
  email?: string | null;
  seatName?: string | null;
};
export type CancellationTrip = {
  id: string;
  tripCode: string;
  type: "TRANSPORT" | "TOUR";
  travelDate: string;
  departureTime?: string | null;
  route: { name: string; source: string; destination: string };
};
export type CancellationStop = { name: string; city: string | null } | null;
export type CancellationRequestSummary = {
  reason: string | null;
  status: string;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
};
export function getCancellationRequests() {
  return request<
    {
      id: string;
      reason: string | null;
      createdAt: string;
      status: string;
      branchName: string;
      requestedByName: string | null;
      bookedByName: string | null;
      booking: {
        id: string;
        pnr: string;
        totalAmount: number | string;
        currency: string;
        branchId: string;
        status: string;
        createdAt: string;
        boardingStop: CancellationStop;
        dropOffStop: CancellationStop;
        passengers: CancellationPassenger[];
        trip: CancellationTrip;
      };
    }[]
  >("/api/cancellation-requests");
}
export function reviewCancellationRequest(
  id: string,
  approve: boolean,
  note = "",
  charge: { mode: "NONE" | "FIXED"; amount?: number } = { mode: "NONE" },
) {
  return request<{ status: string }>(
    `/api/cancellation-requests/${encodeURIComponent(id)}/review`,
    {
      method: "POST",
      body: JSON.stringify({
        approve,
        note,
        chargeMode: charge.mode,
        chargeAmount: charge.amount,
      }),
    },
  );
}
export function getSubscription() {
  return request<SubscriptionContract | null>("/api/subscription");
}
export function requestSubscriptionPlan(planName: string, price: number) {
  return request<SubscriptionContract>("/api/subscription", {
    method: "PUT",
    body: JSON.stringify({ planName, price }),
  });
}
export function getAdminSubscription(agencyId: string) {
  return request<SubscriptionContract | null>(
    `/api/admin/agencies/${encodeURIComponent(agencyId)}/subscription`,
  );
}
export function updateAdminSubscription(
  agencyId: string,
  data: {
    planName: string;
    price: number;
    status: SubscriptionContract["status"];
    trialEndsAt?: string | null;
    periodEndsAt?: string | null;
  },
) {
  return request<SubscriptionContract>(
    `/api/admin/agencies/${encodeURIComponent(agencyId)}/subscription`,
    { method: "PUT", body: JSON.stringify(data) },
  );
}
export function getSubscriptionInvoices(agencyId?: string) {
  return request<
    {
      id: string;
      number: string;
      description: string;
      amount: number | string;
      currency: string;
      status: string;
      dueAt: string | null;
      reference: string | null;
    }[]
  >(
    `/api/subscription/invoices${agencyId ? `?agencyId=${encodeURIComponent(agencyId)}` : ""}`,
  );
}
export function createSubscriptionInvoice(data: {
  agencyId: string;
  description: string;
  amount: number;
  dueAt?: string;
}) {
  return request<unknown>("/api/subscription/invoices", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export function markSubscriptionInvoicePaid(
  id: string,
  method: FinanceMethod,
  reference: string,
) {
  return request<unknown>(
    `/api/subscription/invoices/${encodeURIComponent(id)}/paid`,
    { method: "POST", body: JSON.stringify({ method, reference }) },
  );
}
export function getAuditLogs(
  filters: Record<string, string> = {},
  signal?: AbortSignal,
) {
  const query = new URLSearchParams(filters).toString();
  return request<
    {
      id: string;
      action: string;
      entityType: string;
      entityId: string | null;
      branchId: string | null;
      branch: { id: string; name: string } | null;
      agency?: { id: string; name: string } | null;
      createdAt: string;
      actor: { id: string; firstName: string; lastName: string } | null;
    }[]
  >(`/api/audit-logs${query ? `?${query}` : ""}`, { signal });
}
export type WorkspaceRole = {
  id: string;
  code: string;
  name: string;
  scope: "PLATFORM" | "AGENCY" | "BRANCH";
  isSystem: boolean;
  userCount: number;
  permissions: string[];
  deletedAt?: string | null;
  purgeAt?: string | null;
};
export type WorkspaceMember = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  status: "ACTIVE" | "INACTIVE";
  roleId: string;
  branchId: string | null;
  branchName: string | null;
};
export type PermissionOption = {
  id: string;
  code: string;
  description: string;
};
export function getWorkspaceRoles(agencyId?: string, visibility: "active" | "deleted" | "all" = "active") {
  const query = `?visibility=${visibility}${agencyId ? `&agencyId=${encodeURIComponent(agencyId)}` : ""}`;
  return request<{
    roles: WorkspaceRole[];
    permissions: PermissionOption[];
    users: WorkspaceMember[];
  }>(`/api/agency/roles${query}`);
}
export function assignWorkspaceRole(
  userId: string,
  roleId: string,
  agencyId?: string,
) {
  return request<{ id: string; roleId: string }>(
    `/api/agency/roles/users/${encodeURIComponent(userId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ roleId, agencyId }),
    },
  );
}
export function customizeWorkspaceMember(
  userId: string,
  input: {
    agencyId?: string;
    name: string;
    scope: "AGENCY" | "BRANCH";
    permissions: string[];
  },
) {
  return request<{ id: string; roleId: string }>(
    `/api/agency/roles/users/${encodeURIComponent(userId)}/customize`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
}
export function saveWorkspaceRole(input: {
  id?: string;
  agencyId?: string;
  name: string;
  scope: "AGENCY" | "BRANCH";
  permissions: string[];
}) {
  return request<WorkspaceRole>(
    input.id
      ? `/api/agency/roles/${encodeURIComponent(input.id)}`
      : "/api/agency/roles",
    {
      method: input.id ? "PATCH" : "POST",
      body: JSON.stringify(input),
    },
  );
}
export function deleteWorkspaceRole(id: string, agencyId?: string) {
  const query = agencyId ? `?agencyId=${encodeURIComponent(agencyId)}` : "";
  return request<{ deleted: boolean }>(
    `/api/agency/roles/${encodeURIComponent(id)}${query}`,
    { method: "DELETE" },
  );
}
export function restoreWorkspaceRole(id: string, agencyId?: string) {
  const query = agencyId ? `?agencyId=${encodeURIComponent(agencyId)}` : "";
  return request<unknown>(`/api/agency/roles/${encodeURIComponent(id)}/restore${query}`, { method: "POST" });
}
export type BulkEntity = "buses" | "drivers" | "routes" | "stops";
export function previewBulkImport(
  entity: BulkEntity,
  rows: Record<string, string>[],
  agencyId?: string,
) {
  return request<{
    results: { row: number; ok: boolean; message: string }[];
    valid: number;
    invalid: number;
  }>(`/api/bulk/${entity}/import`, {
    method: "POST",
    body: JSON.stringify({ rows, agencyId, commit: false }),
  });
}
export function commitBulkImport(
  entity: BulkEntity,
  rows: Record<string, string>[],
  agencyId?: string,
) {
  return request<{
    results: { row: number; ok: boolean; message: string }[];
    valid: number;
    invalid: number;
  }>(`/api/bulk/${entity}/import`, {
    method: "POST",
    body: JSON.stringify({ rows, agencyId, commit: true }),
  });
}
export async function fetchBulkCsv(
  entity: BulkEntity,
  kind: "template" | "export",
  agencyId?: string,
) {
  const query = agencyId ? `?agencyId=${encodeURIComponent(agencyId)}` : "";
  const response = await fetch(`${apiUrl}/api/bulk/${entity}/${kind}${query}`, {
    headers: browserAuthHeaders(),
    credentials: "include",
  });
  if (!response.ok) throw new Error("Unable to download CSV");
  return response.text();
}
export function logout() {
  return request<{ loggedOut: boolean }>("/api/auth/logout", {
    method: "POST",
  });
}

export function getAgencies(search = "", status = "", visibility = "active") {
  return request<unknown[]>(
    `/api/agencies?limit=100&search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}&visibility=${visibility}`,
  );
}
export function getAgenciesPage(page: number, search = "", status = "", visibility = "active") {
  return requestListPage<ManagementRecord>(
    `/api/agencies?page=${page}&limit=100&search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}&visibility=${visibility}`,
  );
}
export type ManagementRecord = Record<string, unknown> & {
  id: string;
  agencyId?: string;
  status: string;
  deletedAt?: string | null;
  purgeAt?: string | null;
  name?: string;
  firstName?: string;
  lastName?: string;
  branch?: Branch | null;
  role?: WorkspaceRole | null;
};
export function getAgency(id: string) {
  return request<ManagementRecord>(`/api/agencies/${encodeURIComponent(id)}`);
}
export function getAgent(id: string) {
  return request<ManagementRecord>(`/api/agents/${encodeURIComponent(id)}`);
}

export function createAgency(data: {
  name: string;
  slug: string;
  email?: string;
}) {
  return request<unknown>("/api/agencies", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export function updateAgency(id: string, data: Record<string, unknown>) {
  return request<unknown>(`/api/agencies/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function deactivateAgency(id: string) {
  return updateAgency(id, { status: "INACTIVE" });
}
export function restoreManagementRecord(resource: "agencies" | "branches" | "agents", id: string) {
  return request<unknown>(`/api/${resource}/${encodeURIComponent(id)}/restore`, { method: "POST" });
}
export function deleteManagementRecord(resource: "agencies" | "branches" | "agents", id: string) {
  return request<unknown>(`/api/${resource}/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function getBranches(agencyId: string, search = "", status = "", visibility = "active") {
  return request<unknown[]>(
    `/api/agencies/${agencyId}/branches?limit=100&search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}&visibility=${visibility}`,
  );
}
export function getBranchesPage(
  agencyId: string,
  page: number,
  search = "",
  status = "",
  visibility = "active",
) {
  return requestListPage<ManagementRecord>(
    `/api/agencies/${encodeURIComponent(agencyId)}/branches?page=${page}&limit=100&search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}&visibility=${visibility}`,
  );
}
export function getBranch(id: string) {
  return request<
    Branch & {
      email?: string | null;
      phone?: string | null;
      address?: string | null;
      city?: string | null;
      state?: string | null;
      country?: string | null;
      status: string;
      agency: { name: string };
      _count: { users: number };
    }
  >(`/api/branches/${id}`);
}

export function createBranch(
  agencyId: string,
  data: { name: string; code: string; email?: string },
) {
  return request<unknown>(`/api/agencies/${agencyId}/branches`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export function updateBranch(id: string, data: Record<string, unknown>) {
  return request<unknown>(`/api/branches/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function deactivateBranch(id: string) {
  return updateBranch(id, { status: "INACTIVE" });
}

export function getAgents(
  agencyId: string,
  search = "",
  status = "",
  branchId = "",
  visibility = "active",
) {
  return request<unknown[]>(
    `/api/agencies/${agencyId}/agents?limit=100&search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}&branchId=${encodeURIComponent(branchId)}&visibility=${visibility}`,
  );
}
export function getAgentsPage(
  agencyId: string,
  page: number,
  search = "",
  status = "",
  branchId = "",
  visibility = "active",
) {
  return requestListPage<ManagementRecord>(
    `/api/agencies/${encodeURIComponent(agencyId)}/agents?page=${page}&limit=100&search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}&branchId=${encodeURIComponent(branchId)}&visibility=${visibility}`,
  );
}
export function getFinancePeople(agencyId: string) {
  return request<
    {
      id: string;
      firstName: string;
      lastName: string;
      branchId: string | null;
    }[]
  >(`/api/finance/people?agencyId=${encodeURIComponent(agencyId)}`);
}

export function createAgent(
  agencyId: string,
  data: {
    firstName: string;
    lastName: string;
    email: string;
    password?: string;
    phone?: string;
    branchId?: string | null;
    roleId?: string;
    status?: string;
  },
) {
  return request<unknown>(`/api/agencies/${agencyId}/agents`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export function updateAgent(id: string, data: Record<string, unknown>) {
  return request<unknown>(`/api/agents/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function deactivateAgent(id: string) {
  return updateAgent(id, { status: "INACTIVE" });
}

export function activateAgent(id: string) {
  return updateAgent(id, { status: "ACTIVE" });
}

export function deleteAgent(id: string) {
  return request<unknown>(`/api/agents/${id}`, {
    method: "DELETE",
  });
}

export type AgentPerformance = {
  totalBookings: number;
  confirmedBookings: number;
  cancelledBookings: number;
  totalBookingValue: number;
  totalCommission: number;
  cancellationRate: number;
  averageBookingValue: number;
  monthly: { month: string; bookings: number; value: number; commission: number }[];
  tripTypes: {
    transport: number;
    tour: number;
  };
};

export function getAgentPerformance(id: string) {
  return request<AgentPerformance>(`/api/agents/${id}/performance`);
}

export type PageResult<T> = {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
};
export type Branch = {
  id: string;
  name: string;
  code: string;
  agencyId?: string;
  status?: string;
};
export type Bus = {
  addedBy?: string | null;
  branchNames?: string[];
  updatedAt?: string;
  deletedAt?: string | null;
  purgeAt?: string | null;
  id: string;
  branchId?: string;
  branchIds?: string[];
  busNumber: string;
  registrationNumber?: string | null;
  operatorName?: string | null;
  operatorId?: string | null;
  operator?: Operator | null;
  busType: string;
  climate: "AC" | "NON_AC";
  totalSeats: number;
  make?: string | null;
  model?: string | null;
  year?: number | null;
  color?: string | null;
  description?: string | null;
  amenities?: string[];
  photos?: string[];
  status: string;
  branch: Branch;
  seatLayout?: { seatDetails: Record<string, { type?: string; restriction?: string }> } | null;
};
export type Operator = {
  addedBy?: string | null;
  branchNames?: string[];
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
  purgeAt?: string | null;
  id: string;
  agencyId: string;
  name: string;
  contactPhone?: string | null;
  contactPerson?: string | null;
  alternatePhone?: string | null;
  email?: string | null;
  address?: string | null;
  gstin?: string | null;
  pan?: string | null;
  website?: string | null;
  notes?: string | null;
  _count?: { buses: number; drivers: number };
  activeVehicles?: number;
  totalSeats?: number;
};
export type Driver = {
  addedBy?: string | null;
  branchNames?: string[];
  updatedAt?: string;
  deletedAt?: string | null;
  purgeAt?: string | null;
  id: string;
  operatorId?: string | null;
  operator?: Pick<Operator, "id" | "name"> | null;
  branchIds?: string[];
  firstName: string;
  lastName: string;
  phone: string;
  email?: string | null;
  licenseNumber: string;
  licenseExpiryDate?: string | null;
  status: string;
  branch: Branch;
};
export type Route = {
  addedBy?: string | null;
  branchNames?: string[];
  deletedAt?: string | null;
  purgeAt?: string | null;
  id: string;
  type: "TRANSPORT" | "TOUR";
  name: string;
  code: string;
  source: string;
  destination: string;
  description?: string | null;
  distanceKm?: number | null;
  status: string;
  _count?: { stops: number };
};
export type Stop = {
  addedBy?: string | null;
  branchNames?: string[];
  deletedAt?: string | null;
  purgeAt?: string | null;
  id: string;
  name: string;
  category?: "STOP" | "HOTEL" | "REST_STOP";
  city?: string | null;
  address?: string | null;
  sequence: number;
  estimatedMinutesFromOrigin?: number | null;
  estimatedMinutesToDestination?: number | null;
  status: string;
  points: { pointType: string; status: string; timeOffset?: number | null }[];
};
export type Trip = {
  addedBy?: string | null;
  branchNames?: string[];
  seriesId?: string | null;
  deletedAt?: string | null;
  purgeAt?: string | null;
  id: string;
  type: "TRANSPORT" | "TOUR";
  capacity?: number | null;
  returnDate?: string | null;
  durationDays?: number | null;
  prices?: TripPrice[];
  itinerary?: {
    id?: string;
    sequence: number;
    kind?: string;
    city?: string | null;
    place?: string | null;
    title?: string | null;
    dayNumber?: number | null;
    visitDate?: string | null;
    arrivalTime?: string | null;
    departureTime?: string | null;
    overnight?: string | null;
    notes?: string | null;
  }[];
  _count?: { bookings: number };
  tripCode: string;
  branchIds?: string[];
  travelDate: string;
  departureTime: string | null;
  arrivalTime: string | null;
  status: string;
  fare: number | string;
  route: Route;
  bus: Bus | null;
  driver: Driver | null;
  branch: Branch;
  agency?: {
    id?: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
  };
};
export type TripPrice = {
  id?: string;
  sequence?: number;
  kind: "PRICE" | "DISCOUNT";
  label: string;
  amount: number | string;
  amountType: "FIXED" | "PERCENTAGE";
  basis: string;
  audience?: string | null;
  details?: string | null;
  busType?: "AC" | "NON_AC" | null;
  seatType?: "SLEEPER" | "SEATER" | null;
  berthType?: "UPPER" | "LOWER" | null;
  isDefault?: boolean;
};
export type TripDraft = {
  deletedAt?: string | null;
  purgeAt?: string | null;
  id: string;
  tripCode: string;
  data: Record<string, unknown>;
  updatedAt: string;
};

export type BookingTrip = Trip & { availableSeats: number | null };
export type BusMapData = {
  leftSeats?: number;
  berths?: ("LOWER" | "UPPER")[];
  items?: { id: string; type: string; deck: "LOWER" | "UPPER"; row: number; side: "LEFT" | "AISLE" | "RIGHT" }[];
};
export type SeatMapAvailability = { name: string; type: string; restriction: string; status: string; holdExpiresAt: string | null };
export type SeatAvailability = {
  mapData?: BusMapData;
  trip: Trip & { route: Route & { stops: Stop[] }; bus: Bus };
  rows: number;
  columns: number;
  seats: SeatMapAvailability[];
  mapSeats?: SeatMapAvailability[];
  pricing: { taxRate: number; gstAfterDiscount: boolean };
  discountCap: { type: "FIXED" | "PERCENTAGE"; value: number; enabled: boolean };
};
export type BookingPassengerInput = {
  seatName?: string | null;
  firstName: string;
  lastName: string;
  age: number;
  gender: string;
  phone: string;
  email?: string;
  documentType?: string;
  documentReference?: string;
};
export function searchBookingTrips(params: {
  source?: string;
  destination?: string;
  date?: string;
  type?: "TRANSPORT" | "TOUR";
}) {
  return request<BookingTrip[]>(
    `/api/bookings/search?${transportQuery(params)}`,
  );
}
export function getSeatAvailability(tripId: string) {
  return request<SeatAvailability>(`/api/bookings/trips/${tripId}/seats`);
}
export function getTourAvailability(tripId: string) {
  return request<{
    trip: Trip;
    availablePlaces: number | null;
    pricing: { taxRate: number; gstAfterDiscount: boolean };
    discountCap: { type: "FIXED" | "PERCENTAGE"; value: number; enabled: boolean };
  }>(`/api/bookings/tours/${tripId}/availability`);
}
export function createTourHold(
  tripId: string,
  quantity: number,
  holdToken?: string,
) {
  return request<{ holdToken: string; expiresAt: string }>(
    "/api/bookings/tours/holds",
    { method: "POST", body: JSON.stringify({ tripId, quantity, holdToken }) },
  );
}
export function releaseTourHold(token: string) {
  return request<{ released: boolean }>(`/api/bookings/tours/holds/${token}`, {
    method: "DELETE",
  });
}
export function confirmTourBooking(data: {
  tripId: string;
  holdToken: string;
  idempotencyKey: string;
  applyGst: boolean;
  categoryPriceId?: string;
  passengers: (BookingPassengerInput & { categoryPriceId?: string })[];
  discountType?: "FIXED" | "PERCENTAGE";
  discountValue?: number;
  initialPayment?: {
    mode: "FULL" | "PARTIAL";
    amount?: number;
    method: FinanceMethod;
    reference?: string;
  };
}) {
  return request<BookingRecord>("/api/bookings/tours", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export function createSeatHold(
  tripId: string,
  seats: string[],
  holdToken?: string,
) {
  return request<{ holdToken: string; expiresAt: string }>(
    "/api/bookings/holds",
    { method: "POST", body: JSON.stringify({ tripId, seats, holdToken }) },
  );
}
export function releaseSeatHold(token: string) {
  return request<{ released: boolean }>(`/api/bookings/holds/${token}`, {
    method: "DELETE",
  });
}
export function confirmBooking(data: {
  tripId: string;
  holdToken: string;
  idempotencyKey: string;
  boardingStopId: string;
  dropOffStopId: string;
  discountType?: "FIXED" | "PERCENTAGE";
  discountValue?: number;
  applyGst?: boolean;
  initialPayment?: {
    mode: "FULL" | "PARTIAL";
    amount?: number;
    method: FinanceMethod;
    reference?: string;
  };
  passengers: BookingPassengerInput[];
}) {
  return request<BookingRecord>("/api/bookings", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export function getBookingByPnr(pnr: string) {
  return request<BookingRecord>(`/api/bookings/pnr/${encodeURIComponent(pnr)}`);
}

export function getPublicTicket(pnr: string) {
  return request<BookingRecord>(`/api/public/tickets/${encodeURIComponent(pnr)}`);
}

export function getPublicTrip(tripCode: string) {
  return request<Trip>(`/api/public/trips/${encodeURIComponent(tripCode)}`);
}
export type BookingDiscountCap = { type: "FIXED" | "PERCENTAGE"; value: number; enabled: boolean };
export function getBookingDiscountCap() {
  return request<BookingDiscountCap>("/api/bookings/discount-cap");
}
export function saveBookingDiscountCap(data: BookingDiscountCap) {
  return request<BookingDiscountCap>("/api/bookings/discount-cap", {
    method: "PUT",
    body: JSON.stringify(data),
  });
}
export function getBookings(params: Record<string, string | undefined> = {}) {
  return request<PageResult<BookingRecord>>(
    `/api/bookings?${transportQuery({ limit: "20", ...params })}`,
  );
}
export type FinanceSettingsData = Omit<FinanceSettingsContract, "agencyId">;
export function getFinanceSettings(agencyId?: string) {
  return request<{
    settings: Omit<FinanceSettingsContract, "tiers"> | null;
    tiers: FinanceSettingsContract["tiers"];
  }>(
    `/api/finance/settings${agencyId ? `?agencyId=${encodeURIComponent(agencyId)}` : ""}`,
  );
}
export function saveFinanceSettings(
  data: Omit<
    FinanceSettingsContract,
    "gstRate" | "commissionValue" | "tiers"
  > & {
    gstRate: number;
    commissionValue: number;
    tiers: { hoursBeforeDeparture: number; feePercent: number }[];
  },
) {
  return request<FinanceSettingsData>("/api/finance/settings", {
    method: "PUT",
    body: JSON.stringify(data),
  });
}
export type FinanceFilters = FinanceReportFilters;
function financeQuery(filters: FinanceFilters = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters))
    if (value) query.set(key, value);
  return query;
}
export function getFinanceReports(
  from?: string,
  to?: string,
  scope: Omit<FinanceFilters, "from" | "to"> = {},
  pagination: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    timezone?: string;
  } = {},
  signal?: AbortSignal,
) {
  const query = financeQuery({ ...scope, from, to });
  for (const [key, value] of Object.entries(pagination)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  return request<FinanceReportResponse & { ledger: Record<string, unknown>[] }>(
    `/api/finance/reports?${query}`,
    { signal },
  );
}
export function getFinanceLedger() {
  return request<Record<string, unknown>[]>("/api/finance/ledger");
}
export function getFinanceLedgerRecord(id: string) {
  return request<Record<string, unknown>>(`/api/finance/ledger/${encodeURIComponent(id)}`);
}
export function getCancellationActivity(filters: FinanceFilters = {}) {
  return request<
    {
      id: string;
      type: "CANCELLATION" | "REFUND";
      date: string;
      bookingId: string;
      pnr: string;
      branchId: string;
      branchName: string;
      recordedByName: string | null;
      bookedByName: string | null;
      requestedByName: string | null;
      reviewedByName: string | null;
      bookingStatus: string;
      bookingCreatedAt: string;
      boardingStop: CancellationStop;
      dropOffStop: CancellationStop;
      trip: CancellationTrip;
      passengers: CancellationPassenger[];
      request: CancellationRequestSummary | null;
      cancellation: { reason: string | null; feeAmount: number | string; eligibleRefund: number | string; cancelledAt: string } | null;
      currency: string;
      bookingTotal: number | string;
      feeAmount: number | string | null;
      eligibleRefund: number | string | null;
      reason?: string | null;
      amount: number | string;
      method: string | null;
      reference: string | null;
    }[]
  >(`/api/finance/cancellations?${financeQuery(filters)}`);
}
export function getBookingFinanceByPnr(pnr: string) {
  return request<{
    id: string;
    pnr: string;
    status: string;
    baseFare: number | string;
    discountAmount: number | string;
    totalAmount: number | string;
    taxAmount: number | string;
    commissionAmount: number | string;
    payments: {
      id: string;
      amount: number | string;
      method: string;
      reference: string | null;
      receivedAt: string;
    }[];
    refunds: {
      id: string;
      amount: number | string;
      method: string;
      reference: string | null;
      refundedAt: string;
    }[];
    cancellation: {
      eligibleRefund: number | string;
      feeAmount: number | string;
    } | null;
  }>(`/api/finance/bookings/pnr/${encodeURIComponent(pnr)}`);
}
export function recordBookingPayment(
  id: string,
  data: { amount: number; method: FinanceMethod; reference?: string },
) {
  return request<unknown>(`/api/bookings/${id}/payments`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export function cancelBookingFinance(
  id: string,
  reason?: string,
  charge: { mode: "NONE" | "FIXED"; amount?: number } = { mode: "NONE" },
  refund?: { method: FinanceMethod; reference?: string },
) {
  return request<{
    eligibleRefund: number;
    feeAmount: number;
    feePercent: number;
  }>(`/api/bookings/${id}/cancel`, {
    method: "POST",
    body: JSON.stringify({
      reason,
      chargeMode: charge.mode,
      chargeAmount: charge.amount,
      refundMethod: refund?.method,
      refundReference: refund?.reference,
    }),
  });
}
export type CancellationQuote = {
  bookingId: string;
  totalAmount: number;
  paidAmount: number;
  pendingPayment: number;
  hoursBeforeDeparture: number;
  chargeMode: "NONE" | "FIXED";
  feePercent: number;
  feeAmount: number;
  eligibleRefund: number;
  refundableNow: number;
};
export function getCancellationQuote(
  id: string,
  charge: { mode: "NONE" | "FIXED"; amount?: number } = { mode: "NONE" },
) {
  const query = new URLSearchParams({ chargeMode: charge.mode });
  if (charge.amount !== undefined)
    query.set("chargeAmount", String(charge.amount));
  return request<CancellationQuote>(
    `/api/bookings/${encodeURIComponent(id)}/cancellation-quote?${query}`,
  );
}
export function recordBookingRefund(
  id: string,
  data: { amount: number; method: FinanceMethod; reference?: string },
) {
  return request<unknown>(`/api/bookings/${id}/refunds`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export function postFinanceSettlement(data: {
  party: SettlementParty;
  partyId: string;
  amount: number;
  method: FinanceMethod;
  reference?: string;
}) {
  return request<unknown>("/api/finance/settlements", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export type CommissionFilters = { agencyId?: string; branchId?: string; agentId?: string; from?: string; to?: string; status?: string; search?: string; sort?: string; direction?: "asc" | "desc"; page?: number; limit?: number; timezone?: string };
export type CommissionRow = { id: string; pnr: string; branchId: string; branchName: string; agentId: string; agentName: string; createdAt: string; status: string; total: number; tax: number; refunds: number; collected: number; cancellationFee: number; eligibleBase: number; earned: number; paid: number; remaining: number };
export type CommissionReport = { rows: CommissionRow[]; totals: { bookings: number; cancellations: number; gross: number; tax: number; refunds: number; collected: number; cancellationFees: number; eligibleBase: number; earned: number; paid: number; received: number }; balance: number; overallBalance: number; meta: { page: number; limit: number; total: number; totalPages: number } };
export type CommissionPreview = { bookingIds: string[]; bookingCount: number; eligibleBase: number; current: number; target: number; adjustment: number; alreadyPaid: number; ledgerBalance: number; available: number; debt: number; perBooking: { id: string; pnr: string; target: number; current: number; paid: number }[] };
export type CommissionSettlement = { id: string; agentId: string; agentName: string; recordedBy: string; settledAt: string; amount: number; method: string; reference: string | null; periodFrom: string | null; periodTo: string | null; commissionMode: string | null; commissionValue: number | string | null; eligibleBase: number | string | null; targetCommission: number | string | null; legacy: boolean; mixedBranch: boolean; audit: { id: string; action: string; createdAt: string } | null; bookings: { id: string; pnr: string; branchId: string; before: number; after: number; paid: number }[]; ledgerEntries: { id: string; type: string; amount: number }[] };
export type CommissionSettlementInput = { agencyId?: string; branchId?: string; agentId: string; from: string; to: string; timezone: string; mode: "PERCENTAGE" | "AMOUNT"; value: number; payoutAmount: number; method: FinanceMethod; reference?: string; idempotencyKey: string };
export function getCommissionReport(filters: CommissionFilters) { return request<CommissionReport>(`/api/finance/commissions?${financeQuery(filters)}`); }
export function getCommissionHistory(filters: CommissionFilters) { return request<{ rows: CommissionSettlement[]; meta: CommissionReport["meta"] }>(`/api/finance/commissions/settlements?${financeQuery(filters)}`); }
export function previewCommission(data: Omit<CommissionSettlementInput, "payoutAmount" | "method" | "reference" | "idempotencyKey">) { return request<CommissionPreview>("/api/finance/commissions/preview", { method: "POST", body: JSON.stringify(data) }); }
export function settleCommission(data: CommissionSettlementInput) { return request<CommissionSettlement>("/api/finance/commissions/settlements", { method: "POST", body: JSON.stringify(data) }); }
export function financeExportUrl(
  format: "excel" | "pdf",
  from?: string,
  to?: string,
  scope: Omit<FinanceFilters, "from" | "to"> = {},
  options: {
    search?: string;
    status?: string;
    reportType?: "cancellations";
  } = {},
) {
  const query = financeQuery({ ...scope, from, to, ...options });
  return `${apiUrl}/api/finance/reports/export/${format}?${query}`;
}
export type BookingRecord = {
  addedBy?: string | null;
  branchNames?: string[];
  branchId: string;
  id: string;
  pnr: string;
  status: "CONFIRMED" | "CANCELLED";
  branchName?: string;
  bookedByName?: string | null;
  cancelledByName?: string | null;
  requestedByName?: string | null;
  reviewedByName?: string | null;
  cancellationRequest?: { status: "PENDING" | "APPROVED" | "REJECTED"; reason: string | null; reviewNote: string | null; createdAt: string; reviewedAt: string | null } | null;
  cancellation?: { reason: string | null; feeAmount: number | string; eligibleRefund: number | string; cancelledAt: string } | null;
  currency: string;
  createdAt?: string;
  agency?: {
    name: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    logoUrl?: string | null;
    brandColor?: string | null;
  };
  taxAmount?: number | string;
  taxRate?: number | string;
  discountType?: "FIXED" | "PERCENTAGE" | null;
  discountValue?: number | string;
  cancellationFee?: number | string;
  payments?: { id?: string; amount: number | string; method?: string; reference?: string | null; receivedAt?: string; recordedByName?: string | null }[];
  refunds?: { id?: string; amount: number | string; method?: string; reference?: string | null; refundedAt?: string; recordedByName?: string | null }[];
  baseFare: number | string;
  discountAmount: number | string;
  tourDiscountAmount?: number | string;
  tourCategoryLabel?: string | null;
  tourCategoryFare?: number | string | null;
  totalAmount: number | string;
  passengers: (BookingPassengerInput & {
    id?: string;
    customerId?: string | null;
    tourCategoryLabel?: string | null;
    tourCategoryFare?: number | string | null;
  })[];
  trip: Trip & { route: Route };
  boardingStop: {
    id: string;
    name: string;
    city?: string | null;
    address?: string | null;
    estimatedMinutesFromOrigin?: number | null;
  } | null;
  dropOffStop: {
    id: string;
    name: string;
    city?: string | null;
    address?: string | null;
    estimatedMinutesFromOrigin?: number | null;
  } | null;
};
export type CustomerRecord = {
  profileId?: string | null;
  addedBy?: string | null;
  branchName?: string | null;
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  bookings: number;
  leadSource?: string;
  leadDetails?: string | null;
  address?: string | null;
  notes?: string | null;
  trip?: {
    id: string;
    tripCode: string;
    route: string;
    travelDate: string;
  } | null;
  latestBooking: {
    pnr: string;
    status: string;
    createdAt: string;
    route: string;
  } | null;
};
export type GlobalSearchResult = {
  id: string;
  kind: string;
  title: string;
  detail: string;
  href: string;
};
export function searchWorkspace(query: string, signal?: AbortSignal) {
  return request<GlobalSearchResult[]>(
    `/api/search?q=${encodeURIComponent(query)}`,
    { signal },
  );
}
export function getCustomers(
  params: {
    search?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortDirection?: "asc" | "desc";
    branch?: string;
    employee?: string;
  } = {},
) {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  if (params.sortBy) query.set("sortBy", params.sortBy);
  if (params.sortDirection) query.set("sortDirection", params.sortDirection);
  if (params.branch) query.set("branch", params.branch);
  if (params.employee) query.set("employee", params.employee);
  return request<PageResult<CustomerRecord>>(`/api/customers?${query}`);
}
export function getCustomer(id: string) {
  return request<CustomerRecord>(`/api/customers/${encodeURIComponent(id)}`);
}
export function updateCustomer(id: string, data: Partial<{
  firstName: string; lastName: string; phone: string; email: string; leadSource: string;
  leadDetails: string; address: string; notes: string; tripId: string;
}>) {
  return request<CustomerRecord>(`/api/customers/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(data) });
}
export function deleteCustomer(id: string) {
  return request<{ deleted: boolean }>(`/api/customers/${encodeURIComponent(id)}`, { method: "DELETE" });
}
export type CustomerBooking = {
  id: string; pnr: string; status: "CONFIRMED" | "CANCELLED"; currency: string; totalAmount: number | string;
  createdAt: string; branchId: string; branchName: string; addedBy: string | null;
  passengers: { id: string; firstName: string; lastName: string; phone: string; seatName: string | null }[];
  trip: { id: string; tripCode: string; type: "TRANSPORT" | "TOUR"; travelDate: string; route: { source: string; destination: string } };
};
export function getCustomerBookings(id: string, params: { page?: number; limit?: number; search?: string; status?: string; type?: string; date?: string } = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== "") query.set(key, String(value));
  return request<PageResult<CustomerBooking>>(`/api/customers/${encodeURIComponent(id)}/bookings?${query}`);
}
export type CustomerStats = { totalBookings: number; totalValue: number; averageValue: number;
  status: { confirmed: number; cancelled: number }; type: { transport: number; tour: number };
  monthly: { month: string; bookings: number; value: number }[] };
export function getCustomerStats(id: string) {
  return request<CustomerStats>(`/api/customers/${encodeURIComponent(id)}/stats`);
}
export function addCustomer(data: {
  firstName: string;
  lastName?: string;
  phone: string;
  email?: string;
  leadSource: string;
  leadDetails?: string;
  address?: string;
  notes?: string;
  tripId?: string;
}) {
  return request<{ id: string }>("/api/customers", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export function getSeatLayout(busId: string) {
  return request<{
    rows: number;
    columns: number;
    mapData?: BusMapData;
    disabledSeats: string[];
    seatDetails?: Record<string, { type: string; restriction: string }>;
  }>(`/api/buses/${busId}/seat-layout`);
}
export function saveSeatLayout(
  busId: string,
  data: {
    rows: number;
    columns: number;
    mapData?: BusMapData;
    disabledSeats: string[];
    seatDetails: Record<string, { type: string; restriction: string }>;
  },
) {
  return request<{
    rows: number;
    columns: number;
    mapData?: BusMapData;
    disabledSeats: string[];
    seatDetails?: Record<string, { type: string; restriction: string }>;
  }>(`/api/buses/${busId}/seat-layout`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}
const transportQuery = (params: Record<string, string | undefined>) =>
  Object.entries(params)
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}=${encodeURIComponent(value!)}`)
    .join("&");
export function getBuses(params: Record<string, string | undefined> = {}) {
  return request<PageResult<Bus>>(
    `/api/buses?${transportQuery({ limit: "20", ...params })}`,
  );
}
export function getOperators(params: Record<string, string | undefined> = {}) {
  return request<PageResult<Operator>>(
    `/api/operators?${transportQuery({ limit: "100", ...params })}`,
  );
}
export function getOperator(id: string) {
  return request<Operator>(`/api/operators/${id}`);
}
export function createOperator(data: {
  name: string;
  contactPhone: string;
  agencyId?: string;
  contactPerson?: string;
  alternatePhone?: string;
  email?: string;
  address?: string;
  gstin?: string;
  pan?: string;
  website?: string;
  notes?: string;
}) {
  return request<Operator>("/api/operators", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export function updateOperator(id: string, data: { name?: string; contactPhone?: string; contactPerson?: string; alternatePhone?: string; email?: string; address?: string; gstin?: string; pan?: string; website?: string; notes?: string }) {
  return request<Operator>(`/api/operators/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}
export function getBusById(id: string) {
  return request<Bus>(`/api/buses/${id}`);
}
export function busPhotoUrl(value: string): string {
  if (!value.startsWith("/bus-assets/")) return value;
  const base =
    apiUrl || (typeof window !== "undefined" ? window.location.origin : "");
  return base ? new URL(value, base).href : value;
}
export async function uploadBusPhoto(file: File): Promise<string> {
  const response = await fetch(`${apiUrl}/api/buses/assets`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": file.type,
      ...browserAuthHeaders(),
    },
    body: file,
  });
  const payload = (await response.json()) as ApiResponse<{ url: string }>;
  if (!response.ok || !payload.success)
    throw new Error(
      payload.success
        ? "Image upload failed."
        : localizeApiError(payload.error.code, payload.error.message),
    );
  return busPhotoUrl(payload.data.url);
}
export function createBus(data: Record<string, unknown>) {
  return request<Bus>("/api/buses", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export function updateBus(id: string, data: Record<string, unknown>) {
  return request<Bus>(`/api/buses/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}
export function deactivateBusById(id: string) {
  return updateBus(id, { status: "INACTIVE" });
}
export type DeletionResource =
  "buses" | "drivers" | "routes" | "stops" | "trips" | "operators";
export type DeletionPreview = {
  resource: DeletionResource;
  id: string;
  name: string;
  kind: string;
  mode: "delete" | "archive" | "blocked";
  message: string;
  associations: { label: string; count: number; effect: string }[];
  warnings: string[];
  version: string;
};
export function getDeletionPreview(resource: DeletionResource, id: string) {
  return request<DeletionPreview>(
    `/api/transport/${resource}/${encodeURIComponent(id)}/deletion-preview`,
    { cache: "no-store" },
  );
}
export function deleteTransportRecord(
  resource: DeletionResource,
  id: string,
  version: string,
) {
  return request<{ deleted: boolean; archived: boolean; name: string }>(
    `/api/transport/${resource}/${encodeURIComponent(id)}/delete`,
    { method: "POST", body: JSON.stringify({ version, acknowledged: true }) },
  );
}
export function restoreTransportRecord(resource: DeletionResource, id: string) {
  return request<{ restored: boolean }>(
    `/api/transport/${resource}/${encodeURIComponent(id)}/restore`,
    { method: "POST" },
  );
}
export function getDrivers(params: Record<string, string | undefined> = {}) {
  return request<PageResult<Driver>>(
    `/api/drivers?${transportQuery({ limit: "20", ...params })}`,
  );
}
export function getDriver(id: string) {
  return request<Driver & { agencyId: string }>(
    `/api/drivers/${encodeURIComponent(id)}`,
  );
}
export async function getStop(id: string) {
  const stop = await request<Stop & { routeId: string }>(
    `/api/stops/${encodeURIComponent(id)}`,
  );
  const stops = await request<Stop[]>(
    `/api/routes/${encodeURIComponent(stop.routeId)}/stops`,
  );
  return {
    ...stop,
    points: stops.find((item) => item.id === id)?.points ?? [],
  };
}
export function createDriver(data: Record<string, unknown>) {
  return request<Driver>("/api/drivers", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export function updateDriver(id: string, data: Record<string, unknown>) {
  return request<Driver>(`/api/drivers/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}
export function deactivateDriverById(id: string) {
  return updateDriver(id, { status: "INACTIVE" });
}
export function getRoutes(params: Record<string, string | undefined> = {}) {
  return request<PageResult<Route>>(
    `/api/routes?${transportQuery({ limit: "20", ...params })}`,
  );
}
export function getRoute(id: string) {
  return request<Route & { stops: Stop[] }>(`/api/routes/${id}`);
}
export function ensureRouteEndpointStops(id: string) {
  return request<Route & { stops: Stop[] }>(`/api/routes/${encodeURIComponent(id)}/ensure-endpoints`, { method: "POST" });
}
export function getRouteStops(routeId: string, visibility = "active") {
  return request<Stop[]>(`/api/routes/${encodeURIComponent(routeId)}/stops?visibility=${visibility}`);
}
export function createRoute(data: Record<string, unknown>) {
  return request<Route>("/api/routes", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export function updateRoute(id: string, data: Record<string, unknown>) {
  return request<Route>(`/api/routes/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}
export function deactivateRouteById(id: string) {
  return updateRoute(id, { status: "INACTIVE" });
}
export function createStop(routeId: string, data: Record<string, unknown>) {
  return request<Stop>(`/api/routes/${routeId}/stops`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export function reorderRouteStops(routeId: string, stopIds: string[]) {
  return request<Stop[]>(`/api/routes/${routeId}/stops/order`, {
    method: "PUT",
    body: JSON.stringify({ stopIds }),
  });
}
export function updateStop(id: string, data: Record<string, unknown>) {
  return request<Stop>(`/api/stops/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}
export function deactivateStop(id: string) {
  return updateStop(id, { status: "INACTIVE" });
}
export function configurePoint(stopId: string, data: Record<string, unknown>) {
  return request<unknown>(`/api/stops/${stopId}/point`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}
export function getTrips(params: Record<string, string | undefined> = {}) {
  return request<PageResult<Trip>>(
    `/api/trips?${transportQuery({ limit: "20", ...params })}`,
  );
}
export function getTrip(id: string) {
  return request<Trip & { route: Route & { stops: Stop[] } }>(
    `/api/trips/${id}`,
  );
}
export function getTripDrafts(visibility = "active") {
  return request<TripDraft[]>(`/api/trips/drafts?visibility=${visibility}`);
}
export function getTripDraft(id: string) {
  return request<TripDraft>(`/api/trips/drafts/${id}`);
}
export function saveTripDraft(data: {
  id?: string;
  agencyId?: string;
  tripCode: string;
  data: Record<string, unknown>;
}) {
  return request<TripDraft>(
    data.id ? `/api/trips/drafts/${data.id}` : "/api/trips/drafts",
    { method: data.id ? "PUT" : "POST", body: JSON.stringify(data) },
  );
}
export function deleteTripDraft(id: string) {
  return request<{ deleted: boolean }>(`/api/trips/drafts/${id}`, {
    method: "DELETE",
  });
}
export function completeTripDraft(id: string, tripId: string) {
  return request<{ completed: boolean }>(`/api/trips/drafts/${encodeURIComponent(id)}/complete`,
    { method: "POST", body: JSON.stringify({ tripId }) });
}
export function restoreTripDraft(id: string) {
  return request<TripDraft>(`/api/trips/drafts/${encodeURIComponent(id)}/restore`, { method: "POST" });
}
export function createTrip(data: Record<string, unknown>) {
  return request<Trip>("/api/trips", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export type RecurringTripInput = {
  agencyId?: string;
  branchId: string;
  branchIds?: string[];
  routeId: string;
  busId?: string | null;
  driverId?: string | null;
  tripCode: string;
  startDate: string;
  endDate?: string;
  weekdays: number[];
  dates?: string[];
  departureTime: string;
  arrivalTime?: string | null;
  dayTimings?: {
    weekday: number;
    departureTime?: string;
    arrivalTime?: string;
  }[];
  dateTimings?: {
    date: string;
    departureTime?: string;
    arrivalTime?: string;
  }[];
  fare?: number;
  prices?: Omit<TripPrice, "id" | "sequence">[];
};
export function previewRecurringTrips(data: RecurringTripInput) {
  return request<
    {
      date: string;
      tripCode: string;
      departureTime: string;
      arrivalTime: string | null;
      create: boolean;
      reason?: string;
    }[]
  >("/api/trips/recurring/preview", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export function createRecurringTrips(data: RecurringTripInput) {
  return request<{
    created: Trip[];
    skipped: { date: string; tripCode: string; reason: string }[];
  }>("/api/trips/recurring", { method: "POST", body: JSON.stringify(data) });
}
export function updateTrip(id: string, data: Record<string, unknown>) {
  return request<Trip>(`/api/trips/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}
export function cancelTrip(id: string) {
  return request<Trip>(`/api/trips/${id}`, { method: "DELETE" });
}
export type TripOccurrence = { id: string; tripCode: string; travelDate: string; status: string };
export function getTripSeries(id: string) {
  return request<TripOccurrence[]>(`/api/trips/${id}/series`);
}
export function cancelTripSeries(id: string, fromDate: string) {
  return request<{ cancelled: number }>(`/api/trips/${id}/series/cancel`, { method: "POST", body: JSON.stringify({ fromDate }) });
}
export function deleteTrip(id: string) {
  return request<{ deleted: boolean }>(`/api/trips/${encodeURIComponent(id)}`, { method: "DELETE" });
}
export function deleteTripSeries(id: string, fromDate: string) {
  return request<{ deleted: number }>(`/api/trips/${encodeURIComponent(id)}/series/delete`, { method: "POST", body: JSON.stringify({ fromDate }) });
}

export type UserPersonalDetails = {
  dateOfBirth: string | null;
  gender: string | null;
  jobTitle: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
};
export type TeamMemberProfile = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  status: string;
  agencyId: string;
  branchId: string | null;
  branchIds: string[];
  createdAt: string;
  updatedAt: string;
  emailVerifiedAt: string | null;
  onboardingCompleted: boolean;
  personalDetails: UserPersonalDetails | null;
  agency: {
    id: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    country?: string | null;
  };
  branch: {
    id: string;
    name: string;
    code: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    country?: string | null;
  } | null;
  role: {
    id: string;
    code: string;
    name: string;
    scope: string;
    isSystem: boolean;
    permissions: { permission: { code: string; description: string } }[];
  };
};
export type UserDocument = {
  id: string;
  userId: string;
  label: string;
  documentType: string;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: string;
  deletedAt?: string | null;
  purgeAt?: string | null;
};
export function getTeamMemberProfile(id: string) {
  return request<TeamMemberProfile>(`/api/agents/${encodeURIComponent(id)}`);
}
export function getUserDocuments(id: string, visibility = "active") {
  return request<UserDocument[]>(
    `/api/agents/${encodeURIComponent(id)}/documents?visibility=${visibility}`,
  );
}
export function readUserDocument(id: string, documentId: string) {
  return request<UserDocument & { dataUrl: string }>(
    `/api/agents/${encodeURIComponent(id)}/documents/${encodeURIComponent(documentId)}`,
  );
}
export function uploadUserDocument(
  id: string,
  data: {
    label: string;
    documentType: string;
    fileName: string;
    mimeType: string;
    base64: string;
  },
) {
  return request<UserDocument>(
    `/api/agents/${encodeURIComponent(id)}/documents`,
    { method: "POST", body: JSON.stringify(data) },
  );
}
export function deleteUserDocument(id: string, documentId: string) {
  return request<{ deleted: boolean }>(
    `/api/agents/${encodeURIComponent(id)}/documents/${encodeURIComponent(documentId)}`,
    { method: "DELETE" },
  );
}
export function restoreUserDocument(id: string, documentId: string) {
  return request<{ restored: boolean }>(
    `/api/agents/${encodeURIComponent(id)}/documents/${encodeURIComponent(documentId)}/restore`,
    { method: "POST" },
  );
}
export function saveUserPersonalDetails(id: string, data: UserPersonalDetails) {
  return request<UserPersonalDetails>(
    `/api/agents/${encodeURIComponent(id)}/personal-details`,
    { method: "PATCH", body: JSON.stringify(data) },
  );
}
