export type PushConfig = {
  configured: boolean;
  publicKey: string | null;
  categories: import("@traos/shared").NotificationCategory[];
  subscriptions: { endpoint: string }[];
};
export const browserPushLoginMarker = "traos-browser-push-after-login";
const browserPushEnabledKey = (userId: string) => `traos-browser-push-enabled:${userId}`;
const browserPushDismissedKey = (userId: string) => `traos-browser-push-dismissed:${userId}`;
export function browserPushWasEnabled(userId: string) {
  try { return localStorage.getItem(browserPushEnabledKey(userId)) === "true"; }
  catch { return false; }
}
export function browserPushWasDismissed(userId: string) {
  try { return localStorage.getItem(browserPushDismissedKey(userId)) === "true"; }
  catch { return false; }
}
export function rememberBrowserPushEnabled(userId: string) {
  try {
    localStorage.setItem(browserPushEnabledKey(userId), "true");
    localStorage.removeItem(browserPushDismissedKey(userId));
  } catch { /* Browser storage can be unavailable. */ }
}
export function forgetBrowserPushEnabled(userId: string) {
  try { localStorage.removeItem(browserPushEnabledKey(userId)); }
  catch { /* Browser storage can be unavailable. */ }
}
export function dismissBrowserPushPrompt(userId: string) {
  try { localStorage.setItem(browserPushDismissedKey(userId), "true"); }
  catch { /* Browser storage can be unavailable. */ }
}
export type BrowserPushState = "unavailable" | "unsupported" | "blocked" | "enabled" | "disabled";
export async function pushRequest<T>(
  path: string,
  body?: unknown,
  method = "POST",
): Promise<T> {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL ?? ""}/api/notifications/push${path}`,
    {
      credentials: "include",
      cache: "no-store",
      method: body === undefined ? "GET" : method,
      ...(body === undefined
        ? {}
        : {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
    },
  );
  const result = await response.json();
  if (!response.ok || !result.success)
    throw new Error(
      result.error?.message ?? "Unable to update browser notifications",
    );
  return result.data;
}
export function pushSupported() {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}
export async function inspectBrowserPush(): Promise<{ state: BrowserPushState; config: PushConfig }> {
  const config = await pushRequest<PushConfig>("/config");
  if (!config.configured || !config.publicKey) return { state: "unavailable", config };
  if (!pushSupported()) return { state: "unsupported", config };
  if (Notification.permission === "denied") return { state: "blocked", config };
  const registration = await navigator.serviceWorker.getRegistration("/notifications-sw.js");
  const subscription = await registration?.pushManager.getSubscription();
  return {
    state: Notification.permission === "granted" && subscription &&
      config.subscriptions.some((entry) => entry.endpoint === subscription.endpoint)
      ? "enabled" : "disabled",
    config,
  };
}
export async function getPushRegistration() {
  return navigator.serviceWorker.register("/notifications-sw.js", {
    scope: "/",
    updateViaCache: "none",
  });
}
export async function enableBrowserPush(config: PushConfig, requestPermission = true) {
  if (!pushSupported() || !config.configured || !config.publicKey)
    throw new Error("Browser notifications are not available on this device yet.");
  // Keep the permission request within the click handler's user gesture.
  const permission = requestPermission
    ? await Notification.requestPermission()
    : Notification.permission;
  if (permission !== "granted")
    throw new Error("Allow notifications for this site in your browser settings, then try again.");
  const registration = await getPushRegistration();
  await navigator.serviceWorker.ready;
  const publicKey = applicationServerKey(config.publicKey);
  let subscription = await registration.pushManager.getSubscription();
  const currentKey = subscription?.options.applicationServerKey;
  const registeredKey = currentKey ? new Uint8Array(currentKey) : null;
  if (subscription && registeredKey &&
      (registeredKey.length !== publicKey.length ||
        !registeredKey.every((byte, index) => byte === publicKey[index]))) {
    await subscription.unsubscribe();
    subscription = null;
  }
  if (!subscription) {
    try {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: publicKey,
      });
    } catch (cause) {
      if (cause instanceof Error && /push service error/i.test(cause.message))
        throw new Error("Push registration failed. In Brave, enable 'Use Google services for push messaging' under brave://settings/privacy, relaunch Brave, and try again.", { cause });
      throw cause;
    }
  }
  await pushRequest("/subscriptions", subscription.toJSON());
  return subscription;
}
export function applicationServerKey(value: string) {
  return Uint8Array.from(
    atob(value.replaceAll("-", "+").replaceAll("_", "/")),
    (char) => char.charCodeAt(0),
  );
}
export function announceNotificationsChanged() {
  window.dispatchEvent(new Event("notifications-changed"));
  try {
    const channel = new BroadcastChannel("Traos-notifications");
    channel.postMessage("changed");
    channel.close();
  } catch {
    /* This tab still refreshes when BroadcastChannel is unavailable. */
  }
}
