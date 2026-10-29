"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Check, MailOpen, Trash2, X } from "lucide-react";
import {
  deleteNotification,
  getNotifications,
  markNotificationRead,
  markNotificationUnread,
} from "../auth/services/api-client";
import "../../styles/notifications.css";
import { announceNotificationsChanged } from "./notification-client";
import { useConfirmation } from "../../ui/ConfirmationModal";

type Notice = Awaited<ReturnType<typeof getNotifications>>["items"][number];

export function NotificationQuickView() {
  const confirm = useConfirmation();
  const [items, setItems] = useState<Notice[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const load = useCallback(() => {
    void getNotifications()
      .then((page) => {
        setItems(page.items);
        setUnreadCount(page.unreadCount);
        setError("");
      })
      .catch(() => setError("Unable to load notifications."));
  }, []);
  useEffect(() => {
    load();
    const loadWhenVisible = () => {
      if (!document.hidden) load();
    };
    const timer = window.setInterval(loadWhenVisible, 30000);
    window.addEventListener("notifications-changed", load);
    document.addEventListener("visibilitychange", loadWhenVisible);
    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("Traos-notifications")
        : null;
    if (channel) channel.onmessage = load;
    const worker = (event: MessageEvent) => {
      if (event.data?.type === "notifications-changed") load();
    };
    navigator.serviceWorker?.addEventListener("message", worker);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("notifications-changed", load);
      document.removeEventListener("visibilitychange", loadWhenVisible);
      channel?.close();
      navigator.serviceWorker?.removeEventListener("message", worker);
    };
  }, [load]);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const unread = unreadCount;
  async function update(item: Notice, action: "read" | "unread" | "delete") {
    setBusyId(item.id);
    setError("");
    try {
      if (action === "read") await markNotificationRead(item.id);
      else if (action === "unread") await markNotificationUnread(item.id);
      else await deleteNotification(item.id);
      announceNotificationsChanged();
      if (item.channel === "IN_APP" && item.userId)
        setUnreadCount((count) =>
          Math.max(
            0,
            count +
              (action === "delete"
                ? item.readAt
                  ? 0
                  : -1
                : action === "read"
                  ? item.readAt
                    ? 0
                    : -1
                  : item.readAt
                    ? 1
                    : 0),
          ),
        );
      setItems((current) =>
        action === "delete"
          ? current.filter((entry) => entry.id !== item.id)
          : current.map((entry) =>
              entry.id === item.id
                ? {
                    ...entry,
                    readAt: action === "read" ? new Date().toISOString() : null,
                  }
                : entry,
            ),
      );
    } catch {
      setError("Unable to update notification.");
    } finally {
      setBusyId("");
    }
  }
  return (
    <div
      className="notification-quick-root"
      ref={root}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      <button
        type="button"
        className={`icon-button notification-button ${unread ? "notification-has-new" : ""}`}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
          load();
        }}
      >
        <Bell size={19} />
        {unread > 0 && (
          <span className="notification-badge">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <section
          className="notification-quick-panel"
          role="dialog"
          aria-label="Latest notifications"
        >
          <div className="notification-quick-heading">
            <div>
              <strong>Notifications</strong>
              <small>{unread} unread</small>
            </div>
            <button
              type="button"
              aria-label="Close notifications"
              onClick={() => setOpen(false)}
            >
              <X size={18} />
            </button>
          </div>
          {error && (
            <p className="state-message state-error" role="alert">
              {error}
            </p>
          )}
          {items.length ? (
            items.slice(0, 5).map((item) => (
              <article
                className={`notification-quick-item ${!item.readAt ? "is-unread" : ""}`}
                key={item.id}
              >
                <Link
                  href={
                    item.targetPath ??
                    (item.booking?.pnr
                      ? `/dashboard/bookings/${encodeURIComponent(item.booking.pnr)}`
                      : item.subject.includes("CANCELLATION")
                        ? "/dashboard/cancellations"
                        : "/dashboard/notifications")
                  }
                  onClick={() => {
                    setOpen(false);
                    if (!item.readAt && item.userId) void update(item, "read");
                  }}
                >
                  <strong>{item.subject.replaceAll("_", " ")}</strong>
                  <span>{item.message}</span>
                  <small>{new Date(item.createdAt).toLocaleString()}</small>
                </Link>
                {item.channel === "IN_APP" && item.userId && (
                  <div className="notification-quick-actions" aria-label="Notification actions">
                    <button
                      type="button"
                      aria-label={item.readAt ? "Mark unread" : "Mark read"}
                      title={item.readAt ? "Mark unread" : "Mark read"}
                      disabled={busyId === item.id}
                      onClick={() =>
                        void update(item, item.readAt ? "unread" : "read")
                      }
                    >
                      {item.readAt ? (
                        <MailOpen size={14} />
                      ) : (
                        <Check size={14} />
                      )}
                    </button>
                    <button
                      type="button"
                      className="notification-quick-delete"
                      aria-label="Delete notification"
                      title="Delete notification"
                      disabled={busyId === item.id}
                      onClick={async () => {
                        if (
                          !(await confirm({
                            title: "Delete notification?",
                            description: `Delete notification "${item.subject}"?`,
                            confirmLabel: "Delete notification",
                            destructive: true,
                          }))
                        )
                          return;
                        void update(item, "delete");
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </article>
            ))
          ) : (
            <p className="notification-quick-empty">No notifications yet.</p>
          )}
          <Link
            className="notification-quick-all"
            href="/dashboard/notifications"
            onClick={() => setOpen(false)}
          >
            View all notifications
          </Link>
        </section>
      )}
    </div>
  );
}
