import webpush from "web-push";
import { environment } from "../config/env.js";

export function pushConfigured() {
  return Boolean(
    environment.WEB_PUSH_PUBLIC_KEY &&
    environment.WEB_PUSH_PRIVATE_KEY &&
    environment.WEB_PUSH_CONTACT,
  );
}
export async function sendBrowserPush(
  subscription: { endpoint: string; p256dh: string; auth: string },
  payload: { title: string; body: string; path: string; tag: string },
) {
  if (!pushConfigured()) throw new Error("Browser push is not configured");
  return webpush.sendNotification(
    {
      endpoint: subscription.endpoint,
      keys: { p256dh: subscription.p256dh, auth: subscription.auth },
    },
    JSON.stringify(payload),
    {
      vapidDetails: {
        subject: environment.WEB_PUSH_CONTACT!,
        publicKey: environment.WEB_PUSH_PUBLIC_KEY!,
        privateKey: environment.WEB_PUSH_PRIVATE_KEY!,
      },
      TTL: 3600,
      urgency: "normal",
      timeout: 10000,
    },
  );
}
