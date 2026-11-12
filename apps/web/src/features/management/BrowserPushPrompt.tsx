"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, X } from "lucide-react";
import { useAuth } from "../auth/components/AuthProvider";
import {
  browserPushLoginMarker,
  browserPushWasDismissed,
  browserPushWasEnabled,
  dismissBrowserPushPrompt,
  enableBrowserPush,
  inspectBrowserPush,
  rememberBrowserPushEnabled,
  type BrowserPushState,
  type PushConfig,
} from "./notification-client";
import "../../styles/browser-push-prompt.css";

export function BrowserPushLoginPrompt() {
  const { user } = useAuth();
  const [prompt, setPrompt] = useState<{ state: BrowserPushState; config: PushConfig } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user?.agencyId) return;
    try {
      if (sessionStorage.getItem(browserPushLoginMarker) !== user.id) return;
    } catch {
      return;
    }
    let active = true;
    void inspectBrowserPush().then(async (result) => {
      if (!active) return;
      sessionStorage.removeItem(browserPushLoginMarker);
      if (result.state === "enabled") {
        rememberBrowserPushEnabled(user.id);
        return;
      }
      // Logout revokes the server registration, while the browser keeps its push
      // subscription. Restore it for the same user after the next login.
      if (result.state === "disabled" && browserPushWasEnabled(user.id) &&
          Notification.permission === "granted") {
        try {
          await enableBrowserPush(result.config, false);
          return;
        } catch {
          // Settings shows the disabled state and offers a manual retry.
          return;
        }
      }
      if ((result.state === "disabled" || result.state === "blocked") &&
          !browserPushWasDismissed(user.id)) setPrompt(result);
    }).catch(() => {
      // A temporary status failure should not interrupt sign-in.
    });
    return () => { active = false; };
  }, [user?.agencyId, user?.id]);

  async function enable() {
    if (!prompt) return;
    setBusy(true);
    setError("");
    try {
      await enableBrowserPush(prompt.config);
      const result = await inspectBrowserPush();
      if (result.state !== "enabled")
        throw new Error("This device could not be confirmed. Try again from Notification settings.");
      if (user) rememberBrowserPushEnabled(user.id);
      setPrompt(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to enable notifications on this device.");
      if (Notification.permission === "denied")
        setPrompt((current) => current ? { ...current, state: "blocked" } : current);
    } finally {
      setBusy(false);
    }
  }

  function dismiss() {
    if (user) dismissBrowserPushPrompt(user.id);
    setPrompt(null);
  }

  if (!prompt) return null;
  return <div className="browser-push-backdrop" onMouseDown={(event) => {
    if (event.target === event.currentTarget && !busy) dismiss();
  }}>
    <section className="browser-push-dialog" role="dialog" aria-modal="true" aria-labelledby="browser-push-title" aria-describedby="browser-push-description" onKeyDown={(event) => {
      if (event.key === "Escape" && !busy) dismiss();
    }}>
      <button type="button" className="browser-push-close" aria-label="Close notification prompt" disabled={busy} onClick={dismiss}><X size={18} /></button>
      <div className="browser-push-icon">{prompt.state === "blocked" ? <BellOff size={23} /> : <Bell size={23} />}</div>
      <h2 id="browser-push-title">Stay up to date</h2>
      <p id="browser-push-description">{prompt.state === "blocked"
        ? "Notifications are blocked for this site. Allow them in your browser’s site settings to receive booking and workspace alerts."
        : "Get booking and workspace alerts on this device, even when the Traos tab is closed. You can change this any time in Notification settings."}</p>
      {error && <p className="browser-push-error" role="alert">{error}</p>}
      <div className="browser-push-actions">
        <button type="button" onClick={dismiss} disabled={busy}>Not now</button>
        {prompt.state !== "blocked" && <button type="button" className="browser-push-enable" onClick={() => void enable()} disabled={busy} autoFocus>{busy ? "Enabling…" : "Enable notifications"}</button>}
      </div>
    </section>
  </div>;
}

export function BrowserPushSettingsNotice({ onOpen }: { onOpen: () => void }) {
  const { user } = useAuth();
  const [state, setState] = useState<BrowserPushState | "checking">("checking");

  useEffect(() => {
    if (!user?.agencyId) return;
    let active = true;
    const refresh = () => {
      void inspectBrowserPush().then((result) => {
        if (active) setState(result.state);
      }).catch(() => { if (active) setState("unavailable"); });
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [user?.agencyId]);

  if (state !== "disabled" && state !== "blocked") return null;
  return <div className="browser-push-settings-notice" role="status">
    <Bell size={18} aria-hidden="true" />
    <div><strong>{state === "blocked" ? "Browser notifications are blocked" : "Browser notifications are off on this device"}</strong>
      <p>{state === "blocked" ? "Allow notifications for this site in your browser, then enable this device." : "Enable this device to receive booking and workspace alerts."}</p>
    </div>
    <button type="button" onClick={onOpen}>Notification settings</button>
  </div>;
}
