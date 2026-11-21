import { createHash, randomBytes } from "node:crypto";
import { Prisma, RecordStatus } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import { hashPassword } from "./auth.service.js";
import type { AuthContext } from "../types/auth.js";
import { environment } from "../config/env.js";
import { isBranchScoped } from "../middleware/tenant-policy.js";
import { sendTeamInvitation, sendTeamWelcome } from "./email.service.js";
import { standardRoleNames } from "@traos/shared/team-access";
import {
  assertTeamManager,
  assertManagedMember,
  assertAssignableRole,
  assertActiveBranch,
  protectLastOwner,
  teamError,
} from "./team-policy.js";
import { deletionData, restoreData, visibilityWhere, type Visibility } from "./soft-delete.service.js";
import { recordAttribution } from "./record-attribution.service.js";
import { appCache } from "../utils/in-memory-cache.js";

export type AgencyQuery = {
  visibility?: Visibility;
  page?: number;
  limit?: number;
  search?: string;
  status?: RecordStatus | "ALL";
  sortBy?: "name" | "createdAt" | "updatedAt";
  sortOrder?: "asc" | "desc";
};

export function normalizeStatus(
  value: string | undefined,
): RecordStatus | "ALL" | undefined {
  if (!value || value === "ALL") return value === "ALL" ? "ALL" : undefined;
  if (value === "ACTIVE" || value === "INACTIVE") return value as RecordStatus;
  return undefined;
}

export function canManageAgency(context: AuthContext, agencyId: string | null) {
  if (context.role === "SUPER_ADMIN") return true;
  return !!agencyId && context.agencyId === agencyId;
}

export function canManageBranch(
  context: AuthContext,
  agencyId: string | null,
  branchId: string | null,
) {
  if (context.role === "SUPER_ADMIN") return true;
  if (!agencyId || context.agencyId !== agencyId) return false;
  if (!isBranchScoped(context)) return true;
  if (!branchId) return false;
  return context.branchId === branchId || Boolean(context.branchIds?.includes(branchId));
}

function ensureAgencyAccess(context: AuthContext, agencyId: string | null) {
  if (!canManageAgency(context, agencyId)) {
    const error = new Error(
      "You do not have access to this agency",
    ) as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 403;
    error.code = "FORBIDDEN";
    throw error;
  }
}

function ensureBranchAccess(
  context: AuthContext,
  agencyId: string | null,
  branchId: string | null,
  branchIds: string[] = [],
) {
  if (!canManageBranch(context, agencyId, branchId) && !branchIds.some((id) => canManageBranch(context, agencyId, id))) {
    const error = new Error(
      "You do not have access to this branch",
    ) as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 403;
    error.code = "FORBIDDEN";
    throw error;
  }
}

function recordManagementAudit(
  context: AuthContext,
  agencyId: string,
  action: string,
  entityType: string,
  entityId: string,
  details: Prisma.InputJsonValue = {},
  branchId?: string | null,
) {
  return prisma.auditLog.create({
    data: {
      agencyId,
      actorId: context.userId,
      branchId: branchId ?? undefined,
      action,
      entityType,
      entityId,
      details,
    },
  });
}

function parseListResponse<T>(
  items: T[],
  page: number,
  limit: number,
  total: number,
) {
  return {
    data: items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getDashboardSummary(context: AuthContext) {
  if (context.role !== "SUPER_ADMIN") {
    const error = new Error(
      "Platform-wide dashboard stats are restricted to Super Admin",
    ) as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 403;
    error.code = "FORBIDDEN";
    throw error;
  }

  const [
    totalAgencies,
    activeAgencies,
    totalBranches,
    totalAgents,
    totalBuses,
    totalDrivers,
    totalRoutes,
    totalTrips,
  ] = await Promise.all([
    prisma.agency.count({ where: { deletedAt: null } }),
    prisma.agency.count({ where: { status: RecordStatus.ACTIVE, deletedAt: null } }),
    prisma.branch.count({ where: { deletedAt: null } }),
    prisma.user.count({ where: { role: { code: "AGENT" }, deletedAt: null } }),
    prisma.bus.count({ where: { deletedAt: null } }),
    prisma.driver.count({ where: { deletedAt: null } }),
    prisma.route.count({ where: { deletedAt: null } }),
    prisma.trip.count({ where: { deletedAt: null } }),
  ]);

  return {
    success: true,
    data: {
      totalAgencies,
      activeAgencies,
      totalBranches,
      totalAgents,
      totalBuses,
      totalDrivers,
      totalRoutes,
      totalTrips,
    },
  };
}

export async function listAgencies(context: AuthContext, query: AgencyQuery) {
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 20);
  const search = (query.search ?? "").trim();
  const status = normalizeStatus(query.status as string | undefined);

  const searchClause: Prisma.AgencyWhereInput = search
    ? {
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { slug: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
        ],
      }
    : {};

  const where: Prisma.AgencyWhereInput = {
    ...visibilityWhere(query.visibility),
    ...(status && status !== "ALL" ? { status } : {}),
    ...searchClause,
    ...(context.role !== "SUPER_ADMIN"
      ? { id: context.agencyId ?? "__missing__" }
      : {}),
  };

  const [total, agencies] = await Promise.all([
    prisma.agency.count({ where }),
    prisma.agency.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { updatedAt: "desc" },
      include: {
        _count: {
          select: { branches: true, users: true },
        },
      },
    }),
  ]);

  return parseListResponse(
    agencies.map((agency) => ({
      id: agency.id,
      name: agency.name,
      slug: agency.slug,
      email: agency.email,
      phone: agency.phone,
      address: agency.address,
      city: agency.city,
      state: agency.state,
      country: agency.country,
      status: agency.status,
      deletedAt: agency.deletedAt,
      purgeAt: agency.purgeAt,
      branchCount: agency._count.branches,
      agentCount: agency._count.users,
      createdAt: agency.createdAt,
      updatedAt: agency.updatedAt,
    })),
    page,
    limit,
    total,
  );
}

