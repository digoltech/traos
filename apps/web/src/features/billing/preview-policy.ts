export const PREVIEW_DAY_MS = 86_400_000;
export const BILLING_LOGIN_KEY = "traos:billing-login";
export const REMINDER_DURATION_MS = 60_000;

type LoginReminder = {
  userId: string;
  pending: boolean;
  reminderUntil: number;
};

export function markBillingLogin(userId: string) {
  try {
    sessionStorage.setItem(
      BILLING_LOGIN_KEY,
      JSON.stringify({ userId, pending: true, reminderUntil: 0 }),
    );
  } catch {
    /* Optional welcome UI must never interrupt login. */
  }
}

export function readBillingLogin(userId: string): LoginReminder | null {
  try {
    const value = JSON.parse(
      sessionStorage.getItem(BILLING_LOGIN_KEY) ?? "null",
    );
    return value?.userId === userId &&
      typeof value.pending === "boolean" &&
      Number.isFinite(value.reminderUntil)
      ? value
      : null;
  } catch {
    return null;
  }
}

export function consumeBillingLogin(userId: string) {
  const value = readBillingLogin(userId);
  if (!value?.pending) return false;
  try {
    sessionStorage.setItem(
      BILLING_LOGIN_KEY,
      JSON.stringify({ ...value, pending: false }),
    );
  } catch {
    return false;
  }
  return true;
}

export function startBillingReminder(userId: string, now = Date.now()) {
  const previous = readBillingLogin(userId);
  const reminderUntil = previous?.reminderUntil || now + REMINDER_DURATION_MS;
  try {
    sessionStorage.setItem(
      BILLING_LOGIN_KEY,
      JSON.stringify({ userId, pending: false, reminderUntil }),
    );
  } catch {
    /* Fall back to the in-memory timer. */
  }
  return reminderUntil;
}

export function previewDaysLeft(
  endsAt: string | null | undefined,
  now: number,
) {
  const deadline = endsAt ? Date.parse(endsAt) : NaN;
  return Number.isFinite(deadline)
    ? Math.max(0, Math.ceil((deadline - now) / PREVIEW_DAY_MS))
    : 0;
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
