"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Check, MailOpen, Trash2 } from "lucide-react";
import { Card } from "../../ui/Card";
import { PageHeader } from "../../ui/PageHeader";
import { SectionHeader } from "../../ui/SectionHeader";
import { SkeletonList } from "../../ui/Skeleton";
import {
  getNotifications,
  markNotificationRead,
  markNotificationUnread,
  deleteNotification,
} from "../auth/services/api-client";
import { NotificationSettings } from "./NotificationSettings";
import { announceNotificationsChanged } from "./notification-client";
import { useConfirmation } from "../../ui/ConfirmationModal";
import "../../styles/notification-settings.css";
type Notice = Awaited<ReturnType<typeof getNotifications>>["items"][number];
export function NotificationsPage({
  preferencesOnly = false,
}: {
  preferencesOnly?: boolean;
}) {
  const confirm = useConfirmation();
  const [items, setItems] = useState<Notice[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(!preferencesOnly);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (preferencesOnly) return;
    const page = await getNotifications();
    setItems(page.items);
    setNextCursor(page.nextCursor);
    setUnreadCount(page.unreadCount);
    setLoading(false);
  }, [preferencesOnly]);
  useEffect(() => {
    if (preferencesOnly) return;
    const refresh = () => {
      void load().catch(() => {
        setError("Unable to load notifications. Please retry.");
        setLoading(false);
      });
    };
    refresh();
    const refreshWhenVisible = () => {
      if (!document.hidden) refresh();
    };
    const timer = window.setInterval(refreshWhenVisible, 30000);
    window.addEventListener("notifications-changed", refresh);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    const worker = (event: MessageEvent) => {
      if (event.data?.type === "notifications-changed") refresh();
    };
    navigator.serviceWorker?.addEventListener("message", worker);
    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("travelos-notifications")
        : null;
    if (channel) channel.onmessage = refresh;
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("notifications-changed", refresh);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      navigator.serviceWorker?.removeEventListener("message", worker);
      channel?.close();
    };
  }, [load, preferencesOnly]);
  async function update(item: Notice, action: "read" | "unread" | "delete") {
    setBusy(item.id);
    setError("");
    try {
      if (action === "read") await markNotificationRead(item.id);
      else if (action === "unread") await markNotificationUnread(item.id);
      else await deleteNotification(item.id);
      await load();
      announceNotificationsChanged();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to update notification",
      );
    } finally {
      setBusy("");
    }
  }
  async function more() {
    if (!nextCursor) return;
    setBusy("more");
    try {
      const page = await getNotifications(nextCursor);
      setItems((current) => [
        ...new Map(
          [...current, ...page.items].map((item) => [item.id, item]),
        ).values(),
      ]);
      setNextCursor(page.nextCursor);
    } catch {
      setError("Unable to load older notifications.");
    } finally {
      setBusy("");
    }
  }
  if (preferencesOnly) return <NotificationSettings />;
  const visible = items.filter(
    (item) =>
      (filter === "all" || !item.readAt) &&
      (item.subject + " " + item.message)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <div className="notice-inbox-layout">
      <PageHeader
        eyebrow="INBOX"
        title="Notifications"
        description="Your workspace updates, all in one place."
      />
      <SectionHeader
        eyebrow="INBOX"
        title="All notifications"
        description="Your workspace updates, all in one place."
      />
      <div className="notice-inbox-toolbar">
        <Bell size={20} />
        <strong>{unreadCount} unread</strong>
        {["all", "unread"].map((value) => (
          <button
            className="button button-secondary"
            key={value}
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
          >
            {value === "all" ? "All" : "Unread"}
          </button>
        ))}
        <input
          aria-label="Search loaded notifications"
          placeholder="Search loaded notifications"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Link href="/dashboard/settings?tab=notifications">
          Notification settings
        </Link>
      </div>
      {error && <p role="alert">{error}</p>}
      {loading ? (
        <SkeletonList rows={5} />
      ) : (
        <div className="notice-inbox-list">
          {visible.length ? (
            visible.map((item) => (
              <Card
                key={item.id}
                className={`notice-inbox-item ${!item.readAt ? "is-unread" : ""}`}
              >
                <div>
                  <Link
                    href={
                      item.targetPath ??
                      (item.booking?.pnr
                        ? `/dashboard/bookings/${encodeURIComponent(item.booking.pnr)}`
                        : "/dashboard/notifications")
                    }
                    onClick={() => {
                      if (!item.readAt && item.userId)
                        void update(item, "read");
                    }}
                  >
                    <strong>{item.subject.replaceAll("_", " ")}</strong>
                    <p>{item.message}</p>
                  </Link>
                  <small>{new Date(item.createdAt).toLocaleString()}</small>
                </div>
                {item.userId && (
                  <div className="notice-inbox-actions">
                    <button
                      className="button button-secondary"
                      disabled={busy === item.id}
                      onClick={() =>
                        void update(item, item.readAt ? "unread" : "read")
                      }
                    >
                      {item.readAt ? (
                        <MailOpen size={14} />
                      ) : (
                        <Check size={14} />
                      )}{" "}
                      {item.readAt ? "Mark unread" : "Mark read"}
                    </button>
                    <button
                      className="button button-destructive"
                      disabled={busy === item.id}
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
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                )}
              </Card>
            ))
          ) : (
            <Card>No notifications to show.</Card>
          )}
        </div>
      )}
      {nextCursor && (
        <button
          className="button button-secondary"
          disabled={!!busy}
          onClick={() => void more()}
        >
          Load older notifications
        </button>
      )}
    </div>
  );
}