export async function getAgency(context: AuthContext, agencyId: string) {
  const agency = await prisma.agency.findUnique({
    where: { id: agencyId },
    include: {
      _count: { select: { branches: true, users: true } },
    },
  });
  if (!agency || agency.deletedAt) {
    const error = new Error("Agency not found") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }
  ensureAgencyAccess(context, agency.id);
  return {
    ...agency,
    agentCount: agency._count.users,
    branchCount: agency._count.branches,
  };
}

export async function createAgency(
  context: AuthContext,
  data: {
    name: string;
    slug: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    country?: string | null;
    status?: RecordStatus;
  },
) {
  if (context.role !== "SUPER_ADMIN") {
    const error = new Error("Only Super Admin can create agencies") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 403;
    error.code = "FORBIDDEN";
    throw error;
  }

  const name = data.name?.trim();
  const slug = data.slug?.trim();
  if (!name || !slug) {
    const error = new Error("Agency name and slug are required") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 400;
    error.code = "INVALID_REQUEST";
    throw error;
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const agency = await tx.agency.create({
        data: {
          name,
          slug: slug.toLowerCase(),
          email: data.email?.trim() || null,
          phone: data.phone?.trim() || null,
          address: data.address?.trim() || null,
          city: data.city?.trim() || null,
          state: data.state?.trim() || null,
          country: data.country?.trim() || null,
          status: data.status ?? RecordStatus.ACTIVE,
        },
      });
      await tx.subscription.create({
        data: {
          agencyId: agency.id,
          trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      });
      await tx.auditLog.create({
        data: {
          agencyId: agency.id,
          actorId: context.userId,
          action: "AGENCY_CREATED",
          entityType: "Agency",
          entityId: agency.id,
          details: { name: agency.name },
        },
      });
      return agency;
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const duplicate = new Error("Agency code already exists") as Error & {
        statusCode?: number;
        code?: string;
      };
      duplicate.statusCode = 409;
      duplicate.code = "CONFLICT";
      throw duplicate;
    }
    throw error;
  }
}

