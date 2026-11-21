import type { Prisma } from "@prisma/client";
import { isBranchScoped } from "../middleware/tenant-policy.js";
import type { AuthContext } from "../types/auth.js";

type Filters = { agencyId?: string; branchId?: string; agentId?: string; tripId?: string };

export function financeLedgerWhere(context: AuthContext, from?: string, to?: string, filters: Filters = {}): Prisma.FinanceLedgerWhereInput {
  const allowedBranches = isBranchScoped(context) ? (context.branchIds?.length ? context.branchIds : [context.branchId ?? "__missing__"]) : null;
  if (allowedBranches && filters.branchId && !allowedBranches.includes(filters.branchId)) throw Object.assign(new Error("You can only view the ledger of your assigned branch"), { statusCode: 403, code: "FORBIDDEN" });
  const agencyId = context.role === "SUPER_ADMIN" ? filters.agencyId : context.agencyId ?? "__missing__";
  const visibleBranches = allowedBranches ? (filters.branchId ? [filters.branchId] : allowedBranches) : filters.branchId ? [filters.branchId] : null;
  const clauses: Prisma.FinanceLedgerWhereInput[] = [];
  if (visibleBranches) clauses.push({ OR: [{ branchId: { in: visibleBranches } }, { booking: { branchId: { in: visibleBranches } } }] });
  if (filters.agentId) clauses.push({ OR: [{ booking: { bookedById: filters.agentId } }, { partyId: filters.agentId }] });
  if (filters.tripId) clauses.push({ booking: { tripId: filters.tripId } });
  const selfOnlyCommission = context.role === "AGENT" || (context.roleScope === "BRANCH" && context.role !== "BRANCH_ADMIN" && !context.permissions.includes("agent:read"));
  if (selfOnlyCommission) clauses.push({ OR: [{ type: { notIn: ["COMMISSION", "COMMISSION_REVERSAL", "COMMISSION_ADJUSTMENT", "OPERATOR_PAYABLE", "SETTLEMENT"] } }, { party: "AGENT", partyId: context.userId }] });
  return {
    ...(agencyId ? { agencyId } : {}),
    ...(clauses.length ? { AND: clauses } : {}),
    ...(from || to ? { createdAt: { ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}), ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}) } } : {}),
  };
}
