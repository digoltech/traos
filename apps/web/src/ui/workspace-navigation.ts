import {
  Activity,
  Bus,
  CalendarDays,
  CircleDollarSign,
  ClipboardList,
  GitBranch,
  LayoutDashboard,
  PanelsTopLeft,
  Map,
  Building2,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { AuthUser } from "../features/auth/types";

export type WorkspaceNavItem = {
  label: string;
  path: string;
  icon: LucideIcon;
  permission?: string;
};
export const mobilePrimaryPaths = [
  "/dashboard/home",
  "/dashboard/bookings",
  "/dashboard/trips",
  "/dashboard/finance",
];

const navGroups: { label: string; items: WorkspaceNavItem[] }[] = [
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
        label: "Trips",
        path: "/dashboard/trips",
        icon: CalendarDays,
        permission: "trip:read",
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
        label: "Buses & Drivers",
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

export function getWorkspaceNavigation(user: AuthUser | null) {
  return navGroups.map((group) => ({
    ...group,
    items: group.items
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
      .map((item) => ({
        ...item,
        path:
          item.label === "Dashboard" && user?.role === "SUPER_ADMIN"
            ? "/dashboard/superadmin"
            : item.path,
        label:
          item.label === "Agency activity" && user?.role === "BRANCH_ADMIN"
            ? "Branch activity"
            : item.label,
      })),
  }));
}

const within = (pathname: string, base: string) =>
  pathname === base || pathname.startsWith(`${base}/`);
export function isWorkspaceNavActive(pathname: string, path: string) {
  const aliases: Record<string, string[]> = {
    "/dashboard/bookings": ["/dashboard/bookings", "/dashboard/cancellations"],
    "/dashboard/routes": ["/dashboard/routes", "/dashboard/stops"],
    "/dashboard/buses": [
      "/dashboard/buses",
      "/dashboard/drivers",
      "/dashboard/seat-layout",
    ],
    "/dashboard/team": [
      "/dashboard/team",
      "/dashboard/agents",
      "/dashboard/roles",
    ],
    "/dashboard/extra": [
      "/dashboard/extra",
      "/dashboard/data",
      "/dashboard/privacy",
    ],
  };
  return (aliases[path] ?? [path]).some((base) => within(pathname, base));
}
