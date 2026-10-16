import {
  notificationCategories,
  type NotificationCategory,
  type NotificationPreferences,
} from "@a-one-tours/shared";
import type { AuthContext } from "../types/auth.js";

export type Category = NotificationCategory | "payments";
export function normalizePreferences(
  value?: Partial<NotificationPreferences> | null,
) {
  const categories = Object.fromEntries(
    notificationCategories.map((key) => [
      key,
      { email: true, browser: true, ...(value?.categories?.[key] ?? {}) },
    ]),
  ) as Record<Category, { email: boolean; browser: boolean }>;
  return {
    inApp: value?.inApp ?? true,
    email: value?.email ?? true,
    browser: value?.browser ?? false,
    sms: value?.sms ?? false,
    whatsapp: value?.whatsapp ?? false,
    categories,
  };
}
export function allowedCategories(
  context: Pick<AuthContext, "role" | "permissions">,
): Category[] {
  return [
    "bookings",
    "cancellationResults",
    ...(context.role !== "AGENT" &&
    context.permissions.includes("finance:cancel")
      ? ["cancellationRequests" as const]
      : []),
    ...(context.role === "AGENCY_ADMIN"
      ? ["trial" as const, "subscriptionChanges" as const, "payments" as const]
      : []),
  ];
}
export function channelEnabled(
  preferences: ReturnType<typeof normalizePreferences>,
  category: Category,
  channel: "EMAIL" | "PUSH",
  essential = false,
) {
  if (channel === "EMAIL" && essential) return true;
  const key = channel === "EMAIL" ? "email" : "browser";
  return preferences[key] && preferences.categories[category][key];
}
export function safeNotificationPath(value?: string | null) {
  return value &&
    /^\/(?:dashboard(?:\/[^?#\\]*)?|billing|settings(?:\?tab=notifications)?)$/.test(
      value,
    )
    ? value
    : "/dashboard/notifications";
}
export function validPushEndpoint(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.hash &&
      [
        "fcm.googleapis.com",
        "web.push.apple.com",
        "updates.push.services.mozilla.com",
        "push.services.mozilla.com",
        "wns.windows.com",
      ].some(
        (host) =>
          url.hostname === host ||
          (host !== "fcm.googleapis.com" && url.hostname.endsWith(`.${host}`)),
      )
    );
  } catch {
    return false;
  }
}
