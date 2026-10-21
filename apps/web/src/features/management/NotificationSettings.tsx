"use client";
import { useCallback, useEffect, useState } from "react";
import { Bell, Mail, Monitor, ShieldCheck, Save } from "lucide-react";
import {
  notificationCategories,
  notificationCategoryLabels,
  type NotificationCategory,
  type NotificationPreferences,
} from "@a-one-tours/shared";
import { useAuth } from "../auth/components/AuthProvider";
import {
  getNotificationPreferences,
  saveNotificationPreferences,
  sendTestEmailNotification,
} from "../auth/services/api-client";
import {
  applicationServerKey,
  getPushRegistration,
  pushRequest,
  pushSupported,
  type PushConfig,
} from "./notification-client";
import { Card } from "../../ui/Card";
import { RecordSkeleton } from "../../ui/Skeleton";
import { SettingsHero } from "../../ui/SettingsHero";
import "../../styles/notification-settings.css";

function normalize(value: NotificationPreferences) {
  return {
    ...value,
    browser: value.browser ?? false,
    categories: Object.fromEntries(
      notificationCategories.map((key) => [
        key,
        { email: true, browser: true, ...value.categories?.[key] },
      ]),
    ) as Record<NotificationCategory, { email: boolean; browser: boolean }>,
  };
}
export function NotificationSettings() {
  const { user } = useAuth();
  const [preferences, setPreferences] = useState<ReturnType<
    typeof normalize
  > | null>(null);
  const [preferencesFailed, setPreferencesFailed] = useState(false);
  const [config, setConfig] = useState<PushConfig | null>(null);
  const [device, setDevice] = useState<
    "loading" | "unsupported" | "blocked" | "enabled" | "disabled"
  >("loading");
  const [busy, setBusy] = useState("");
  const [emailWait, setEmailWait] = useState(0);
  const [emailUntil, setEmailUntil] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [dirty, setDirty] = useState(false);
  const refreshDevice = useCallback(async () => {
    const state = await pushRequest<PushConfig>("/config");
    setConfig(state);
    if (!pushSupported()) {
      setDevice("unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setDevice("blocked");
      return;
    }
    const registration = await navigator.serviceWorker.getRegistration(
      "/notifications-sw.js",
    );
    const subscription = await registration?.pushManager.getSubscription();
    setDevice(
      Notification.permission === "granted" &&
        subscription &&
        state.subscriptions.some(
          (entry) => entry.endpoint === subscription.endpoint,
        )
        ? "enabled"
        : "disabled",
    );
  }, []);
  useEffect(() => {
    const update = () => {
      try {
        const until = Number(
          localStorage.getItem(`digol-test-email-until-${user?.id}`) ?? 0,
        );
        setEmailWait(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
      } catch {
        setEmailWait(Math.max(0, Math.ceil((emailUntil - Date.now()) / 1000)));
      }
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [user?.id, emailUntil]);
  useEffect(() => {
    let active = true;
    getNotificationPreferences()
      .then((value) => {
        if (active) setPreferences(normalize(value));
      })
      .catch((cause) => {
        if (active) {
          setError(cause.message);
          setPreferencesFailed(true);
        }
      });
    const refresh = () => {
      void refreshDevice().catch((cause) => {
        if (active) setError(cause.message);
      });
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [refreshDevice]);
  async function action(name: string, work: () => Promise<void>) {
    setBusy(name);
    setError("");
    setMessage("");
    try {
      await work();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to save preferences. Your selections are retained.",
      );
    } finally {
      setBusy("");
    }
  }
  const relevant =
    config?.categories ??
    notificationCategories.filter(
      (key) =>
        key === "bookings" ||
        key === "cancellationResults" ||
        (key === "cancellationRequests"
          ? user?.permissions.includes("finance:cancel")
          : user?.role === "AGENCY_ADMIN"),
    );
  const master = (key: "email" | "browser" | "inApp", value: boolean) => {
    setPreferences((current) =>
      current ? { ...current, [key]: value } : current,
    );
    setDirty(true);
    setMessage("");
  };
  const category = (
    key: NotificationCategory,
    channel: "email" | "browser",
    value: boolean,
  ) => {
    setPreferences((current) =>
      current
        ? {
            ...current,
            categories: {
              ...current.categories,
              [key]: { ...current.categories[key], [channel]: value },
            },
          }
        : current,
    );
    setDirty(true);
    setMessage("");
  };
  const save = () =>
    action("save", async () => {
      if (!preferences) return;
      const categories = Object.fromEntries(
        relevant.map((key) => [key, preferences.categories[key]]),
      );
      setPreferences(
        normalize(
          await saveNotificationPreferences({ ...preferences, categories }),
        ),
      );
      setDirty(false);
      setMessage("Notification preferences saved.");
    });
  const enable = () =>
    action("device", async () => {
      if (!pushSupported() || !config?.configured || !config.publicKey)
        throw new Error(
          "Browser notifications are not available on this device yet.",
        );
      // Permission is requested synchronously within the explicit click action.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setDevice(permission === "denied" ? "blocked" : "disabled");
        throw new Error(
          "Permission was not granted. You can enable notifications in your browser’s site settings.",
        );
      }
      const registration = await getPushRegistration();
      await navigator.serviceWorker.ready;
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey(config.publicKey),
        }));
      await pushRequest("/subscriptions", subscription.toJSON());
      setPreferences((current) =>
        current ? { ...current, browser: true } : current,
      );
      await refreshDevice();
      setMessage(
        "This device is enabled. Save any other preference changes below.",
      );
    });
  const disable = () =>
    action("device", async () => {
      const registration = await navigator.serviceWorker.getRegistration(
        "/notifications-sw.js",
      );
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await pushRequest(
          "/subscriptions",
          { endpoint: subscription.endpoint },
          "DELETE",
        );
        await subscription.unsubscribe();
      }
      await refreshDevice();
      setMessage(
        "Notifications are disabled on this device. Your other devices and preferences are unchanged.",
      );
    });
  const test = () =>
    action("test", async () => {
      const registration = await navigator.serviceWorker.getRegistration(
        "/notifications-sw.js",
      );
      const subscription = await registration?.pushManager.getSubscription();
      if (!subscription) throw new Error("Enable this device first.");
      await pushRequest("/test", { endpoint: subscription.endpoint });
      setMessage(
        "Test notification queued. Browser and system settings may affect its arrival.",
      );
    });
  const testEmail = () =>
    action("test-email", async () => {
      const result = await sendTestEmailNotification();
      const until = Date.now() + result.retryAfterSeconds * 1000;
      setEmailWait(result.retryAfterSeconds);
      setEmailUntil(until);
      try {
        localStorage.setItem(
          `digol-test-email-until-${user?.id}`,
          String(until),
        );
      } catch {
        /* The server still enforces the cooldown. */
      }
      setMessage("Test email sent. Check your inbox.");
    });
  return (
    <section className="notice-settings" aria-label="Notification preferences">
      <SettingsHero
        icon={Bell}
        eyebrow="NOTIFICATIONS"
        title="Notifications"
        description="Choose what reaches you and where. Your account preferences follow you; browser permission belongs to this device."
        action={
          <div className="notice-test-actions">
            <button
              type="button"
              className="button button-secondary"
              disabled={!!busy || emailWait > 0}
              onClick={() => void testEmail()}
            >
              {emailWait > 0 ? `Email test in ${emailWait}s` : "Test email"}
            </button>
            <button
              type="button"
              className="button button-secondary"
              disabled={
                !!busy || device !== "enabled" || !preferences?.browser || dirty
              }
              onClick={() => void test()}
            >
              Test browser
            </button>
          </div>
        }
      />
      {error && (
        <p className="notice-settings-error" role="alert">
          {error}
        </p>
      )}
      {!preferences && !preferencesFailed ? (
        <RecordSkeleton />
      ) : !preferences ? null : (
        <>
          <Card className="notice-settings-card">
            <label className="notice-master">
              <span>
                <Bell size={22} />
                <span>
                  <strong>In-app notifications</strong>
                  <small>
                    Updates in your notification inbox and bell menu.
                  </small>
                </span>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={preferences.inApp}
                disabled={!!busy}
                onChange={(event) => master("inApp", event.target.checked)}
              />
            </label>
          </Card>
          {(["email", "browser"] as const).map((channel) => (
            <Card className="notice-settings-card" key={channel}>
              <label className="notice-master">
                <span>
                  {channel === "email" ? (
                    <Mail size={22} />
                  ) : (
                    <Monitor size={22} />
                  )}
                  <span>
                    <strong>
                      {channel === "email"
                        ? "Email notifications"
                        : "Browser notifications"}
                    </strong>
                    <small>
                      {channel === "email"
                        ? "Optional activity messages sent to your inbox."
                        : "Desktop alerts, including when this website tab is closed."}
                    </small>
                  </span>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={preferences[channel]}
                  disabled={!!busy}
                  onChange={(event) => master(channel, event.target.checked)}
                />
              </label>
              <fieldset
                className="notice-category-list"
                disabled={!!busy || !preferences[channel]}
              >
                <legend className="sr-only">
                  {channel === "email"
                    ? "Email notification types"
                    : "Browser notification types"}
                </legend>
                {relevant
                  .filter((key) => channel !== "email" || key !== "payments")
                  .map((key) => (
                    <label key={key}>
                      <span>{notificationCategoryLabels[key]}</span>
                      <input
                        type="checkbox"
                        checked={preferences.categories[key][channel]}
                        onChange={(event) =>
                          category(key, channel, event.target.checked)
                        }
                      />
                    </label>
                  ))}
              </fieldset>
              {channel === "browser" && (
                <div className="notice-device">
                  <strong>This device</strong>
                  <p>
                    {!config?.configured && config
                      ? "Browser push is not configured yet. Email and your in-app inbox still work."
                      : device === "unsupported"
                        ? "This browser does not support push notifications, or the connection is not secure."
                        : device === "blocked"
                          ? "Permission is blocked. Open your browser’s site settings, allow Notifications, then return here."
                          : device === "enabled"
                            ? "Enabled for this signed-in session. Signing out disables delivery to this session."
                            : device === "loading"
                              ? "Checking browser permission…"
                              : "Not enabled. You choose when to grant browser permission."}
                  </p>
                  <div className="notice-device-actions">
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={
                        !!busy ||
                        !config?.configured ||
                        device === "unsupported" ||
                        device === "blocked" ||
                        device === "loading"
                      }
                      onClick={() =>
                        void (device === "enabled" ? disable() : enable())
                      }
                    >
                      {device === "enabled"
                        ? "Disable on this device"
                        : "Enable this device"}
                    </button>
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={
                        !!busy ||
                        device !== "enabled" ||
                        !preferences.browser ||
                        dirty
                      }
                      onClick={() => void test()}
                    >
                      Send test notification
                    </button>
                  </div>
                  <small>
                    Save preference changes before sending a test. Delivery also
                    depends on your browser and operating system.
                  </small>
                </div>
              )}
            </Card>
          ))}
          <Card className="notice-essential">
            <ShieldCheck size={22} />
            <div>
              <h3>
                Essential service emails <span>Always sent</span>
              </h3>
              <p>
                Account verification, password recovery, invitations, payment
                receipts, failed payments, and subscription cancellation
                confirmations remain enabled. Passenger booking and cancellation
                emails are independent of your staff preferences.
              </p>
            </div>
          </Card>
          <div className="notice-save">
            <button
              type="button"
              className="button button-primary"
              disabled={!!busy || !dirty}
              onClick={() => void save()}
            >
              <Save size={16} />
              {busy === "save" ? "Saving…" : "Save preferences"}
            </button>
            <span>
              {dirty
                ? "You have unsaved changes."
                : "Preferences are saved to your account."}
            </span>
          </div>
          {message && (
            <p role="status" className="notice-settings-success">
              {message}
            </p>
          )}
        </>
      )}
    </section>
  );
}
