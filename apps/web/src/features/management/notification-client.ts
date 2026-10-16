export type PushConfig = {
  configured: boolean;
  publicKey: string | null;
  categories: import("@a-one-tours/shared").NotificationCategory[];
  subscriptions: { endpoint: string }[];
};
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
export async function getPushRegistration() {
  return navigator.serviceWorker.register("/notifications-sw.js", {
    scope: "/",
    updateViaCache: "none",
  });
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
    const channel = new BroadcastChannel("travelos-notifications");
    channel.postMessage("changed");
    channel.close();
  } catch {
    /* This tab still refreshes when BroadcastChannel is unavailable. */
  }
}
