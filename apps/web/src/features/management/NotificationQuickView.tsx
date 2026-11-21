"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Check, CheckCheck, MailOpen, Trash2, X } from "lucide-react";
import {
  deleteNotification,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationUnread,
} from "../auth/services/api-client";
import "../../styles/notifications.css";
import { announceNotificationsChanged } from "./notification-client";
import { useConfirmation } from "../../ui/ConfirmationModal";

type Notice = Awaited<ReturnType<typeof getNotifications>>["items"][number];

function formatNoticeSubject(subject: string) {
  return subject
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function NotificationQuickView() {
  const confirm = useConfirmation();
  const [items, setItems] = useState<Notice[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [busyAll, setBusyAll] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [panelPosition, setPanelPosition] = useState<CSSProperties>();
  const positionMobilePanel = useCallback(() => {
    if (!window.matchMedia("(max-width: 900px)").matches || !trigger.current) {
      setPanelPosition(undefined);
      return;
    }
    const bounds = trigger.current.getBoundingClientRect();
    const width = Math.min(480, window.innerWidth - 24);
    setPanelPosition({
      position: "fixed",
      top: Math.max(8, bounds.bottom + 8),
      left: Math.max(12, Math.min(bounds.right - width, window.innerWidth - width - 12)),
      width,
    });
  }, []);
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
    positionMobilePanel();
    window.addEventListener("resize", positionMobilePanel);
    const close = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => {
      window.removeEventListener("resize", positionMobilePanel);
      document.removeEventListener("mousedown", close);
    };
  }, [open, positionMobilePanel]);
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
  async function markAllAsRead() {
    if (busyAll || unreadCount === 0) return;
    setBusyAll(true);
    setError("");
    try {
      try {
        await markAllNotificationsRead();
      } catch {
        const unreadItems = items.filter((item) => !item.readAt && item.userId);
        await Promise.all(unreadItems.map((item) => markNotificationRead(item.id)));
      }
      setUnreadCount(0);
      setItems((current) =>
        current.map((entry) => ({
          ...entry,
          readAt: entry.readAt ?? new Date().toISOString(),
        })),
      );
      announceNotificationsChanged();
    } catch {
      setError("Unable to mark all notifications as read.");
    } finally {
      setBusyAll(false);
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
        ref={trigger}
        className={`icon-button notification-button ${unread ? "notification-has-new" : ""}`}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-expanded={open}
        onClick={() => {
          if (open) setOpen(false);
          else {
            positionMobilePanel();
            setOpen(true);
          }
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
          style={panelPosition}
        >
          <div className="notification-quick-heading">
            <div className="notification-quick-title-group">
              <strong>Notifications</strong>
              <span
                className={`notification-quick-capsule ${unread === 0 ? "is-zero" : ""}`}
              >
                {unread === 1 ? "1 unread" : `${unread} unread`}
              </span>
            </div>
            <div className="notification-quick-header-actions">
              <button
                type="button"
                className="notification-quick-mark-all"
                aria-label="Mark all as read"
                title="Mark all as read"
                disabled={unread === 0 || busyAll}
                onClick={() => void markAllAsRead()}
              >
                <CheckCheck size={14} />
                <span>Mark all as read</span>
              </button>
              <button
                type="button"
                className="notification-quick-close"
                aria-label="Close notifications"
                onClick={() => setOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
          </div>
          {error && (
            <p className="state-message state-error" role="alert">
              {error}
            </p>
          )}
          {items.length ? (
            items.slice(0, 7).map((item) => (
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
                  <small>{new Date(item.createdAt).toLocaleString()}</small>
                  <strong>{formatNoticeSubject(item.subject)}</strong>
                  <span>{item.message}</span>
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
            <span>View all notifications</span>
            <ArrowRight size={13} className="notification-quick-all-icon" />
          </Link>
        </section>
      )}
    </div>
  );
}
