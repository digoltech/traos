"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Ban,
  Bus,
  ChevronRight,
  Clock,
  Compass,
  Layers,
  Sparkles,
  Ticket,
} from "lucide-react";
import { useFormattingLocale } from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";
import { Card } from "../../ui/Card";
import { SkeletonList } from "../../ui/Skeleton";
import { useAuth } from "../auth/components/AuthProvider";
import {
  getBookings,
  getTrips,
  type BookingRecord,
  type PageResult,
  type Trip,
} from "../auth/services/api-client";
import "../../styles/recent-updates.css";

type TabId = "all" | "bookings" | "cancellations" | "trips" | "tours";

export type UpdateItem = {
  id: string;
  type: "booking" | "cancellation" | "trip" | "tour";
  title: string;
  subtitle: string;
  timestamp: string;
  badgeText: string;
  badgeVariant: "success" | "danger" | "info" | "purple" | "default";
  amount?: string;
  metadata?: string;
  href: string;
};

type TabConfig = {
  id: TabId;
  label: string;
  icon: typeof Layers;
  viewAllHref: string;
  viewAllText: string;
};

const TAB_CONFIGS: TabConfig[] = [
  {
    id: "all",
    label: "All",
    icon: Layers,
    viewAllHref: "/dashboard/bookings",
    viewAllText: "View all activity & bookings",
  },
  {
    id: "bookings",
    label: "Bookings",
    icon: Ticket,
    viewAllHref: "/dashboard/bookings",
    viewAllText: "View all bookings",
  },
  {
    id: "cancellations",
    label: "Cancellations",
    icon: Ban,
    viewAllHref: "/dashboard/bookings?status=CANCELLED",
    viewAllText: "View all cancellations",
  },
  {
    id: "trips",
    label: "Trips",
    icon: Bus,
    viewAllHref: "/dashboard/trips?type=TRANSPORT",
    viewAllText: "View all normal trips",
  },
  {
    id: "tours",
    label: "Tours",
    icon: Compass,
    viewAllHref: "/dashboard/trips?type=TOUR",
    viewAllText: "View all tour packages",
  },
];

