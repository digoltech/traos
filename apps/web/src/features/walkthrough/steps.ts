import type { AuthUser } from "../auth/types";

export const WALKTHROUGH_VERSION = 1;
export const REPLAY_WALKTHROUGH_EVENT = "traos:replay-walkthrough";

export type WalkthroughStep = {
  id: string;
  title: string;
  description: string;
  target: string;
  route?: string;
  clickToVisit?: string;
};

const workspaceBase = "/dashboard";
const platformBase = "/super-admin/dashboard";

function workspaceSection(
  id: string,
  title: string,
  description: string,
): WalkthroughStep[] {
  const route = `${workspaceBase}/${id}`;
  return [
    {
      id: `visit-${id}`,
      title: `Open ${title}`,
      description: `Select ${title} to see this part of your workspace. You can also use Next.`,
      target: `[data-walkthrough-link="${id}"]`,
      clickToVisit: route,
    },
    {
      id: `${id}-page`,
      title,
      description,
      target: ".topbar-page-meta",
      route,
    },
  ];
}

function platformSection(
  id: string,
  title: string,
  description: string,
): WalkthroughStep[] {
  const route = `${platformBase}/${id}`;
  return [
    {
      id: `visit-${id}`,
      title: `Open ${title}`,
      description: `Select ${title} to explore this area. You can also use Next.`,
      target: `[data-walkthrough-link="${id}"]`,
      clickToVisit: route,
    },
    {
      id: `${id}-page`,
      title,
      description,
      target: ".platform-page-heading",
      route,
    },
  ];
}

export function buildWalkthroughSteps(
  user: AuthUser,
  platform: boolean,
): WalkthroughStep[] {
  if (platform) {
    return [
      {
        id: "platform-intro",
        title: "Welcome to platform control",
        description:
          "Review platform activity and jump to the areas you manage.",
        target: ".platform-page-heading",
        route: platformBase,
      },
      ...platformSection(
        "agencies",
        "Agencies",
        "Review the agencies on Traos and open their details.",
      ),
      ...platformSection(
        "reports",
        "Reports",
        "Explore platform-wide performance and trends.",
      ),
      ...platformSection(
        "billing",
        "Billing",
        "Review subscriptions and payment activity.",
      ),
      ...platformSection(
        "audit",
        "Audit history",
        "Trace important administration events.",
      ),
      {
        id: "platform-settings",
        title: "Your settings",
        description:
          "Manage your account and replay this walkthrough whenever you need it.",
        target: '[data-walkthrough-link="settings"]',
      },
    ];
  }

  const can = (permission: string) => user.permissions.includes(permission);
  const steps: WalkthroughStep[] = [
    {
      id: "workspace-intro",
      title:
        user.role === "AGENCY_ADMIN"
          ? "Welcome to your agency"
          : "Welcome to your workspace",
      description:
        "Your dashboard brings together the work you can access. Follow the highlighted links to explore it.",
      target: ".topbar-page-meta",
      route: `${workspaceBase}/home`,
    },
  ];
  if (can("booking:read"))
    steps.push(
      ...workspaceSection(
        "bookings",
        "Bookings",
        "Find bookings, review tickets, and manage reservations you can access.",
      ),
    );
  if (can("trip:read"))
    steps.push(
      ...workspaceSection(
        "trips",
        "Normal trips & tour packages",
        "Review upcoming normal trips, tour packages, and schedules.",
      ),
    );
  if (can("finance:read"))
    steps.push(
      ...workspaceSection(
        "finance",
        "Finance",
        "Review payments and balances for your permitted scope.",
      ),
    );
  if (can("bus:read"))
    steps.push(
      ...workspaceSection(
        "buses",
        "Buses",
        "Find and manage the fleet available to your role.",
      ),
    );
  if (user.role === "AGENCY_ADMIN" && can("branch:read"))
    steps.push(
      ...workspaceSection(
        "branches",
        "Branches",
        "Manage the locations that make up your agency.",
      ),
    );
  if (can("agent:read"))
    steps.push(
      ...workspaceSection(
        "team",
        "Team",
        "Review team members and access within your role.",
      ),
    );
  steps.push({
    id: "workspace-settings",
    title: "Your settings",
    description:
      "Adjust your account and replay the full walkthrough at any time.",
    target: '[data-walkthrough-link="settings"]',
  });
  return steps;
}
