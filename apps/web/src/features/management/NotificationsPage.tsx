"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Check, MailOpen, Settings2, Trash2 } from "lucide-react";
import { notificationCategories, notificationCategoryLabels, type NotificationCategory } from "@traos/shared";
import { PageHeader } from "../../ui/PageHeader";
import { DataTable, type TableColumn, type TableFilter } from "../../ui/DataTable";
import { BulkDeleteRecordsButton } from "../../ui/BulkDeleteRecordsButton";
import { RestoreRecordButton } from "../../ui/RestoreRecordButton";
import { useAgencyBranchesAndEmployees } from "../../ui/useAgencyBranchesAndEmployees";
import {
  getNotifications,
  markNotificationRead,
  markNotificationUnread,
  deleteNotification,
  restoreNotification,
} from "../auth/services/api-client";
import { NotificationSettings } from "./NotificationSettings";
import { announceNotificationsChanged } from "./notification-client";
import { useConfirmation } from "../../ui/ConfirmationModal";
import "../../styles/notification-settings.css";
type Notice = Awaited<ReturnType<typeof getNotifications>>["items"][number];
type ReadFilter = "all" | "read" | "unread";
const categoryName = (category: string | null) =>
  category && category in notificationCategoryLabels
    ? notificationCategoryLabels[category as NotificationCategory]
    : "General";
const noticeDate = (value: string) =>
  new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