export async function updateAgency(
  context: AuthContext,
  agencyId: string,
  data: Partial<{
    name: string;
    slug: string;
    email: string | null;
    phone: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    status: RecordStatus;
  }>,
) {
  const agency = await prisma.agency.findUnique({ where: { id: agencyId } });
  if (!agency) {
    const error = new Error("Agency not found") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }
  ensureAgencyAccess(context, agency.id);
  if (isBranchScoped(context)) {
    const error = new Error(
      "Branch-scoped users cannot update agency-wide settings",
    ) as Error & { statusCode?: number; code?: string };
    error.statusCode = 403;
    error.code = "FORBIDDEN";
    throw error;
  }

  const nextData: Prisma.AgencyUpdateInput = {};
  if (data.name !== undefined) nextData.name = data.name.trim();
  if (data.slug !== undefined) nextData.slug = data.slug.trim().toLowerCase();
  if (data.email !== undefined) nextData.email = data.email ?? null;
  if (data.phone !== undefined) nextData.phone = data.phone ?? null;
  if (data.address !== undefined) nextData.address = data.address ?? null;
  if (data.city !== undefined) nextData.city = data.city ?? null;
  if (data.state !== undefined) nextData.state = data.state ?? null;
  if (data.country !== undefined) nextData.country = data.country ?? null;
  if (data.status !== undefined) nextData.status = data.status;

  try {
    const updated = await prisma.agency.update({
      where: { id: agencyId },
      data: nextData,
    });
    if (data.status === RecordStatus.INACTIVE)
      await prisma.session.updateMany({
        where: { user: { agencyId }, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    await recordManagementAudit(
      context,
      agencyId,
      "AGENCY_UPDATED",
      "Agency",
      agencyId,
      { changedFields: Object.keys(data) },
    );
    return updated;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const duplicate = new Error("Agency code already exists") as Error & {
        statusCode?: number;
        code?: string;
      };
      duplicate.statusCode = 409;
      duplicate.code = "CONFLICT";
      throw duplicate;
    }
    throw error;
  }
}

export async function deactivateAgency(context: AuthContext, agencyId: string) {
  const agency = await prisma.agency.findUnique({ where: { id: agencyId } });
  if (!agency) {
    const error = new Error("Agency not found") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }
  ensureAgencyAccess(context, agency.id);
  if (isBranchScoped(context)) {
    const error = new Error(
      "Branch-scoped users cannot deactivate an agency",
    ) as Error & { statusCode?: number; code?: string };
    error.statusCode = 403;
    error.code = "FORBIDDEN";
    throw error;
  }
  const updated = await prisma.agency.update({
    where: { id: agencyId },
    data: { status: RecordStatus.INACTIVE },
  });
  await prisma.session.updateMany({
    where: { user: { agencyId }, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  await recordManagementAudit(
    context,
    agencyId,
    "AGENCY_DEACTIVATED",
    "Agency",
    agencyId,
  );
  return updated;
}

export async function listBranches(
  context: AuthContext,
  agencyId: string,
  query: AgencyQuery & { branchStatus?: RecordStatus | "ALL" },
) {
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 20);
  const search = (query.search ?? "").trim();
  const status = normalizeStatus(
    (query.branchStatus ?? query.status) as string | undefined,
  );
  const searchClause: Prisma.BranchWhereInput = search
    ? {
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { code: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
        ],
      }
    : {};

  ensureAgencyAccess(context, agencyId);

  const where: Prisma.BranchWhereInput = {
    ...visibilityWhere(query.visibility),
    agencyId,
    ...(isBranchScoped(context)
      ? { id: { in: context.branchIds?.length ? context.branchIds : [context.branchId ?? "__missing__"] } }
      : {}),
    ...(status && status !== "ALL" ? { status } : {}),
    ...searchClause,
  };

  const [total, branches] = await Promise.all([
    prisma.branch.count({ where }),
    prisma.branch.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { updatedAt: "desc" },
      include: {
        _count: { select: { users: true } },
        users: {
          where: { status: "ACTIVE", role: { code: "BRANCH_ADMIN" } },
          select: { id: true, firstName: true, lastName: true },
        },
      },
    }),
  ]);

  return parseListResponse(
    branches.map((branch) => ({
      ...branch,
      agentCount: branch._count.users,
      branchAdmins: branch.users,
    })),
    page,
    limit,
    total,
  );
}

export async function getBranch(context: AuthContext, branchId: string) {
  const branch = await prisma.branch.findUnique({
    where: { id: branchId },
    include: {
      agency: true,
      _count: { select: { users: true } },
      users: {
        where: { status: "ACTIVE", role: { code: "BRANCH_ADMIN" } },
        select: { id: true, firstName: true, lastName: true },
      },
    },
  });
  if (!branch || branch.deletedAt) {
    const error = new Error("Branch not found") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }
  ensureBranchAccess(context, branch.agencyId, branch.id);
  return branch;
}

export async function createBranch(
  context: AuthContext,
  agencyId: string,
  data: {
    name: string;
    code: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    country?: string | null;
    status?: RecordStatus;
  },
) {
  if (!["SUPER_ADMIN", "AGENCY_ADMIN"].includes(context.role))
    teamError("Only agency owners can manage branches");
  ensureAgencyAccess(context, agencyId);
  if (isBranchScoped(context)) {
    const error = new Error(
      "Branch-scoped users cannot create branches",
    ) as Error & { statusCode?: number; code?: string };
    error.statusCode = 403;
    error.code = "FORBIDDEN";
    throw error;
  }
  const agency = await prisma.agency.findUnique({ where: { id: agencyId } });
  if (!agency) {
    const error = new Error("Agency not found") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }

  const name = data.name?.trim();
  const code = data.code?.trim();
  if (!name || !code) {
    const error = new Error("Branch name and code are required") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 400;
    error.code = "INVALID_REQUEST";
    throw error;
  }

  try {
    const created = await prisma.branch.create({
      data: {
        agencyId,
        name,
        code: code.toUpperCase(),
        email: data.email?.trim() || null,
        phone: data.phone?.trim() || null,
        address: data.address?.trim() || null,
        city: data.city?.trim() || null,
        state: data.state?.trim() || null,
        country: data.country?.trim() || null,
        status: data.status ?? RecordStatus.ACTIVE,
      },
    });
    await recordManagementAudit(
      context,
      agencyId,
      "BRANCH_CREATED",
      "Branch",
      created.id,
      { code: created.code, name: created.name },
    );
    return created;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const duplicate = new Error(
        "Branch code already exists for this agency",
      ) as Error & { statusCode?: number; code?: string };
      duplicate.statusCode = 409;
      duplicate.code = "CONFLICT";
      throw duplicate;
    }
    throw error;
  }
}

export async function updateBranch(
  context: AuthContext,
  branchId: string,
  data: Partial<{
    name: string;
    code: string;
    email: string | null;
    phone: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    status: RecordStatus;
  }>,
) {
  if (!["SUPER_ADMIN", "AGENCY_ADMIN"].includes(context.role))
    teamError("Only agency owners can manage branches");
  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  if (!branch) {
    const error = new Error("Branch not found") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }
  ensureBranchAccess(context, branch.agencyId, branch.id);

  const nextData: Prisma.BranchUpdateInput = {};
  if (data.name !== undefined) nextData.name = data.name.trim();
  if (data.code !== undefined) nextData.code = data.code.trim().toUpperCase();
  if (data.email !== undefined) nextData.email = data.email ?? null;
  if (data.phone !== undefined) nextData.phone = data.phone ?? null;
  if (data.address !== undefined) nextData.address = data.address ?? null;
  if (data.city !== undefined) nextData.city = data.city ?? null;
  if (data.state !== undefined) nextData.state = data.state ?? null;
  if (data.country !== undefined) nextData.country = data.country ?? null;
  if (data.status !== undefined) nextData.status = data.status;

  try {
    const updated = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Agency" WHERE id = ${branch.agencyId} FOR UPDATE`;
      if (data.status === RecordStatus.INACTIVE)
        await assertBranchHasNoActiveOwner(tx, branchId);
      const result = await tx.branch.update({
        where: { id: branchId },
        data: nextData,
      });
      if (data.status === RecordStatus.INACTIVE)
        await tx.session.updateMany({
          where: { user: { branchId }, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      return result;
    });
    appCache.delete(`branch:${branchId}`);
    await recordManagementAudit(
      context,
      branch.agencyId,
      "BRANCH_UPDATED",
      "Branch",
      branchId,
      { changedFields: Object.keys(data) },
      branchId,
    );
    return updated;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const duplicate = new Error(
        "Branch code already exists for this agency",
      ) as Error & { statusCode?: number; code?: string };
      duplicate.statusCode = 409;
      duplicate.code = "CONFLICT";
      throw duplicate;
    }
    throw error;
  }
}

export async function deactivateBranch(context: AuthContext, branchId: string) {
  if (!["SUPER_ADMIN", "AGENCY_ADMIN"].includes(context.role))
    teamError("Only agency owners can manage branches");
  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  if (!branch) {
    const error = new Error("Branch not found") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }
  ensureBranchAccess(context, branch.agencyId, branch.id);
  const updated = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Agency" WHERE id = ${branch.agencyId} FOR UPDATE`;
    await assertBranchHasNoActiveOwner(tx, branchId);
    const result = await tx.branch.update({
      where: { id: branchId },
      data: { status: RecordStatus.INACTIVE },
    });
    await tx.session.updateMany({
      where: { user: { branchId }, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result;
  });
  appCache.delete(`branch:${branchId}`);
  await recordManagementAudit(
    context,
    branch.agencyId,
    "BRANCH_DEACTIVATED",
    "Branch",
    branchId,
    { code: branch.code },
    branchId,
  );
  return updated;
}

export async function listAgents(
  context: AuthContext,
  agencyId: string,
  query: AgencyQuery & {
    branchId?: string;
    status?: RecordStatus | "ALL";
    branchStatus?: RecordStatus | "ALL";
  },
) {
  assertTeamManager(context);
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 20);
  const search = (query.search ?? "").trim();
  const searchTokens = [...new Set(search.split(/\s+/).filter(Boolean))].slice(0, 8);
  const status = normalizeStatus(
    (query.status ?? query.branchStatus) as string | undefined,
  );
  const allowedBranchIds = context.branchIds?.length ? context.branchIds : context.branchId ? [context.branchId] : [];
  const branchId = query.branchId;
  if (
    isBranchScoped(context) &&
    query.branchId &&
    !allowedBranchIds.includes(query.branchId)
  ) {
    const error = new Error(
      "You can only view agents in your assigned branch",
    ) as Error & { statusCode?: number; code?: string };
    error.statusCode = 403;
    error.code = "FORBIDDEN";
    throw error;
  }

  ensureAgencyAccess(context, agencyId);
  const where: Prisma.UserWhereInput = {
    ...visibilityWhere(query.visibility),
    agencyId,
    role:
      context.role === "BRANCH_ADMIN"
        ? { code: "AGENT" }
        : {
            OR: [
              { code: { in: ["AGENT", "BRANCH_ADMIN", "AGENCY_ADMIN"] } },
              { agencyId, isSystem: false },
            ],
          },
    ...(status && status !== "ALL" ? { status } : {}),
    ...(branchId
      ? { AND: [{ OR: [{ branchId }, { branchIds: { has: branchId } }] }] }
      : isBranchScoped(context)
        ? { AND: [{ OR: [{ branchId: { in: allowedBranchIds } }, { branchIds: { hasSome: allowedBranchIds } }] }] }
        : {}),
    ...(searchTokens.length
      ? {
          AND: searchTokens.map((token) => ({
            OR: [
              { firstName: { contains: token, mode: "insensitive" as const } },
              { lastName: { contains: token, mode: "insensitive" as const } },
              { email: { contains: token, mode: "insensitive" as const } },
              { phone: { contains: token, mode: "insensitive" as const } },
            ],
          })),
        }
      : {}),
  };

  const [total, agents] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { updatedAt: "desc" },
      include: {
        branch: true,
        agency: true,
        role: true,
      },
    }),
  ]);

  const mapped = agents.map((agent) => ({
    id: agent.id,
    firstName: agent.firstName,
    lastName: agent.lastName,
    email: agent.email,
    phone: agent.phone,
    status: agent.status,
    deletedAt: agent.deletedAt,
    purgeAt: agent.purgeAt,
    agencyId: agent.agencyId,
    branchId: agent.branchId,
    branchIds: agent.branchIds,
    branchName: agent.branch?.name ?? null,
    agencyName: agent.agency?.name ?? null,
    createdAt: agent.createdAt,
    updatedAt: agent.updatedAt,
    roleId: agent.roleId,
    roleName: standardRoleNames[agent.role.code] ?? agent.role.name,
    roleCode: agent.role.code,
  }));
  const rows = await recordAttribution("User", mapped);

  return parseListResponse(
    rows,
    page,
    limit,
    total,
  );
}

