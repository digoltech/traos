import { describe, expect, test } from "bun:test";
import type { AuthContext } from "../types/auth.js";
import { commissionScope } from "./commission-access.js";

const base: AuthContext = { userId: "employee-1", email: "", firstName: "", lastName: "", role: "AGENT", roleScope: "BRANCH", agencyId: "agency-1", branchId: "branch-1", branchIds: ["branch-1"], permissions: ["finance:read"] };

describe("commission access", () => {
  test("an employee sees only their own bookings and settlements, even across branches", () => {
    expect(commissionScope(base, {})).toEqual({ agencyId: "agency-1", agentId: "employee-1" });
    expect(() => commissionScope(base, { agentId: "employee-2" })).toThrow("Employees can only view their own commission");
    expect(() => commissionScope(base, { agencyId: "agency-2" })).toThrow("Agency is outside your scope");
  });

  test("a branch admin can see assigned branches but cannot cross to another branch", () => {
    const admin = { ...base, role: "BRANCH_ADMIN", userId: "admin-1", branchIds: ["branch-1", "branch-2"], permissions: ["finance:read", "finance:settlement", "agent:read"] };
    expect(commissionScope(admin, {})).toEqual({ agencyId: "agency-1", branchIds: ["branch-1", "branch-2"], agentId: undefined, branchId: undefined });
    expect(commissionScope(admin, { branchId: "branch-2", agentId: "employee-2" })).toEqual({ agencyId: "agency-1", branchId: "branch-2", branchIds: undefined, agentId: "employee-2" });
    expect(() => commissionScope(admin, { branchId: "branch-3" })).toThrow("Branch is outside your scope");
    expect(() => commissionScope(admin, { mode: "AMOUNT" })).toThrow("Select a branch");
  });

  test("a non-manager branch role remains self-only", () => {
    const custom = { ...base, role: "CUSTOM_EMPLOYEE", userId: "employee-3" };
    expect(commissionScope(custom, {})).toEqual({ agencyId: "agency-1", agentId: "employee-3" });
    expect(() => commissionScope(custom, { agentId: "employee-1" })).toThrow();
  });
});
