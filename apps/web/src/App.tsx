"use client";
import { LocalizedValue } from "./i18n/LocalizedValue";
import { localizeText } from "./i18n/errors";
import { getFormattingLocale } from "./i18n/format-client";
import { Translate } from "./i18n/Translate";

import { cn } from "./lib/utils";
import "./styles/section-header.css";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { Brand } from "./ui/Brand";
import { NotificationQuickView } from "./features/management/NotificationQuickView";
import { BrowserPushLoginPrompt } from "./features/management/BrowserPushPrompt";
import { LanguageSelector } from "./i18n/LanguageSelector";
import { ThemeMenu } from "./ui/ThemeMenu";
import { useTranslations } from "./i18n/LocaleProvider";
import { Button } from "./ui/Button";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import {
  Activity,
  ArrowRight,
  Search,
  Bus,
  CalendarDays,
  ChevronDown,
  CircleDollarSign,
  ClipboardList,
  ChevronsLeft,
  ChevronsRight,
  GitBranch,
  LayoutDashboard,
  PanelsTopLeft,
  LogOut,
  Map,
  Menu,
  Building2,
  Settings,
  UserRound,
  Users,
  X,
} from "lucide-react";
import {
  WorkspaceHeadingContext,
  type WorkspaceHeading,
} from "./ui/PageHeader";
import { useAuth } from "./features/auth/components/AuthProvider";
import { WalkthroughController } from "./features/walkthrough/WalkthroughController";
import {
  getAgencySettings,
  getAgencies,
  getAgents,
  getBookings,
  getBranches,
  getBuses,
  getCustomers,
  getDrivers,
  getRoutes,
  getTrips,
} from "./features/auth/services/api-client";
import type { AgencyBranding } from "@traos/shared";
import type { AuthUser } from "./features/auth/types";

const navGroups = [
  {
    label: "",
    items: [
      { label: "Dashboard", path: "/dashboard/home", icon: LayoutDashboard },
      {
        label: "Bookings",
        path: "/dashboard/bookings",
        icon: ClipboardList,
        permission: "booking:read",
      },
      {
        label: "Customers",
        path: "/dashboard/customers",
        icon: UserRound,
        permission: "booking:read",
      },
      {
        label: "Finance",
        path: "/dashboard/finance",
        icon: CircleDollarSign,
        permission: "finance:read",
      },
      {
        label: "Trips",
        path: "/dashboard/trips",
        icon: CalendarDays,
        permission: "trip:read",
      },
      {
        label: "Buses",
        path: "/dashboard/buses",
        icon: Bus,
        permission: "bus:read",
      },
      {
        label: "Routes & Stops",
        path: "/dashboard/routes",
        icon: Map,
        permission: "route:read",
      },
      {
        label: "Operators",
        path: "/dashboard/operators",
        icon: Building2,
        permission: "bus:read",
      },
      {
        label: "Branches",
        path: "/dashboard/branches",
        icon: GitBranch,
        permission: "branch:read",
      },
      {
        label: "Team",
        path: "/dashboard/team",
        icon: Users,
        permission: "agent:read",
      },
      {
        label: "Agency activity",
        path: "/dashboard/activity",
        icon: Activity,
        permission: "agency:read",
      },
      { label: "Extra", path: "/dashboard/extra", icon: PanelsTopLeft },
    ],
  },
];
type HeaderSearchItem = {
  id: string;
  title: string;
  detail: string;
  kind: string;
  href: string;
};

const SEARCH_DEBOUNCE_MS = 300;
const SEARCH_PER_KIND = 4;
const SEARCH_MAX_RESULTS = 14;

type NavItem = {
  label: string;
  path: string;
  permission?: string;
};

