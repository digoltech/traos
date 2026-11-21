"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
} from "react";
import { ArrowUpRight, Bell, X, type LucideIcon } from "lucide-react";
import { useTranslations } from "../../i18n/LocaleProvider";
import { useFormattingLocale } from "../../i18n/format-client";
import { SectionHeader } from "../../ui/SectionHeader";
import { getNotifications, markNotificationRead } from "../auth/services/api-client";
import "../../styles/dashboard.css";

export type DashboardAction = {
  title: string;
  description: string;
  href: string;
  icon: LucideIcon;
  primary?: boolean;
};
export type DashboardMetric = {
  label: string;
  value: number | string | undefined;
  detail: string;
  icon: LucideIcon;
  href?: string;
  note?: string;
};

export function DashboardActions({ actions }: { actions: DashboardAction[] }) {
  const t = useTranslations();
  const router = useRouter();
  if (!actions.length) return null;
  return (
    <section
      className="dashboard-section"
      aria-labelledby="dashboard-actions-title"
    >
      <SectionHeader
        eyebrow={t("GET THINGS DONE")}
        title={t("Quick actions")}
        description={t("Your everyday tools, one click away.")}
        id="dashboard-actions-title"
      />
      <div className="dashboard-actions-grid">
        {actions.map(({ title, description, href, icon: Icon, primary }) => (
          <Link
            prefetch={false}
            onMouseEnter={() => router.prefetch(href)}
            onFocus={() => router.prefetch(href)}
            className={`dashboard-action${primary ? " dashboard-action-primary" : ""}`}
            href={href}
            key={href}
          >
            <span className="dashboard-action-icon">
              <Icon size={21} aria-hidden="true" />
            </span>
            <span className="dashboard-action-copy">
              <strong>{t(title)}</strong>
              <small>{t(description)}</small>
            </span>
            <ArrowUpRight
              className="dashboard-action-arrow"
              size={18}
              aria-hidden="true"
            />
          </Link>
        ))}
      </div>
    </section>
  );
}

