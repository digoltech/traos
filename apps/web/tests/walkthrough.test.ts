import { describe, expect, test } from "bun:test";
import type { AuthUser } from "../src/features/auth/types";
import { buildWalkthroughSteps } from "../src/features/walkthrough/steps";

function user(role: string, permissions: string[] = []): AuthUser {
  return {
    id: role,
    email: `${role}@example.test`,
    firstName: "Tour",
    lastName: "User",
    role,
    agencyId: "agency",
    branchId: "branch",
    permissions,
    onboardingCompleted: true,
  };
}

describe("role-aware walkthrough paths", () => {
  test("platform admin sees platform pages, not agency operations", () => {
    const ids = buildWalkthroughSteps(user("SUPER_ADMIN"), true).map(
      (step) => step.id,
    );
    expect(ids).toContain("agencies-page");
    expect(ids).toContain("audit-page");
    expect(ids).not.toContain("bookings-page");
  });

  test("agency owner sees permitted management and branch pages", () => {
    const ids = buildWalkthroughSteps(
      user("AGENCY_ADMIN", [
        "booking:read",
        "trip:read",
        "finance:read",
        "bus:read",
        "branch:read",
        "agent:read",
      ]),
      false,
    ).map((step) => step.id);
    expect(ids).toContain("branches-page");
    expect(ids).toContain("team-page");
    expect(ids).toContain("bookings-page");
  });

  test("branch admin and employee only see permitted operations", () => {
    const permissions = [
      "booking:read",
      "trip:read",
      "finance:read",
      "bus:read",
      "agent:read",
    ];
    const branch = buildWalkthroughSteps(
      user("BRANCH_ADMIN", permissions),
      false,
    ).map((step) => step.id);
    const employee = buildWalkthroughSteps(
      user(
        "AGENT",
        permissions.filter((item) => item !== "agent:read"),
      ),
      false,
    ).map((step) => step.id);
    expect(branch).toContain("team-page");
    expect(branch).not.toContain("branches-page");
    expect(employee).toContain("bookings-page");
    expect(employee).not.toContain("team-page");
  });

  test("custom role with narrow access never receives inaccessible routes", () => {
    const steps = buildWalkthroughSteps(
      user("CUSTOM_BOOKINGS", ["booking:read"]),
      false,
    );
    expect(
      steps.filter((step) => step.route).map((step) => step.route),
    ).toEqual(["/dashboard/home", "/dashboard/bookings"]);
    expect(steps.at(-1)?.id).toBe("workspace-settings");
  });
});