function HeaderSearch({ user }: { user: AuthUser | null }) {
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<HeaderSearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const normalized = query.trim();
  const can = useCallback(
    (permission: string) =>
      user?.role === "SUPER_ADMIN" || !!user?.permissions.includes(permission),
    [user],
  );

  const quickLinks = useMemo<HeaderSearchItem[]>(() => {
    const items = navGroups.flatMap((group) => group.items) as NavItem[];
    return items
      .filter((item) => !item.permission || can(item.permission))
      .slice(0, 6)
      .map((item) => ({
        id: item.path,
        title: item.label,
        detail: "Open workspace page",
        kind: "Page",
        href: item.path,
      }));
  }, [can]);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !searchRef.current?.contains(event.target)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  useEffect(() => {
    if (normalized.length < 2) {
      const resetTimer = window.setTimeout(() => {
        setResults([]);
        setLoading(false);
      }, 0);
      return () => window.clearTimeout(resetTimer);
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      const tasks: Promise<HeaderSearchItem[]>[] = [];
      if (can("trip:read"))
        tasks.push(
          getTrips({ search: normalized, limit: "5" }).then((page) =>
            page.data.map((trip) => ({
              id: trip.id,
              title: trip.tripCode,
              detail: `${trip.route.source} → ${trip.route.destination} · ${new Date(trip.travelDate).toLocaleDateString(getFormattingLocale())}`,
              kind: "Trip",
              href: `/dashboard/trips/${trip.id}`,
            })),
          ),
        );
      if (can("bus:read"))
        tasks.push(
          getBuses({ search: normalized, limit: "5" }).then((page) =>
            page.data.map((bus) => ({
              id: bus.id,
              title: bus.busNumber,
              detail: `${bus.registrationNumber} · ${bus.operatorName || "No operator"}`,
              kind: "Bus",
              href: `/dashboard/buses/${bus.id}`,
            })),
          ),
        );
      if (can("route:read"))
        tasks.push(
          getRoutes({ search: normalized, limit: "5" }).then((page) =>
            page.data.map((route) => ({
              id: route.id,
              title: route.name,
              detail: `${route.source} → ${route.destination}`,
              kind: "Route",
              href: `/dashboard/routes/${route.id}`,
            })),
          ),
        );
      if (can("driver:read"))
        tasks.push(
          getDrivers({ search: normalized, limit: "5" }).then((page) =>
            page.data.map((driver) => ({
              id: driver.id,
              title: `${driver.firstName} ${driver.lastName}`,
              detail: `${driver.phone || "No phone"} · ${driver.licenseNumber}`,
              kind: "Driver",
              href: `/dashboard/drivers/${driver.id}`,
            })),
          ),
        );
      if (can("booking:read"))
        tasks.push(
          getCustomers({ search: normalized, limit: 5 }).then((page) =>
            page.data.map((customer) => ({
              id: customer.id,
              title: `${customer.firstName} ${customer.lastName}`,
              detail:
                customer.email ||
                customer.phone ||
                `${customer.bookings} booking${customer.bookings === 1 ? "" : "s"}`,
              kind: "Passenger",
              href: `/dashboard/customers/${customer.id}`,
            })),
          ),
        );
      if (can("agency:read"))
        tasks.push(
          getAgencies(normalized).then((rows) =>
            (rows as { id: string; name: string }[])
              .slice(0, 5)
              .map((agency) => ({
                id: agency.id,
                title: agency.name,
                detail: "Agency",
                kind: "Agency",
                href: `/dashboard/agencies/${agency.id}`,
              })),
          ),
        );
      if (user?.agencyId && can("branch:read"))
        tasks.push(
          getBranches(user.agencyId, normalized).then((rows) =>
            (rows as { id: string; name: string; code: string }[])
              .slice(0, 5)
              .map((branch) => ({
                id: branch.id,
                title: branch.name,
                detail: `Branch · ${branch.code}`,
                kind: "Branch",
                href: `/dashboard/branches/${branch.id}`,
              })),
          ),
        );
      if (user?.agencyId && can("agent:read"))
        tasks.push(
          getAgents(user.agencyId, normalized).then((rows) =>
            (
              rows as {
                id: string;
                firstName: string;
                lastName: string;
                email: string;
              }[]
            )
              .slice(0, 5)
              .map((agent) => ({
                id: agent.id,
                title: `${agent.firstName} ${agent.lastName}`,
                detail: agent.email,
                kind: "Agent",
                href: `/dashboard/agents/${agent.id}`,
              })),
          ),
        );
      if (can("booking:read")) {
        tasks.push(
          getBookings({ search: normalized, limit: "5" }).then((page) =>
            page.data.map((booking) => ({
              id: booking.id,
              title: booking.pnr,
              detail: `${booking.trip.route.source} → ${booking.trip.route.destination} · ${moneySearch(booking.totalAmount)}`,
              kind: "Booking",
              href: `/dashboard/bookings/${encodeURIComponent(booking.pnr)}`,
            })),
          ),
        );
        tasks.push(
          getBookings({ tripCode: normalized, limit: "5" }).then((page) =>
            page.data.map((booking) => ({
              id: booking.id,
              title: booking.pnr,
              detail: `${booking.trip.tripCode} · ${booking.trip.route.name}`,
              kind: "Booking",
              href: `/dashboard/bookings/${encodeURIComponent(booking.pnr)}`,
            })),
          ),
        );
      }
      const values = await Promise.all(
        tasks.map((task) => task.catch(() => [] as HeaderSearchItem[])),
      );
      if (active) {
        setResults(dedupeSearchResults(values.flat()));
        setLoading(false);
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [normalized, user, can]);

  const items = useMemo(
    () => (normalized.length >= 2 ? results : quickLinks),
    [normalized, results, quickLinks],
  );

  const close = useCallback(() => {
    setOpen(false);
    setActiveIndex(-1);
  }, []);

  const onKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setQuery("");
        close();
        return;
      }
      if (!items.length) return;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setOpen(true);
        setActiveIndex((current) =>
          current + 1 >= items.length ? 0 : current + 1,
        );
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setOpen(true);
        setActiveIndex((current) =>
          current - 1 < 0 ? items.length - 1 : current - 1,
        );
        return;
      }
      if (event.key === "Enter") {
        const item = items[activeIndex];
        if (!item) return;
        event.preventDefault();
        setQuery("");
        close();
        router.push(item.href);
      }
    },
    [activeIndex, close, items, router],
  );

  const showPanel = open && items.length > 0;

  return (
    <div
      className={cn(`header-search ${open ? "search-open" : ""}`)}
      ref={searchRef}
    >
      <Search size={17} aria-hidden="true" />
      <input
        ref={inputRef}
        aria-label="Search records"
        type="search"
        role="combobox"
        aria-expanded={showPanel}
        aria-controls="header-search-results"
        autoComplete="off"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="Search bookings, passengers, trips, buses, routes…"
      />
      {query ? (
        <button
          type="button"
          className={cn("header-search-clear")}
          aria-label="Clear search"
          onClick={() => {
            setQuery("");
            setResults([]);
            setActiveIndex(-1);
            inputRef.current?.focus();
          }}
        >
          <X size={15} />
        </button>
      ) : (
        <kbd>
          <Translate text={"Ctrl K"} />
        </kbd>
      )}
      {showPanel && (
        <div
          className={cn("header-search-results")}
          id="header-search-results"
          role="listbox"
          aria-label="Search results"
        >
          <div className={cn("header-search-caption")}>
            <LocalizedValue
              value={
                normalized.length < 2
                  ? "Jump to a workspace page"
                  : loading
                    ? "Searching records…"
                    : results.length
                      ? `${results.length} matching records`
                      : "No matching records"
              }
            />
          </div>
          {items.map((item, index) => (
            <Link
              className={cn(
                "header-search-result",
                index === activeIndex && "is-active",
              )}
              href={item.href}
              key={`${item.kind}-${item.id}`}
              role="option"
              aria-selected={index === activeIndex}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => {
                setOpen(false);
                setActiveIndex(-1);
                setQuery("");
              }}
            >
              <span className={cn("header-search-kind")}>
                <LocalizedValue value={item.kind} />
              </span>
              <span className={cn("header-search-result-copy")}>
                <strong>{item.title}</strong>
                <small>
                  <LocalizedValue value={item.detail} />
                </small>
              </span>
              <ArrowRight size={15} />
            </Link>
          ))}
          {normalized.length >= 2 && !loading && !results.length && (
            <p className={cn("header-search-empty")}>
              <LocalizedValue value="No bookings, passengers, trips, buses or routes match your search." />
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function dedupeSearchResults(items: HeaderSearchItem[]) {
  const seen = new Set<string>();
  const perKind = new globalThis.Map<string, number>();
  const output: HeaderSearchItem[] = [];
  for (const item of items) {
    const key = `${item.kind}:${item.id}`;
    if (seen.has(key)) continue;
    const count = perKind.get(item.kind) ?? 0;
    if (count >= SEARCH_PER_KIND) continue;
    seen.add(key);
    perKind.set(item.kind, count + 1);
    output.push(item);
    if (output.length >= SEARCH_MAX_RESULTS) break;
  }
  return output;
}

function moneySearch(value: number | string) {
  return `₹${Number(value).toLocaleString(getFormattingLocale(), { maximumFractionDigits: 2 })}`;
}

export function Shell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const [mobileOpen, setMobileOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const mobileMenuRef = useRef<HTMLButtonElement>(null);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [workspaceHeading, setWorkspaceHeading] =
    useState<WorkspaceHeading | null>(null);
  const [agencyBranding, setAgencyBranding] = useState<AgencyBranding | null>(
    null,
  );
  const pathname = usePathname();
  const { user, logout } = useAuth();
  useEffect(() => {
    if (!mobileOpen) return;

    const mobileViewport = window.matchMedia("(max-width: 900px)");
    if (!mobileViewport.matches) return;

    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const getFocusableNodes = () =>
      Array.from(
        sidebarRef.current?.querySelectorAll<HTMLElement>(
          "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])",
        ) ?? [],
      ).filter((node) => node.getClientRects().length > 0);

    getFocusableNodes()[0]?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;

      if (event.key === "Escape") {
        setMobileOpen(false);
        mobileMenuRef.current?.focus();
        return;
      }

      if (event.key !== "Tab") return;

      const nodes = getFocusableNodes();
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    const handleViewportChange = (event: MediaQueryListEvent) => {
      if (!event.matches) setMobileOpen(false);
    };

    document.addEventListener("keydown", handleKeyDown);
    mobileViewport.addEventListener("change", handleViewportChange);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      mobileViewport.removeEventListener("change", handleViewportChange);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [mobileOpen]);
  function openLogout() {
    setMobileOpen(false);
    setLogoutError("");
    setLogoutOpen(true);
  }
  useEffect(() => {
    const syncPreferences = () => {
      try {
        document.documentElement.dataset.density =
          localStorage.getItem("digol-density") === "compact"
            ? "compact"
            : "comfortable";
        document.documentElement.dataset.motion =
          localStorage.getItem("digol-motion") ?? "standard";
        document.documentElement.dataset.focus =
          localStorage.getItem("digol-focus") ?? "standard";
        document.documentElement.dataset.fontSize =
          localStorage.getItem("digol-font-size") === "large"
            ? "large"
            : "standard";
        document.documentElement.dataset.contrast =
          localStorage.getItem("digol-contrast") === "high"
            ? "high"
            : "standard";
        document.documentElement.dataset.tableStripes =
          localStorage.getItem("digol-table-stripes") === "on" ? "on" : "off";
        document.documentElement.dataset.rowHover =
          localStorage.getItem("digol-row-hover") === "off" ? "off" : "on";
        document.documentElement.dataset.linkStyle =
          localStorage.getItem("digol-link-style") === "underlined"
            ? "underlined"
            : "standard";
        setSidebarCollapsed(
          localStorage.getItem("digol-sidebar") === "collapsed",
        );
      } catch {
        /* Use the default when storage is unavailable. */
      }
    };
    const timer = window.setTimeout(syncPreferences, 0);
    window.addEventListener("digol-appearance", syncPreferences);
    window.addEventListener("storage", syncPreferences);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("digol-appearance", syncPreferences);
      window.removeEventListener("storage", syncPreferences);
    };
  }, []);
  useEffect(() => {
    if (!user?.agencyId) {
      const timer = window.setTimeout(() => setAgencyBranding(null), 0);
      return () => window.clearTimeout(timer);
    }
    let active = true;
    getAgencySettings()
      .then((agency) => {
        if (active) setAgencyBranding(agency);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user?.agencyId]);
  const pageLabels: Record<string, string> = {
    dashboard: "Dashboard",
    billing: "Billing",
    setup: "Subscription setup",
    home: "Home",
    superadmin: "Super Admin",
    bookings: "Bookings",
    customers: "Customers",
    finance: "Finance",
    reports: "Reports",
    operators: "Operators",
    notifications: "Notifications",
    agencies: "Agencies",
    branches: "Branches",
    agents: "Agents",
    buses: "Buses",
    drivers: "Drivers",
    routes: "Routes & Stops",
    trips: "Trips",
    "seat-layout": "Seat layouts",
    settings: "Settings",
    profile: "Profile",
    roles: "Roles & permissions",
    team: "Team members",
    stops: "Stops",
    cancellations: "Cancellation review",
    ledger: "Ledger",
    rows: "CSV rows",
    activity: "Agency activity",
    data: "Bulk data",
    extra: "Extra",
    privacy: "Privacy requests",
  };
  const pathParts = pathname.split("/").filter(Boolean);
  const breadcrumbParts = pathParts.map((part, index) => ({
    href: `/${pathParts.slice(0, index + 1).join("/")}`,
    label:
      index === pathParts.length - 1 && workspaceHeading
        ? workspaceHeading.title
        : t(pageLabels[part] ?? (index >= 2 ? "Details" : part)),
    current: index === pathParts.length - 1,
  }));
  const dashboardPath =
    user?.role === "SUPER_ADMIN" ? "/dashboard/superadmin" : "/dashboard/home";
  return (
    <WorkspaceHeadingContext.Provider value={setWorkspaceHeading}>
      <div
        className={cn(
          `app-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""}`,
        )}
      >
        <aside
          ref={sidebarRef}
          id="workspace-navigation"
          aria-label={mobileOpen ? t("Navigation menu") : undefined}
          role={mobileOpen ? "dialog" : undefined}
          aria-modal={mobileOpen ? true : undefined}
          className={cn(`sidebar ${mobileOpen ? "sidebar-open" : ""}`)}
        >
          <div className={cn("brand")}>
            <Brand className="sidebar-digol-brand" />
            <button
              className={cn("icon-button mobile-close")}
              aria-label="Close navigation"
              aria-controls="workspace-navigation"
              onClick={() => setMobileOpen(false)}
            >
              <X size={20} />
            </button>
          </div>
          <div className={cn("tenant-switcher")}>
            <div>
              <strong>
                {agencyBranding?.name ?? user?.agencyName ?? "DigolTech"}
              </strong>
              <span>{t("Organization")}</span>
            </div>
            <ChevronDown size={24} />
            <button
              className={cn("sidebar-collapse-toggle")}
              type="button"
              aria-label={
                sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
              }
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => {
                const next = !sidebarCollapsed;
                setSidebarCollapsed(next);
                try {
                  localStorage.setItem(
                    "digol-sidebar",
                    next ? "collapsed" : "expanded",
                  );
                  window.dispatchEvent(new Event("digol-appearance"));
                } catch {
                  /* Keep the current sidebar choice for this session. */
                }
              }}
            >
              {sidebarCollapsed ? (
                <ChevronsRight size={18} />
              ) : (
                <ChevronsLeft size={18} />
              )}
            </button>
          </div>
          <nav className={cn("navigation")} aria-label="Primary navigation">
            {navGroups.map((group) => (
              <div className={cn("nav-group")} key={group.label}>
                {group.label && (
                  <p className={cn("nav-label")}>{t(group.label)}</p>
                )}
                {group.items
                  .filter(
                    (item) =>
                      (item.label !== "Agency activity" ||
                        user?.role === "BRANCH_ADMIN" ||
                        user?.role === "SUPER_ADMIN" ||
                        (user?.role !== "AGENT" &&
                          user?.permissions.includes("agency:read"))) &&
                      (item.label !== "Branches" ||
                        user?.role === "AGENCY_ADMIN" ||
                        user?.role === "SUPER_ADMIN") &&
                      ((item.label === "Agency activity" &&
                        user?.role === "BRANCH_ADMIN") ||
                        !item.permission ||
                        user?.role === "SUPER_ADMIN" ||
                        user?.permissions.includes(item.permission)),
                  )
                  .map((item) =>
                    (() => {
                      const destination =
                        item.label === "Dashboard" ? dashboardPath : item.path;
                      const active =
                        item.label === "Dashboard"
                          ? pathname === dashboardPath
                          : item.label === "Team"
                            ? ["/dashboard/team", "/dashboard/agents"].some(
                                (path) =>
                                  pathname === path ||
                                  pathname.startsWith(`${path}/`),
                              )
                            : item.label === "Extra"
                              ? [
                                  "/dashboard/extra",
                                  "/dashboard/data",
                                  "/dashboard/privacy",
                                ].some(
                                  (path) =>
                                    pathname === path ||
                                    pathname.startsWith(`${path}/`),
                                )
                              : item.label === "Finance"
                                ? pathname === "/dashboard/finance"
                                : pathname === item.path ||
                                  pathname.startsWith(`${item.path}/`);
                      return (
                        <Link
                          prefetch={false}
                          key={item.path}
                          data-walkthrough-link={item.path.split("/").at(-1)}
                          onClick={() => setMobileOpen(false)}
                          href={destination}
                          className={cn(
                            `nav-item ${active ? "nav-item-active" : ""}`,
                          )}
                          title={
                            sidebarCollapsed
                              ? t(
                                  item.label === "Agency activity" &&
                                    user?.role === "BRANCH_ADMIN"
                                    ? "Branch activity"
                                    : item.label,
                                )
                              : undefined
                          }
                        >
                          <item.icon size={18} />
                          <span>
                            {t(
                              item.label === "Agency activity" &&
                                user?.role === "BRANCH_ADMIN"
                                ? "Branch activity"
                                : item.label,
                            )}
                          </span>
                        </Link>
                      );
                    })(),
                  )}
              </div>
            ))}
          </nav>
          <nav className="sidebar-footer" aria-label={t("Account navigation")}>
            <Link
              href="/dashboard/settings"
              data-walkthrough-link="settings"
              className={cn(
                "nav-item",
                pathname.startsWith("/dashboard/settings") && "nav-item-active",
              )}
              title={t("Settings")}
              aria-label={t("Settings")}
              aria-current={
                pathname.startsWith("/dashboard/settings") ? "page" : undefined
              }
              onClick={() => setMobileOpen(false)}
            >
              <Settings size={18} />
              <span>{t("Settings")}</span>
            </Link>
            <button
              type="button"
              className="nav-item"
              title={t("Log out")}
              aria-label={t("Log out")}
              onClick={openLogout}
            >
              <LogOut size={18} />
              <span>{t("Log out")}</span>
            </button>
          </nav>
        </aside>
        {mobileOpen && (
          <button
            className={cn("mobile-backdrop")}
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          />
        )}
        <main className={cn("main-area")}>
          <header className={cn("topbar")}>
            <button
              className={cn("icon-button mobile-menu")}
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              aria-controls="workspace-navigation"
              ref={mobileMenuRef}
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={21} />
            </button>
            <div className={cn("topbar-page-meta")} aria-live="polite">
              <nav className={cn("breadcrumb")} aria-label="Breadcrumb">
                <Link href={dashboardPath}>{t("Home")}</Link>
                {breadcrumbParts.map((part) => (
                  <span className={cn("breadcrumb-part")} key={part.href}>
                    <span aria-hidden="true">/</span>
                    {part.current ? (
                      <strong aria-current="page">{part.label}</strong>
                    ) : (
                      <Link href={part.href}>{part.label}</Link>
                    )}
                  </span>
                ))}
              </nav>
            </div>
            {workspaceHeading?.action && (
              <div className={cn("topbar-page-action")}>
                {workspaceHeading.action}
              </div>
            )}
            <div className={cn("topbar-actions")}>
              <HeaderSearch user={user} />
              <NotificationQuickView />
              <details
                className={cn("profile-menu")}
                onKeyDown={(event) => {
                  if (event.key === "Escape") event.currentTarget.open = false;
                }}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget))
                    event.currentTarget.open = false;
                }}
                onClick={(event) => {
                  if (
                    event.target instanceof Element &&
                    event.target.closest("a")
                  )
                    event.currentTarget.open = false;
                }}
              >
                <summary
                  className={cn("profile profile-compact")}
                  role="button"
                  aria-label={t("User menu")}
                  title={t("User menu")}
                >
                  <span className={cn("profile-symbol")}>
                    <UserRound size={20} />
                  </span>
                </summary>
                {user && (
                  <div className={cn("profile-dropdown")}>
                    <div className={cn("profile-dropdown-identity")}>
                      <span
                        className="profile-dropdown-avatar"
                        aria-hidden="true"
                      >
                        {user.firstName?.[0]}
                        {user.lastName?.[0]}
                      </span>
                      <span className="profile-dropdown-eyebrow">
                        <Translate text={"Signed in as"} />
                      </span>
                      <strong>{user.firstName}</strong>
                      <span>{user.email}</span>
                      <span>
                        {user.roleName ?? user.role.replaceAll("_", " ")}
                      </span>
                    </div>
                    <div className="profile-dropdown-language">
                      <span>{t("Language")}</span>
                      <LanguageSelector />
                    </div>
                    <ThemeMenu />
                    <Link href="/dashboard/profile">
                      <UserRound size={16} /> {t("My profile")}
                    </Link>
                    <Link href="/dashboard/settings">
                      <Settings size={16} /> {t("Settings")}
                    </Link>
                    <button type="button" onClick={openLogout}>
                      <LogOut size={15} /> {t("Log out")}
                    </button>
                  </div>
                )}
              </details>
            </div>
          </header>
          <BrowserPushLoginPrompt />
          {logoutOpen && (
            <div
              className="modal-backdrop"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget && !loggingOut)
                  setLogoutOpen(false);
              }}
            >
              <div
                className="logout-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="logout-title"
                aria-describedby="logout-description"
                onKeyDown={(event) => {
                  if (event.key === "Escape" && !loggingOut)
                    setLogoutOpen(false);
                  if (event.key === "Tab") {
                    const buttons = Array.from(
                      event.currentTarget.querySelectorAll<HTMLButtonElement>(
                        "button:not(:disabled)",
                      ),
                    );
                    const first = buttons[0];
                    const last = buttons[buttons.length - 1];
                    if (
                      event.shiftKey &&
                      document.activeElement === first &&
                      last
                    ) {
                      event.preventDefault();
                      last.focus();
                    } else if (
                      !event.shiftKey &&
                      document.activeElement === last &&
                      first
                    ) {
                      event.preventDefault();
                      first.focus();
                    }
                  }
                }}
              >
                <div className="logout-dialog-icon">
                  <LogOut size={23} />
                </div>
                <h2 id="logout-title">
                  <Translate text={"Log out of your account?"} />
                </h2>
                <p id="logout-description">
                  <Translate
                    text={
                      "You’ll need to sign in again to access your workspace."
                    }
                  />
                </p>
                {logoutError && (
                  <p className="form-error" role="alert">
                    {logoutError}
                  </p>
                )}
                <div className="logout-dialog-actions">
                  <Button
                    variant="secondary"
                    onClick={() => setLogoutOpen(false)}
                    disabled={loggingOut}
                    autoFocus
                  >
                    <Translate text={"Stay signed in"} />
                  </Button>
                  <Button
                    variant="destructive"
                    loading={loggingOut}
                    loadingLabel="Logging out…"
                    onClick={async () => {
                      setLoggingOut(true);
                      setLogoutError("");
                      try {
                        await logout();
                      } catch (error) {
                        setLogoutError(
                          error instanceof Error
                            ? error.message
                            : localizeText(
                                "Unable to log out. Please try again.",
                              ),
                        );
                        setLoggingOut(false);
                      }
                    }}
                  >
                    <LogOut size={16} /> <Translate text={"Log out"} />
                  </Button>
                </div>
              </div>
            </div>
          )}
          <div className={cn("content")}>{children}</div>
          <WalkthroughController />
          <footer className="dashboard-footer">
            <span>
              © {new Date().getFullYear()} DigolTech · Traos by DigolTech
            </span>
            <nav aria-label="Support and legal">
              <Link href="/contact">
                <Translate text={"Contact"} />
              </Link>
              <Link href="/privacy-policy">
                <Translate text={"Privacy Policy"} />
              </Link>
              <Link href="/terms-and-conditions">
                <Translate text={"Terms"} />
              </Link>
            </nav>
          </footer>
        </main>
      </div>
    </WorkspaceHeadingContext.Provider>
  );
}