export async function getAgent(context: AuthContext, agentId: string) {
  const agent = await prisma.user.findUnique({
    where: { id: agentId },
    include: {
      agency: true,
      branch: true,
      personalDetails: true,
      role: { include: { permissions: { include: { permission: true } } } },
    },
  });
  if (!agent || agent.deletedAt) {
    const error = new Error("Agent not found") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }
  if (!agent.agencyId) {
    const error = new Error("Agent does not belong to an agency") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 400;
    error.code = "INVALID_REQUEST";
    throw error;
  }
  ensureBranchAccess(context, agent.agencyId, agent.branchId, agent.branchIds);
  assertManagedMember(context, agent, false);
  return {
    ...agent,
    passwordHash: undefined,
    role: {
      ...agent.role,
      name: standardRoleNames[agent.role.code] ?? agent.role.name,
    },
  };
}

export async function getAgentPerformance(context: AuthContext, agentId: string) {
  assertTeamManager(context);
  const agent = await prisma.user.findUnique({
    where: { id: agentId },
    select: { id: true, agencyId: true, branchId: true, branchIds: true },
  });
  if (!agent) {
    const error = new Error("Agent not found") as Error & { statusCode?: number };
    error.statusCode = 404;
    throw error;
  }
  ensureAgencyAccess(context, agent.agencyId!);
  if (isBranchScoped(context)) {
    const allowed = context.branchIds?.length ? context.branchIds : context.branchId ? [context.branchId] : [];
    if (agent.branchId && !allowed.includes(agent.branchId)) {
      const error = new Error("Forbidden") as Error & { statusCode?: number };
      error.statusCode = 403;
      throw error;
    }
  }

  const bookings = await prisma.booking.findMany({
    where: {
      bookedById: agentId,
      agencyId: agent.agencyId!,
    },
    select: {
      id: true,
      pnr: true,
      status: true,
      totalAmount: true,
      commissionAmount: true,
      createdAt: true,
      trip: {
        select: {
          type: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const totalBookings = bookings.length;
  const confirmedBookings = bookings.filter((b) => b.status === "CONFIRMED");
  const cancelledBookings = bookings.filter((b) => b.status === "CANCELLED");

  const totalBookingValue = confirmedBookings.reduce((sum, b) => sum + Number(b.totalAmount || 0), 0);
  const totalCommission = confirmedBookings.reduce((sum, b) => sum + Number(b.commissionAmount || 0), 0);
  const cancellationRate = totalBookings > 0 ? (cancelledBookings.length / totalBookings) * 100 : 0;
  const averageBookingValue = confirmedBookings.length > 0 ? totalBookingValue / confirmedBookings.length : 0;

  const monthlyMap = new Map<string, { month: string; bookings: number; value: number; commission: number }>();
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
    monthlyMap.set(key, { month: key, bookings: 0, value: 0, commission: 0 });
  }

  for (const b of confirmedBookings) {
    const date = new Date(b.createdAt);
    const key = date.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
    if (monthlyMap.has(key)) {
      const item = monthlyMap.get(key)!;
      item.bookings += 1;
      item.value += Number(b.totalAmount || 0);
      item.commission += Number(b.commissionAmount || 0);
    }
  }

  const transportCount = bookings.filter((b) => b.trip?.type === "TRANSPORT").length;
  const tourCount = bookings.filter((b) => b.trip?.type === "TOUR").length;

  return {
    totalBookings,
    confirmedBookings: confirmedBookings.length,
    cancelledBookings: cancelledBookings.length,
    totalBookingValue,
    totalCommission,
    cancellationRate,
    averageBookingValue,
    monthly: Array.from(monthlyMap.values()),
    tripTypes: {
      transport: transportCount,
      tour: tourCount,
    },
  };
}

export async function createAgent(
  context: AuthContext,
  agencyId: string,
  data: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string | null;
    branchId?: string | null;
    branchIds?: string[];
    password?: string;
    status?: RecordStatus;
    roleId?: string;
  },
) {
  assertTeamManager(context);
  ensureAgencyAccess(context, agencyId);
  if (!data.firstName || !data.lastName || !data.email) {
    const error = new Error("Employee name and email are required") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 400;
    error.code = "INVALID_REQUEST";
    throw error;
  }

  if (isBranchScoped(context)) {
    const allowedBranchIds = context.branchIds?.length ? context.branchIds : context.branchId ? [context.branchId] : [];
    if (!allowedBranchIds.length) {
      const error = new Error(
        "Your account is not assigned to a branch",
      ) as Error & { statusCode?: number; code?: string };
      error.statusCode = 403;
      error.code = "FORBIDDEN";
      throw error;
    }
    if (data.branchId && !allowedBranchIds.includes(data.branchId)) {
      const error = new Error(
        "You can only assign agents to your branches",
      ) as Error & { statusCode?: number; code?: string };
      error.statusCode = 403;
      error.code = "FORBIDDEN";
      throw error;
    }
    if (data.branchIds?.some((branchId) => !allowedBranchIds.includes(branchId)))
      teamError("You can only assign agents to your branches", 403);
    data.branchId = data.branchId ?? context.branchId;
    data.branchIds = data.branchIds ?? (data.branchId ? [data.branchId] : []);
  }
  const branchIds = [...new Set(data.branchIds ?? (data.branchId ? [data.branchId] : []))];
  if (data.branchId && !branchIds.includes(data.branchId)) teamError("Include the primary branch in the selected branches", 400);
  await Promise.all(branchIds.map((branchId) => assertActiveBranch(agencyId, branchId)));

  const role = data.roleId
    ? await prisma.role.findFirst({
        where: {
          id: data.roleId,
          deletedAt: null,
          OR: [
            { code: { in: ["AGENT", "BRANCH_ADMIN", "AGENCY_ADMIN"] } },
            { agencyId, isSystem: false },
          ],
        },
      })
    : await prisma.role.findUnique({ where: { code: "AGENT" } });
  if (!role) {
    const error = new Error("Employee role is not configured") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 500;
    error.code = "INTERNAL_SERVER_ERROR";
    throw error;
  }
  assertAssignableRole(context, role, agencyId);
  await assertActiveBranch(agencyId, data.branchId);

  const email = data.email.trim().toLowerCase();
  const hasExplicitPassword = Boolean(data.password?.trim());
  const password = data.password?.trim() || randomBytes(24).toString("hex");
  const passwordHash = await hashPassword(password);

  try {
    const user = await prisma.user.create({
      data: {
        agencyId,
        branchId: data.branchId ?? null,
        branchIds,
        roleId: role.id,
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        email,
        phone: data.phone?.trim() || null,
        passwordHash,
        onboardingCompleted: true,
        status: data.status ?? RecordStatus.ACTIVE,
      },
      include: { role: true, agency: true, branch: true },
    });
    await recordManagementAudit(
      context,
      agencyId,
      "USER_CREATED",
      "User",
      user.id,
      { roleId: role.id },
      user.branchId,
    );
    if (!hasExplicitPassword) {
      const token = randomBytes(32).toString("hex");
      await prisma.invitation.create({
        data: {
          userId: user.id,
          agencyId,
          branchId: data.branchId ?? null,
          roleId: role.id,
          invitedById: context.userId,
          email,
          firstName: user.firstName,
          lastName: user.lastName,
          tokenHash: createHash("sha256").update(token).digest("hex"),
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });
      void sendTeamInvitation({
        email,
        firstName: user.firstName,
        inviterName: `${context.firstName} ${context.lastName}`,
        agencyName: user.agency?.name ?? "your travel team",
        invitationUrl: `${environment.WEB_URL}/auth/invite/${encodeURIComponent(token)}`,
      }).catch((error) => console.error("Team invitation email failed", error));
    } else {
      void sendTeamWelcome({
        email,
        firstName: user.firstName,
        inviterName: `${context.firstName} ${context.lastName}`,
        agencyName: user.agency?.name ?? "your travel team",
        loginUrl: `${environment.WEB_URL}/auth/login`,
      }).catch((error) => console.error("Team welcome email failed", error));
    }
    return {
      ...user,
      passwordHash: undefined,
      invitationSent: !hasExplicitPassword,
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const duplicate = new Error("This team email already exists") as Error & {
        statusCode?: number;
        code?: string;
      };
      duplicate.statusCode = 409;
      duplicate.code = "CONFLICT";
      throw duplicate;
    }
    throw error;
  }
}

export async function updateAgent(
  context: AuthContext,
  agentId: string,
  data: Partial<{
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    branchId: string | null;
    branchIds: string[];
    status: RecordStatus;
    roleId: string;
  }>,
) {
  const agent = await prisma.user.findUnique({
    where: { id: agentId },
    include: { agency: true, branch: true, role: true },
  });
  if (!agent) {
    const error = new Error("Agent not found") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }
  if (!agent.agencyId) {
    const error = new Error("Agent is not assigned to an agency") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 400;
    error.code = "INVALID_REQUEST";
    throw error;
  }
  ensureBranchAccess(context, agent.agencyId, agent.branchId, agent.branchIds);
  assertManagedMember(context, agent);

  if (data.email && data.email.trim().toLowerCase() !== agent.email) {
    const existing = await prisma.user.findUnique({
      where: { email: data.email.trim().toLowerCase() },
      select: { id: true },
    });
    if (existing && existing.id !== agentId) {
      const error = new Error(
        "This email address is already in use",
      ) as Error & { statusCode?: number; code?: string };
      error.statusCode = 409;
      error.code = "CONFLICT";
      throw error;
    }
  }

  if (isBranchScoped(context)) {
    const allowedBranchIds = context.branchIds?.length ? context.branchIds : context.branchId ? [context.branchId] : [];
    if (data.branchId !== undefined && data.branchId !== null && !allowedBranchIds.includes(data.branchId))
      teamError("You can only assign agents to your branches", 403);
    if (data.branchIds?.some((branchId) => !allowedBranchIds.includes(branchId)))
      teamError("You can only assign agents to your branches", 403);
    if ((data.branchId !== undefined || data.branchIds !== undefined) && agent.branchIds.some((branchId) => !allowedBranchIds.includes(branchId)))
      teamError("An agency owner must change this member's branch assignment", 403);
  }

  let roleId: string | undefined;
  if (data.roleId) {
    const role = await prisma.role.findFirst({
      where: {
        id: data.roleId,
        deletedAt: null,
        OR: [
          { code: { in: ["AGENT", "BRANCH_ADMIN", "AGENCY_ADMIN"] } },
          { agencyId: agent.agencyId, isSystem: false },
        ],
      },
    });
    if (!role) {
      const error = new Error(
        "Role does not belong to this agency",
      ) as Error & { statusCode?: number; code?: string };
      error.statusCode = 400;
      error.code = "INVALID_REQUEST";
      throw error;
    }
    assertAssignableRole(context, role, agent.agencyId);
    roleId = role.id;
  }

  const nextRole = roleId
    ? await prisma.role.findUniqueOrThrow({ where: { id: roleId } })
    : agent.role;
  if (nextRole.deletedAt) teamError("Restore the role before assigning it", 409);
  const nextBranchId = data.branchId !== undefined ? data.branchId : agent.branchId;
  const branchIds = [...new Set(data.branchIds ?? (data.branchId !== undefined ? nextBranchId ? [nextBranchId] : [] : agent.branchIds))];
  if (nextBranchId && !branchIds.includes(nextBranchId)) teamError("Include the primary branch in the selected branches", 400);
  if (data.branchId !== undefined || data.branchIds !== undefined)
    await Promise.all(branchIds.map((branchId) => assertActiveBranch(agent.agencyId!, branchId)));
  if (
    nextRole.isSystem ||
    nextRole.scope === "BRANCH" ||
    data.branchId !== undefined
  )
    await assertActiveBranch(
      agent.agencyId,
      data.branchId !== undefined ? data.branchId : agent.branchId,
    );

  const updated = await prisma.$transaction(async (tx) => {
    const liveMember = await tx.user.findUniqueOrThrow({
      where: { id: agentId },
      include: { role: true },
    });
    assertManagedMember(context, liveMember);
    await protectLastOwner(tx, agent.agencyId!, agentId, {
      roleCode: nextRole.code,
      status: data.status,
    });
    const result = await tx.user.update({
      where: { id: agentId },
      data: {
        ...(data.firstName !== undefined
          ? { firstName: data.firstName.trim() }
          : {}),
        ...(data.lastName !== undefined
          ? { lastName: data.lastName.trim() }
          : {}),
        ...(data.email !== undefined &&
        data.email.trim().toLowerCase() !== agent.email
          ? { email: data.email.trim().toLowerCase(), emailVerifiedAt: null }
          : {}),
        ...(data.phone !== undefined
          ? { phone: data.phone?.trim() || null }
          : {}),
        ...(data.branchId !== undefined
          ? { branchId: data.branchId ?? null }
          : {}),
        ...(data.branchIds !== undefined || data.branchId !== undefined ? { branchIds } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(roleId ? { roleId } : {}),
      },
      include: { agency: true, branch: true, role: true },
    });
    if (
      roleId ||
      data.branchId !== undefined ||
      data.branchIds !== undefined ||
      data.status !== undefined ||
      (data.email !== undefined &&
        data.email.trim().toLowerCase() !== agent.email)
    ) {
      await tx.session.updateMany({
        where: { userId: agentId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.invitation.updateMany({
        where: { userId: agentId, acceptedAt: null },
        data: { roleId: result.roleId, branchId: result.branchId },
      });
    }
    return result;
  });
  if (roleId) {
    await recordManagementAudit(
      context,
      agent.agencyId,
      "USER_ROLE_ASSIGNED",
      "User",
      updated.id,
      { roleId },
      updated.branchId,
    );
  }
  const changedFields = Object.keys(data).filter((key) => key !== "roleId");
  if (changedFields.length)
    await recordManagementAudit(
      context,
      agent.agencyId,
      "USER_UPDATED",
      "User",
      updated.id,
      { changedFields },
      updated.branchId,
    );
  return { ...updated, passwordHash: undefined };
}

export async function deactivateAgent(context: AuthContext, agentId: string) {
  const agent = await prisma.user.findUnique({
    where: { id: agentId },
    include: { role: true },
  });
  if (!agent) {
    const error = new Error("Agent not found") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 404;
    error.code = "NOT_FOUND";
    throw error;
  }
  if (!agent.agencyId) {
    const error = new Error("Agent is not assigned to an agency") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 400;
    error.code = "INVALID_REQUEST";
    throw error;
  }
  ensureBranchAccess(context, agent.agencyId, agent.branchId, agent.branchIds);
  assertManagedMember(context, agent);
  const updated = await prisma.$transaction(async (tx) => {
    const liveMember = await tx.user.findUniqueOrThrow({
      where: { id: agentId },
      include: { role: true },
    });
    assertManagedMember(context, liveMember);
    await protectLastOwner(tx, agent.agencyId!, agentId, {
      status: "INACTIVE",
    });
    const result = await tx.user.update({
      where: { id: agentId },
      data: { status: RecordStatus.INACTIVE },
    });
    await tx.session.updateMany({
      where: { userId: agentId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result;
  });
  await recordManagementAudit(
    context,
    agent.agencyId,
    "USER_DEACTIVATED",
    "User",
    agentId,
    {},
    agent.branchId,
  );
  return { ...updated, passwordHash: undefined };
}

export const agencyListSchema = { page: 1, limit: 20 } as const;

export type ManagementDeletionResource = "agencies" | "branches" | "agents";

export async function deleteManagementRecord(context: AuthContext, resource: ManagementDeletionResource, id: string) {
  return prisma.$transaction(async (tx) => {
    const now = new Date();
    const deletion = deletionData(now);
    const agency = resource === "agencies" ? await tx.agency.findFirst({ where: { id, deletedAt: null } }) : null;
    const branch = resource === "branches" ? await tx.branch.findFirst({ where: { id, deletedAt: null } }) : null;
    const member = resource === "agents" ? await tx.user.findFirst({ where: { id, deletedAt: null }, include: { role: true } }) : null;
    if (!agency && !branch && !member) teamError("Record not found", 404);
    const agencyId = agency?.id ?? branch?.agencyId ?? member?.agencyId;
    if (!agencyId) teamError("Agency is required", 400);
    ensureAgencyAccess(context, agencyId);
    if (resource === "agencies" && isBranchScoped(context)) teamError("Only agency owners can delete an agency", 403);
    if (resource === "branches" && !["SUPER_ADMIN", "AGENCY_ADMIN"].includes(context.role)) teamError("Only agency owners can delete a branch", 403);
    if (branch) {
      ensureBranchAccess(context, agencyId, branch.id);
      await assertBranchHasNoActiveOwner(tx, branch.id);
    }
    if (member) {
      ensureBranchAccess(context, agencyId, member.branchId);
      assertManagedMember(context, member);
      await protectLastOwner(tx, agencyId, id, { status: "INACTIVE" });
    }
    const tripWhere: Prisma.TripWhereInput = resource === "agencies" ? { agencyId } :
      resource === "branches" ? { branchId: id } : { id: "__none__" };
    if (resource !== "agents") {
      const activeTrips = await tx.trip.count({ where: { ...tripWhere, deletedAt: null, status: "IN_PROGRESS" } });
      const holds = await tx.tripSeat.count({ where: { trip: tripWhere, status: "HELD", holdExpiresAt: { gt: now } } });
      const tourHolds = await tx.tourHold.count({ where: { trip: tripWhere, expiresAt: { gt: now } } });
      const confirmedBookings = await tx.booking.count({ where: { trip: { ...tripWhere, status: "SCHEDULED", deletedAt: null }, status: "CONFIRMED" } });
      if (activeTrips || holds || tourHolds || confirmedBookings) teamError("Resolve active journeys and reservations before deleting", 409);
    }
    if (agency || branch) {
      const scope = agency ? { agencyId } : { branchId: id };
      const members = await tx.user.findMany({ where: { ...scope, deletedAt: null }, select: { id: true } });
      const memberIds = members.map((item) => item.id);
      await tx.userDocument.updateMany({ where: { userId: { in: memberIds }, deletedAt: null }, data: deletion });
      await tx.notification.updateMany({ where: { agencyId, ...(branch ? { branchId: id } : {}), deletedAt: null }, data: deletion });
      await tx.user.updateMany({ where: { ...scope, deletedAt: null }, data: deletion });
      await tx.bus.updateMany({ where: { ...scope, deletedAt: null }, data: deletion });
      await tx.driver.updateMany({ where: { ...scope, deletedAt: null }, data: deletion });
      await tx.trip.updateMany({ where: { ...scope, deletedAt: null }, data: deletion });
      if (agency) {
        const routes = await tx.route.findMany({ where: { agencyId, deletedAt: null }, select: { id: true } });
        await tx.stop.updateMany({ where: { routeId: { in: routes.map((route) => route.id) }, deletedAt: null }, data: deletion });
        await tx.route.updateMany({ where: { agencyId, deletedAt: null }, data: deletion });
        await tx.operator.updateMany({ where: { agencyId, deletedAt: null }, data: deletion });
        await tx.role.updateMany({ where: { agencyId, deletedAt: null }, data: deletion });
        await tx.tripDraft.updateMany({ where: { agencyId, deletedAt: null }, data: deletion });
        await tx.branch.updateMany({ where: { agencyId, deletedAt: null }, data: deletion });
      } else await tx.branch.update({ where: { id }, data: deletion });
      await tx.session.updateMany({ where: { userId: { in: memberIds }, revokedAt: null }, data: { revokedAt: now } });
    }
    if (agency) await tx.agency.update({ where: { id }, data: deletion });
    if (member) {
      await tx.userDocument.updateMany({ where: { userId: id, deletedAt: null }, data: deletion });
      await tx.notification.updateMany({ where: { userId: id, deletedAt: null }, data: deletion });
      await tx.user.update({ where: { id }, data: deletion });
      await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: now } });
    }
    await tx.auditLog.create({ data: { agencyId, actorId: context.userId,
      action: `${resource.toUpperCase()}_DELETED`, entityType: resource, entityId: id,
      details: { deletionGroupId: deletion.deletionGroupId } } });
    return { deleted: true, deletedAt: deletion.deletedAt, purgeAt: deletion.purgeAt };
  });
}

export async function restoreManagementRecord(context: AuthContext, resource: ManagementDeletionResource, id: string) {
  return prisma.$transaction(async (tx) => {
    const restorable = { deletedAt: { not: null }, purgedAt: null, purgeAt: { gt: new Date() } };
    const agency = resource === "agencies" ? await tx.agency.findFirst({ where: { id, ...restorable } }) : null;
    const branch = resource === "branches" ? await tx.branch.findFirst({ where: { id, ...restorable } }) : null;
    const member = resource === "agents" ? await tx.user.findFirst({ where: { id, ...restorable }, include: { role: true } }) : null;
    if (!agency && !branch && !member) teamError("Deleted record is unavailable", 404);
    const agencyId = agency?.id ?? branch?.agencyId ?? member?.agencyId;
    if (!agencyId) teamError("Agency is required", 400);
    ensureAgencyAccess(context, agencyId);
    if (branch) ensureBranchAccess(context, agencyId, branch.id);
    if (member) { ensureBranchAccess(context, agencyId, member.branchId); assertManagedMember(context, member); }
    if (!agency && (await tx.agency.findUnique({ where: { id: agencyId } }))?.deletedAt)
      teamError("Restore the agency first", 409);
    if (member?.branchId && (await tx.branch.findUnique({ where: { id: member.branchId } }))?.deletedAt)
      teamError("Restore the branch first", 409);
    if (member?.role.deletedAt && member.role.deletionGroupId !== member.deletionGroupId)
      teamError("Restore the member role first", 409);
    const group = (agency ?? branch ?? member)!.deletionGroupId;
    if (agency || branch) {
      const scope = agency ? { agencyId } : { branchId: id };
      await tx.branch.updateMany({ where: { ...scope, deletionGroupId: group, purgedAt: null }, data: restoreData() });
      await tx.bus.updateMany({ where: { ...scope, deletionGroupId: group, purgedAt: null }, data: restoreData() });
      await tx.driver.updateMany({ where: { ...scope, deletionGroupId: group, purgedAt: null }, data: restoreData() });
      await tx.route.updateMany({ where: { agencyId, deletionGroupId: group, purgedAt: null }, data: restoreData() });
      await tx.stop.updateMany({ where: { route: { agencyId }, deletionGroupId: group, purgedAt: null }, data: restoreData() });
      await tx.operator.updateMany({ where: { agencyId, deletionGroupId: group, purgedAt: null }, data: restoreData() });
      await tx.trip.updateMany({ where: { ...scope, deletionGroupId: group, purgedAt: null }, data: restoreData() });
      await tx.role.updateMany({ where: { agencyId, deletionGroupId: group, purgedAt: null }, data: restoreData() });
      await tx.tripDraft.updateMany({ where: { agencyId, deletionGroupId: group, purgedAt: null }, data: restoreData() });
      await tx.notification.updateMany({ where: { agencyId, deletionGroupId: group, purgedAt: null }, data: restoreData() });
      await tx.userDocument.updateMany({ where: { user: scope, deletionGroupId: group, purgedAt: null }, data: restoreData() });
      await tx.user.updateMany({ where: { ...scope, deletionGroupId: group, purgedAt: null }, data: restoreData() });
    }
    if (agency) await tx.agency.update({ where: { id }, data: restoreData() });
    if (branch) await tx.branch.update({ where: { id }, data: restoreData() });
    if (member) {
      await tx.userDocument.updateMany({ where: { userId: id, deletionGroupId: group, purgedAt: null }, data: restoreData() });
      await tx.notification.updateMany({ where: { userId: id, deletionGroupId: group, purgedAt: null }, data: restoreData() });
      await tx.user.update({ where: { id }, data: restoreData() });
    }
    await tx.auditLog.create({ data: { agencyId, actorId: context.userId,
      action: `${resource.toUpperCase()}_RESTORED`, entityType: resource, entityId: id } });
    return { restored: true };
  });
}

async function assertBranchHasNoActiveOwner(
  tx: Prisma.TransactionClient,
  branchId: string,
) {
  const owners = await tx.user.count({
    where: {
      branchId,
      status: RecordStatus.ACTIVE,
      role: { code: "AGENCY_ADMIN" },
    },
  });
  if (owners)
    teamError(
      "Move the agency owner to an active branch before deactivating this branch",
      400,
    );
}
