export const BILLING_ACTIVITY_EVENT = "traos:billing-activity";
export const PREVIEW_DAY_MS = 86_400_000;

export function previewDaysLeft(
  endsAt: string | null | undefined,
  now: number,
) {
  const deadline = endsAt ? Date.parse(endsAt) : NaN;
  return Number.isFinite(deadline)
    ? Math.min(7, Math.max(0, Math.ceil((deadline - now) / PREVIEW_DAY_MS)))
    : 0;
}

export function isImportantWorkspaceAction(path: string, method = "GET") {
  return (
    ["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase()) &&
    /^\/api\/(bookings|trips|buses|drivers|routes|stops|customers|agents|branches|finance)(\/|\?|$)/.test(
      path,
    )
  );
}

export function isBillingRecoveryPage(pathname: string) {
  return (
    pathname === "/billing" ||
    pathname.startsWith("/billing/") ||
    pathname === "/dashboard/billing" ||
    pathname.startsWith("/dashboard/billing/") ||
    pathname.replace(/\/$/, "") === "/onboaridng"
  );
}