export function DashboardStats({
  metrics,
  error,
  platform = false,
}: {
  metrics: DashboardMetric[];
  error?: string;
  platform?: boolean;
}) {
  const t = useTranslations();
  const locale = useFormattingLocale();
  type DashboardNotice = Awaited<ReturnType<typeof getNotifications>>["items"][number];
  const [notices, setNotices] = useState<DashboardNotice[]>([]);
  const [openedMetric, setOpenedMetric] = useState<DashboardMetric | null>(null);
  const [seenNoticeIds, setSeenNoticeIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    let active = true;
    let initialized = false;
    const refresh = () => {
      if (document.hidden) return;
      void getNotifications()
        .then((page) => {
          if (!active) return;
          const latest = page.items.filter((item) => item.channel === "IN_APP");
          setNotices(latest);
          if (!initialized) {
            setSeenNoticeIds(new Set(latest.filter((item) => item.readAt).map((item) => item.id)));
            initialized = true;
          }
        })
        .catch(() => undefined);
    };
    const initialTimer = window.setTimeout(refresh, 500);
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("notifications-changed", refresh);
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("Traos-notifications") : null;
    if (channel) channel.onmessage = refresh;
    return () => {
      active = false;
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("notifications-changed", refresh);
      channel?.close();
    };
  }, []);

  const noticesForMetric = useMemo(() => (metric: DashboardMetric) => {
    const label = metric.label.toLowerCase();
    return notices.filter((notice) => {
      const subject = notice.subject.toLowerCase();
      const unread = !notice.readAt;
      const isNew = unread || !seenNoticeIds.has(notice.id);
      if (!isNew) return false;
      if (label.includes("booking")) return subject.includes("booking") && !subject.includes("cancel");
      if (label.includes("sales")) return subject.includes("booking") || subject.includes("payment") || subject.includes("sale");
      if (label.includes("trip")) return subject.includes("trip") || subject.includes("tour");
      if (label.includes("bus")) return subject.includes("bus");
      return false;
    });
  }, [notices, seenNoticeIds]);

  const resolveNoticePath = (notice: DashboardNotice) => {
    if (notice.targetPath?.startsWith("/dashboard/")) return notice.targetPath;
    if (notice.booking?.pnr) return `/dashboard/bookings/${encodeURIComponent(notice.booking.pnr)}`;
    const subject = notice.subject.toLowerCase();
    if (subject.includes("bus")) return "/dashboard/buses";
    if (subject.includes("trip") || subject.includes("tour")) return "/dashboard/trips";
    if (subject.includes("customer")) return "/dashboard/customers";
    if (subject.includes("payment") || subject.includes("sale")) return "/dashboard/finance";
    return "/dashboard/bookings";
  };

  const closeDialog = useCallback(() => {
    if (openedMetric) {
      const opened = noticesForMetric(openedMetric);
      setSeenNoticeIds((current) => new Set([...current, ...opened.map((notice) => notice.id)]));
      const unread = opened.filter((notice) => !notice.readAt);
      setNotices((current) => current.map((notice) =>
        unread.some((item) => item.id === notice.id)
          ? { ...notice, readAt: new Date().toISOString() }
          : notice,
      ));
      void Promise.all(unread.map((notice) => markNotificationRead(notice.id))).catch(() => undefined);
    }
    setOpenedMetric(null);
  }, [openedMetric, noticesForMetric]);
  const closeDialogOnEscape = useEffectEvent(() => closeDialog());
  useEffect(() => {
    if (!openedMetric) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeDialogOnEscape();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [openedMetric]);
  return (
    <section
      className="dashboard-section"
      aria-labelledby="dashboard-stats-title"
    >
      <SectionHeader
        eyebrow={t("AT A GLANCE")}
        title={t(platform ? "Platform overview" : "Today's overview")}
        description={t(
          platform
            ? "Live totals across the travel network."
            : "Live numbers for your operating scope.",
        )}
        id="dashboard-stats-title"
      />
      {error ? (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      ) : (
        <div className="dashboard-stats-grid">
          {metrics.map((metric) => {
            const { label, value, detail, icon: Icon, href, note } = metric;
            const updates = noticesForMetric(metric);
            const content = (
              <>
                <div className="dashboard-stat-top">
                  <span>{t(label)}</span>
                  <span className="dashboard-stat-icon">
                    <Icon size={19} aria-hidden="true" />
                  </span>
                </div>
                <strong className="dashboard-stat-value">
                  {typeof value === "number"
                    ? value.toLocaleString(locale)
                    : (value ?? "—")}
                </strong>
                <div className="dashboard-stat-foot">
                  <span>
                    {note ? `${note} · ` : ""}
                    {t(detail)}
                  </span>
                  {href && <ArrowUpRight size={15} aria-hidden="true" />}
                </div>
              </>
            );
            return (
              <div className="dashboard-stat-wrap" key={label}>
                {href ? (
                  <Link prefetch={false} className="dashboard-stat" href={href}>{content}</Link>
                ) : (
                  <div className="dashboard-stat">{content}</div>
                )}
                {updates.length > 0 && (
                  <button
                    type="button"
                    className="dashboard-stat-alert-dot"
                    aria-label={`${updates.length} new updates for ${t(label)}`}
                    title={`${updates.length} new updates`}
                    onClick={() => setOpenedMetric(metric)}
                  ><span /></button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {openedMetric && (
        <div className="dashboard-update-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDialog(); }}>
          <section className="dashboard-update-dialog" role="dialog" aria-modal="true" aria-labelledby="dashboard-update-title">
            <header>
              <span className="dashboard-update-bell"><Bell size={18} /></span>
              <div><strong id="dashboard-update-title">Updates for {t(openedMetric.label.toLowerCase())}</strong><small>{noticesForMetric(openedMetric).length} recent notifications</small></div>
              <button type="button" className="dashboard-update-close" aria-label="Close" onClick={closeDialog}><X size={18} /></button>
            </header>
            <div className="dashboard-update-list">
              {noticesForMetric(openedMetric).map((notice) => (
                <article key={notice.id}>
                  <span className="dashboard-update-pulse" />
                  <div><strong>{notice.subject.replaceAll("_", " ")}</strong><p>{notice.message}</p><small>{new Date(notice.createdAt).toLocaleString()}</small></div>
                  <Link href={resolveNoticePath(notice)} onClick={() => { setSeenNoticeIds((current) => new Set([...current, notice.id])); if (!notice.readAt) void markNotificationRead(notice.id); }}>View this</Link>
                </article>
              ))}
              {!noticesForMetric(openedMetric).length && <p className="dashboard-update-empty">No new updates.</p>}
            </div>
            <footer>
              <Link href={openedMetric.href ?? "/dashboard/notifications"} onClick={closeDialog}>View all {t(openedMetric.label.toLowerCase())}</Link>
              <Link href="/dashboard/notifications" onClick={closeDialog}>All notifications <ArrowUpRight size={15} /></Link>
            </footer>
          </section>
        </div>
      )}
    </section>
  );
}