function formatTimeAgo(dateString?: string): string {
  if (!dateString) return "";
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return "";
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function RecentUpdates() {
  const { user } = useAuth();
  const locale = useFormattingLocale();
  const [activeTab, setActiveTab] = useState<TabId>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [cancellations, setCancellations] = useState<BookingRecord[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [tours, setTours] = useState<Trip[]>([]);

  const hasBookingPerm = Boolean(user?.permissions?.includes("booking:read"));
  const hasTripPerm = Boolean(user?.permissions?.includes("trip:read"));

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    const bPromise: Promise<PageResult<BookingRecord> | null> = hasBookingPerm
      ? getBookings({ limit: "10" }).catch(() => null)
      : Promise.resolve(null);
    const cPromise: Promise<PageResult<BookingRecord> | null> = hasBookingPerm
      ? getBookings({ status: "CANCELLED", limit: "10" }).catch(() => null)
      : Promise.resolve(null);
    const tPromise: Promise<PageResult<Trip> | null> = hasTripPerm
      ? getTrips({ type: "TRANSPORT", limit: "10" }).catch(() => null)
      : Promise.resolve(null);
    const tourPromise: Promise<PageResult<Trip> | null> = hasTripPerm
      ? getTrips({ type: "TOUR", limit: "10" }).catch(() => null)
      : Promise.resolve(null);

    Promise.all([bPromise, cPromise, tPromise, tourPromise])
      .then(([bookingsRes, cancellationsRes, tripsRes, toursRes]) => {
        if (!active) return;
        setBookings(bookingsRes?.data ?? []);
        setCancellations(cancellationsRes?.data ?? []);
        setTrips(tripsRes?.data ?? []);
        setTours(toursRes?.data ?? []);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load recent updates",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [hasBookingPerm, hasTripPerm]);

  const itemsByType = useMemo(() => {
    const bItems: UpdateItem[] = bookings.map((b) => {
      const p = b.passengers?.[0];
      const primaryPassenger = p
        ? `${p.firstName ?? ""} ${p.lastName ?? ""}`.trim()
        : "";
      const routeText =
        b.trip?.route?.name ||
        (b.trip?.route?.source
          ? `${b.trip.route.source} → ${b.trip.route.destination}`
          : "");
      const count = b.passengers?.length || 1;
      const timeAgo = formatTimeAgo(b.createdAt);
      return {
        id: `booking-${b.id}`,
        type: "booking",
        title: primaryPassenger
          ? `${primaryPassenger} · PNR ${b.pnr}`
          : `PNR ${b.pnr}`,
        subtitle: routeText || "Confirmed booking",
        timestamp: b.createdAt || b.trip?.travelDate || "",
        badgeText: b.status === "CONFIRMED" ? "Confirmed" : "Booking",
        badgeVariant: "success",
        amount: b.totalAmount
          ? `₹${Number(b.totalAmount).toLocaleString(locale)}`
          : undefined,
        metadata: `${count} ${count === 1 ? "seat" : "seats"}${timeAgo ? ` · ${timeAgo}` : ""}`,
        href: `/dashboard/bookings/${encodeURIComponent(b.pnr)}`,
      };
    });

    const cItems: UpdateItem[] = cancellations.map((c) => {
      const p = c.passengers?.[0];
      const primaryPassenger = p
        ? `${p.firstName ?? ""} ${p.lastName ?? ""}`.trim()
        : "";
      const routeText =
        c.trip?.route?.name ||
        (c.trip?.route?.source
          ? `${c.trip.route.source} → ${c.trip.route.destination}`
          : "");
      const timeAgo = formatTimeAgo(c.createdAt);
      return {
        id: `cancellation-${c.id}`,
        type: "cancellation",
        title: primaryPassenger
          ? `${primaryPassenger} · PNR ${c.pnr}`
          : `PNR ${c.pnr}`,
        subtitle: routeText ? `Cancelled · ${routeText}` : "Cancelled booking",
        timestamp: c.createdAt || "",
        badgeText: "Cancelled",
        badgeVariant: "danger",
        amount: c.totalAmount
          ? `₹${Number(c.totalAmount).toLocaleString(locale)}`
          : undefined,
        metadata: `Cancellation${timeAgo ? ` · ${timeAgo}` : ""}`,
        href: `/dashboard/bookings/${encodeURIComponent(c.pnr)}`,
      };
    });

    const tItems: UpdateItem[] = trips.map((t) => {
      const routeText =
        t.route?.name ||
        (t.route?.source
          ? `${t.route.source} → ${t.route.destination}`
          : "Scheduled route");
      const travelDateStr = t.travelDate
        ? new Date(t.travelDate).toLocaleDateString(locale, {
            month: "short",
            day: "numeric",
          })
        : "";
      return {
        id: `trip-${t.id}`,
        type: "trip",
        title: t.tripCode ? `${t.tripCode} · Normal trip` : "Normal trip",
        subtitle: routeText,
        timestamp: t.departureTime || t.travelDate || "",
        badgeText: t.status === "SCHEDULED" ? "Scheduled" : t.status,
        badgeVariant: "info",
        amount: t.fare
          ? `₹${Number(t.fare).toLocaleString(locale)}`
          : undefined,
        metadata: travelDateStr ? `Departs ${travelDateStr}` : undefined,
        href: `/dashboard/trips/${encodeURIComponent(t.id)}`,
      };
    });

    const tourItems: UpdateItem[] = tours.map((tr) => {
      const routeText = tr.route?.name || "Tour package";
      const travelDateStr = tr.travelDate
        ? new Date(tr.travelDate).toLocaleDateString(locale, {
            month: "short",
            day: "numeric",
          })
        : "";
      return {
        id: `tour-${tr.id}`,
        type: "tour",
        title: tr.tripCode ? `${tr.tripCode} · Tour package` : "Tour package",
        subtitle: routeText,
        timestamp: tr.departureTime || tr.travelDate || "",
        badgeText: "Tour",
        badgeVariant: "purple",
        amount: tr.fare
          ? `₹${Number(tr.fare).toLocaleString(locale)}`
          : undefined,
        metadata: `${tr.durationDays ? `${tr.durationDays}d · ` : ""}${travelDateStr ? `Departs ${travelDateStr}` : ""}`,
        href: `/dashboard/trips/${encodeURIComponent(tr.id)}`,
      };
    });

    const allItems: UpdateItem[] = [
      ...bItems,
      ...cItems,
      ...tItems,
      ...tourItems,
    ]
      .sort((a, b) => {
        const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
        const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
        return timeB - timeA;
      })
      .slice(0, 10);

    return {
      all: allItems,
      bookings: bItems.slice(0, 10),
      cancellations: cItems.slice(0, 10),
      trips: tItems.slice(0, 10),
      tours: tourItems.slice(0, 10),
    };
  }, [bookings, cancellations, trips, tours, locale]);

  const currentTabConfig =
    TAB_CONFIGS.find((cfg) => cfg.id === activeTab) ?? TAB_CONFIGS[0];
  const currentItems = itemsByType[activeTab] ?? [];

  if (!hasBookingPerm && !hasTripPerm) {
    return null;
  }

  return (
    <Card className="recent-updates-section">
      <div className="recent-updates-header">
        <div className="recent-updates-title-group">
          <span className="recent-updates-eyebrow">
            <Translate text="Activity" />
          </span>
          <h3 className="recent-updates-title">
            <Translate text="Recent updates" />
          </h3>
          <p className="recent-updates-description">
            <Translate text="Latest activity across bookings, cancellations, trips, and tours." />
          </p>
        </div>

        <div className="recent-updates-actions">
          <div
            className="recent-updates-tabs"
            role="tablist"
            aria-label="Recent update categories"
          >
            {TAB_CONFIGS.map((tab) => {
              const count = itemsByType[tab.id]?.length ?? 0;
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-pressed={isActive}
                  className="recent-updates-tab-btn"
                  onClick={() => setActiveTab(tab.id)}
                >
                  <Icon size={14} />
                  <span>
                    <Translate text={tab.label} />
                  </span>
                  {count > 0 && (
                    <span className="recent-updates-tab-count">{count}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {loading ? (
        <div style={{ padding: "1.5rem" }}>
          <SkeletonList rows={4} />
        </div>
      ) : error ? (
        <div className="recent-updates-empty">
          <p>{error}</p>
        </div>
      ) : currentItems.length === 0 ? (
        <div className="recent-updates-empty">
          <Sparkles size={32} />
          <h4>
            <Translate text="No recent updates found" />
          </h4>
          <p>
            <Translate text="Updates will appear here as bookings, cancellations, trips, and tours are created." />
          </p>
        </div>
      ) : (
        <div className="recent-updates-list">
          {currentItems.map((item) => {
            const Icon =
              item.type === "booking"
                ? Ticket
                : item.type === "cancellation"
                  ? Ban
                  : item.type === "trip"
                    ? Bus
                    : Compass;

            return (
              <Link
                key={item.id}
                href={item.href}
                prefetch={false}
                className="recent-update-item"
              >
                <div
                  className={`recent-update-icon recent-update-icon-${item.type}`}
                >
                  <Icon size={18} />
                </div>

                <div className="recent-update-body">
                  <div className="recent-update-top">
                    <strong className="recent-update-title">
                      {item.title}
                    </strong>
                    <span
                      className={`recent-update-badge recent-update-badge-${item.badgeVariant}`}
                    >
                      {item.badgeText}
                    </span>
                  </div>
                  <div className="recent-update-subtitle">{item.subtitle}</div>
                  {item.metadata && (
                    <div className="recent-update-meta">
                      <Clock size={11} />
                      <span>{item.metadata}</span>
                    </div>
                  )}
                </div>

                <div className="recent-update-end">
                  {item.amount && (
                    <strong className="recent-update-amount">
                      {item.amount}
                    </strong>
                  )}
                  <div className="recent-update-arrow">
                    <ChevronRight size={18} />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <div className="recent-updates-footer">
        <Link
          prefetch={false}
          href={currentTabConfig.viewAllHref}
          className="button button-primary recent-updates-view-all-cta"
        >
          <span>
            <Translate text={currentTabConfig.viewAllText} />
          </span>
          <ArrowRight size={16} />
        </Link>
      </div>
    </Card>
  );
}