export function NotificationsPage({
  preferencesOnly = false,
}: {
  preferencesOnly?: boolean;
}) {
  const confirm = useConfirmation();
  const [items, setItems] = useState<Notice[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [read, setRead] = useState<ReadFilter>("all");
  const [visibility, setVisibility] = useState<"active" | "deleted" | "all">("active");
  const [category, setCategory] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const { branches, employees } = useAgencyBranchesAndEmployees();
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(!preferencesOnly);
  const [error, setError] = useState("");
  const requestId = useRef(0);
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);
  const load = useCallback(async () => {
    if (preferencesOnly) return;
    const currentRequest = ++requestId.current;
    try {
      const page = await getNotifications({ search, read, category, visibility });
      if (currentRequest !== requestId.current) return;
      setItems(page.items);
      setNextCursor(page.nextCursor);
      setUnreadCount(page.unreadCount);
      setTotalCount(page.totalCount);
      setError("");
      setLoading(false);
    } catch (cause) {
      if (currentRequest === requestId.current) throw cause;
    }
  }, [preferencesOnly, search, read, category, visibility]);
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
        ? new BroadcastChannel("Traos-notifications")
        : null;
    if (channel) channel.onmessage = refresh;
    return () => {
      requestId.current += 1;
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
      const currentRequest = requestId.current;
      const page = await getNotifications({ cursor: nextCursor, search, read, category, visibility });
      if (currentRequest !== requestId.current) return;
      setItems((current) => [
        ...new Map(
          [...current, ...page.items].map((item) => [item.id, item]),
        ).values(),
      ]);
      setNextCursor(page.nextCursor);
      setTotalCount(page.totalCount);
    } catch {
      setError("Unable to load older notifications.");
    } finally {
      setBusy("");
    }
  }
  async function exportRows(scope: "all" | "filtered") {
    const rows: Notice[] = [];
    let cursor: string | null = null;
    do {
      const page = await getNotifications({
        ...(cursor ? { cursor } : {}),
        ...(scope === "filtered" ? { search, read, category } : {}), visibility,
      });
      rows.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor);
    return rows;
  }
  if (preferencesOnly) return <NotificationSettings />;

  const displayedItems = useMemo(() => {
    let list = items;
    if (branchFilter) {
      list = list.filter((item) => {
        const itemRecord = item as Record<string, unknown>;
        const b =
          (itemRecord.booking as Record<string, unknown> | undefined)
            ?.branchId ?? itemRecord.branchId;
        return b === branchFilter;
      });
    }
    if (employeeFilter) {
      list = list.filter((item) => {
        const itemRecord = item as Record<string, unknown>;
        return (
          itemRecord.userId === employeeFilter ||
          itemRecord.bookedById === employeeFilter ||
          itemRecord.actorId === employeeFilter
        );
      });
    }
    return list;
  }, [items, branchFilter, employeeFilter]);

  const filters: TableFilter<Notice>[] = [
    { id: "visibility", label: "Records", value: visibility, onChange: (value) => setVisibility(value as typeof visibility),
      options: [{ value: "active", label: "Active records" }, { value: "deleted", label: "Deleted records" }, { value: "all", label: "All records" }] },
    {
      id: "read", label: "Status", allLabel: "All statuses",
      value: read === "all" ? "" : read,
      options: [{ value: "unread", label: "Unread" }, { value: "read", label: "Read" }],
      onChange: (value) => { requestId.current += 1; setRead((value || "all") as ReadFilter); setLoading(true); },
    },
    {
      id: "category", label: "Category", allLabel: "All categories", value: category,
      options: [
        ...notificationCategories.map((value) => ({ value, label: notificationCategoryLabels[value] })),
        { value: "general", label: "General" },
      ],
      onChange: (value) => { requestId.current += 1; setCategory(value); setLoading(true); },
    },
    ...(branches.length
      ? [
          {
            id: "branch",
            label: "Branch",
            allLabel: "All branches",
            value: branchFilter,
            options: branches.map((b) => ({ value: b.id, label: b.name })),
            onChange: (value: string) => setBranchFilter(value),
          },
        ]
      : []),
    ...(employees.length
      ? [
          {
            id: "employee",
            label: "Employee",
            allLabel: "All employees",
            value: employeeFilter,
            options: employees.map((e) => ({ value: e.id, label: e.name })),
            onChange: (value: string) => setEmployeeFilter(value),
          },
        ]
      : []),
  ];
  const columns: TableColumn<Notice>[] = [
    {
      id: "notification", header: "Notification", sortable: false,
      exportValue: (item) => item.subject.replaceAll("_", " ") + " — " + item.message,
      render: (item) => (
        <div className="notice-table-message">
          {item.deletedAt ? <strong>{item.subject.replaceAll("_", " ")}</strong> : <Link
            href={item.targetPath ?? (item.booking?.pnr
              ? "/dashboard/bookings/" + encodeURIComponent(item.booking.pnr)
              : "/dashboard/notifications")}
            onClick={() => { if (!item.readAt && item.userId) void update(item, "read"); }}
          >
            <strong>{item.subject.replaceAll("_", " ")}</strong>
          </Link>}
          <span>{item.message}</span>
        </div>
      ),
    },
    {
      id: "category", header: "Category", sortable: false,
      exportValue: (item) => categoryName(item.category),
      render: (item) => <span className="notice-table-category">{categoryName(item.category)}</span>,
    },
    {
      id: "status", header: "Status", sortable: false,
      exportValue: (item) => item.deletedAt ? "Deleted" : item.userId ? item.readAt ? "Read" : "Unread" : "Shared",
      render: (item) => <span className={"notice-table-status" + (item.userId && !item.readAt ? " is-unread" : "")}>
        {item.deletedAt ? "Deleted" : item.userId ? item.readAt ? "Read" : "Unread" : "Shared"}
      </span>,
    },
    {
      id: "createdAt", header: "Received", sortable: false,
      exportValue: (item) => noticeDate(item.createdAt),
      render: (item) => <time dateTime={item.createdAt}>{noticeDate(item.createdAt)}</time>,
    },
    {
      id: "actions", header: "Actions", sortable: false,
      render: (item) => item.deletedAt ? <RestoreRecordButton deletedAt={item.deletedAt} purgeAt={item.purgeAt} onRestore={async()=>{await restoreNotification(item.id);await load();announceNotificationsChanged();}} /> : item.userId ? <div className="notice-table-actions">
        <button type="button" disabled={busy === item.id} onClick={() => void update(item, item.readAt ? "unread" : "read")}
          aria-label={(item.readAt ? "Mark unread: " : "Mark read: ") + item.subject}
          title={item.readAt ? "Mark unread" : "Mark read"}>
          {item.readAt ? <MailOpen size={15} /> : <Check size={15} />}
          <span>{item.readAt ? "Mark unread" : "Mark read"}</span>
        </button>
        <button type="button" className="notice-table-delete" disabled={busy === item.id}
          onClick={async () => {
            if (!(await confirm({ title: "Delete notification?", description: 'Move "' + item.subject + '" to Deleted for six months?', confirmLabel: "Delete notification", destructive: true }))) return;
            void update(item, "delete");
          }} aria-label={"Delete: " + item.subject} title="Delete notification">
          <Trash2 size={15} /><span>Delete</span>
        </button>
      </div> : <span className="notice-table-no-actions">Workspace update</span>,
    },
  ];

  return <div className="notice-inbox-layout">
    <PageHeader eyebrow="INBOX" title="Notifications" description="Workspace updates" />
    <div className="notice-inbox-heading">
      <div className="notice-inbox-heading-icon"><Bell size={21} aria-hidden="true" /></div>
      <div className="notice-inbox-heading-copy">
        <h2>All notifications</h2>
        <p>Booking activity and workspace updates in one place.</p>
      </div>
      <div className="notice-inbox-unread"><strong>{unreadCount}</strong><span>unread</span></div>
    </div>
    {error && <div className="notice-inbox-error" role="alert">{error}<button type="button" onClick={() => void load().catch(() => setError("Unable to load notifications. Please retry."))}>Retry</button></div>}
    <div className="notice-inbox-table">
      <DataTable
        mobileCards
        title="Notifications"
        data={displayedItems}
        rowKey={(item) => item.id}
        rowClassName={(item) => item.userId && !item.readAt ? "notice-table-row-unread" : undefined}
        columns={columns}
        searchPlaceholder="Search subject, message or booking PNR"
        searchValue={query}
        onSearchChange={(value) => {
          setQuery(value);
          if (value.trim() === search) setLoading(false);
          else { requestId.current += 1; setLoading(true); }
        }}
        filters={filters}
        toolbarActions={<Link className="notice-inbox-settings" href="/dashboard/settings?tab=notifications"><Settings2 size={16} />Notification settings</Link>}
        loading={loading}
        manualFiltering
        hideSorting
        emptyMessage={read === "unread" && !search && !category ? "You're all caught up. No unread notifications." : "No notifications match your search or filters."}
        exportRows={exportRows}
        selectionActions={(selected, clearSelection) => visibility === "active" && selected.length ? (
          <BulkDeleteRecordsButton
            rows={selected}
            getName={(item) => item.subject.replaceAll("_", " ")}
            onDelete={(item) => deleteNotification(item.id)}
            onComplete={() => { clearSelection(); void load().then(announceNotificationsChanged); }}
          />
        ) : null}
        externalFiltersActive={Boolean(search || read !== "all" || category || branchFilter || employeeFilter)}
      />
      {!loading && <div className="notice-inbox-load-more">
        <span>Showing {items.length} of {totalCount} matching notifications</span>
        {nextCursor && <button type="button" disabled={!!busy} onClick={() => void more()}>
          {busy === "more" ? "Loading…" : "Load older notifications"}
        </button>}
      </div>}
    </div>
  </div>;
}
