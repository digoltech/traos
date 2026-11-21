import { isBranchScoped } from "../middleware/tenant-policy.js";
import type { AuthContext } from "../types/auth.js";

export type CommissionScope = { agencyId: string; branchId?: string; branchIds?: string[]; agentId?: string };
type ScopeFilters = { agencyId?: string; branchId?: string; agentId?: string; mode?: string };

function deny(statusCode: number, code: string, message: string): never {
  throw Object.assign(new Error(message), { statusCode, code });
}

export function commissionScope(context: AuthContext, filters: ScopeFilters): CommissionScope {
  const agencyId = context.role === "SUPER_ADMIN" ? filters.agencyId : context.agencyId ?? undefined;
  if (!agencyId) deny(400, "AGENCY_REQUIRED", "Select an agency first");
  if (context.role !== "SUPER_ADMIN" && filters.agencyId && filters.agencyId !== agencyId) deny(403, "FORBIDDEN", "Agency is outside your scope");
  const selfOnly = context.role === "AGENT" || (context.roleScope === "BRANCH" && context.role !== "BRANCH_ADMIN" && !context.permissions.includes("agent:read"));
  if (selfOnly) {
    if (filters.agentId && filters.agentId !== context.userId) deny(403, "FORBIDDEN", "Employees can only view their own commission");
    return { agencyId, agentId: context.userId };
  }
  if (isBranchScoped(context)) {
    const allowed = [...new Set([context.branchId, ...(context.branchIds ?? [])].filter((id): id is string => Boolean(id)))];
    if (!allowed.length || (filters.branchId && !allowed.includes(filters.branchId))) deny(403, "FORBIDDEN", "Branch is outside your scope");
    if (filters.mode && !filters.branchId && allowed.length > 1) deny(400, "BRANCH_REQUIRED", "Select a branch for this settlement");
    return { agencyId, branchId: filters.branchId ?? (allowed.length === 1 ? allowed[0] : undefined), branchIds: filters.branchId || allowed.length === 1 ? undefined : allowed, agentId: filters.agentId };
  }
  return { agencyId, branchId: filters.branchId, agentId: filters.agentId };
}
