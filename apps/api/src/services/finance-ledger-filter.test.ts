import { describe, expect, test } from "bun:test";
import type { AuthContext } from "../types/auth.js";
import { financeLedgerWhere } from "./finance-ledger-filter.js";

const branchAdmin: AuthContext = {
  userId: "admin-1", email: "", firstName: "", lastName: "",
  role: "BRANCH_ADMIN", roleScope: "BRANCH", agencyId: "agency-1",
  branchId: "branch-1", branchIds: ["branch-1", "branch-2"], permissions: ["finance:read", "agent:read"],
};

describe("finance ledger scope", () => {
  test("intersects assigned branch and employee filters", () => {
    expect(financeLedgerWhere(branchAdmin, undefined, undefined, { branchId: "branch-2", agentId: "employee-1" })).toMatchObject({
      agencyId: "agency-1",
      AND: [
        { OR: [{ branchId: { in: ["branch-2"] } }, { booking: { branchId: { in: ["branch-2"] } } }] },
        { OR: [{ booking: { bookedById: "employee-1" } }, { partyId: "employee-1" }] },
      ],
    });
  });

  test("rejects a foreign branch despite an employee filter", () => {
    expect(() => financeLedgerWhere(branchAdmin, undefined, undefined, { branchId: "branch-3", agentId: "employee-1" })).toThrow("assigned branch");
  });

  test("limits an employee to their own commission and settlement entries", () => {
    const where = financeLedgerWhere({ ...branchAdmin, role: "AGENT", userId: "employee-1", permissions: ["finance:read"] }, undefined, undefined, { agentId: "employee-2" });
    expect(where.AND).toContainEqual({ OR: [
      { type: { notIn: ["COMMISSION", "COMMISSION_REVERSAL", "COMMISSION_ADJUSTMENT", "OPERATOR_PAYABLE", "SETTLEMENT"] } },
      { party: "AGENT", partyId: "employee-1" },
    ] });
  });
});
