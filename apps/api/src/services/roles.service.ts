import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import type { AuthContext } from "../types/auth.js";
import { isBranchScoped } from "../middleware/tenant-policy.js";
import { standardRoleNames } from "@traos/shared/team-access";
import { deletionData, restoreData, visibilityWhere, type Visibility } from "./soft-delete.service.js";
import {
  assertTeamManager,
  assertActiveBranch,
  protectLastOwner,
} from "./team-policy.js";

type Err = Error & { statusCode?: number; code?: string };
function fail(statusCode: number, code: string, message: string): never {
  const error = new Error(message) as Err;
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}
function agencyFor(context: AuthContext, requested?: string) {
  if (context.role === "SUPER_ADMIN") {
    if (!requested) fail(400, "INVALID_REQUEST", "agencyId is required");
    return requested;
  }
  if (!context.agencyId || (requested && requested !== context.agencyId))
    fail(403, "FORBIDDEN", "You cannot manage roles for this agency");
  return context.agencyId;
}
async function ensureAgencyAdmin(context: AuthContext, agencyId?: string) {
  const resolved = agencyFor(context, agencyId);
  if (context.role !== "SUPER_ADMIN" && context.role !== "AGENCY_ADMIN")
    fail(403, "FORBIDDEN", "Only agency owners can manage custom roles");
  return resolved;
}
const roleInclude = {
  permissions: {
    include: { permission: { select: { code: true, description: true } } },
  },
} satisfies Prisma.RoleInclude;

export async function listRoles(context: AuthContext, requested?: string, visibility: Visibility = "active") {
  assertTeamManager(context);
  const agencyId = agencyFor(context, requested);
  if (
    context.role !== "SUPER_ADMIN" &&
    !context.permissions.includes("agent:create") &&
    !context.permissions.includes("agent:update")
  )
    fail(
      403,
      "FORBIDDEN",
      "You do not have permission to view assignable roles",
    );
  const [roles, permissions, users] = await Promise.all([
    prisma.role.findMany({
      where:
        context.role === "BRANCH_ADMIN"
          ? { code: "AGENT", ...visibilityWhere(visibility) }
          : {
              ...visibilityWhere(visibility),
              OR: [
                { isSystem: true, code: { not: "SUPER_ADMIN" } },
                { agencyId },
              ],
            },
      include: roleInclude,
      orderBy: [{ isSystem: "desc" }, { name: "asc" }],
    }),
    prisma.permission.findMany({ orderBy: { code: "asc" } }),
    prisma.user.findMany({
      where: {
        agencyId,
        deletedAt: null,
        ...(isBranchScoped(context)
          ? {
              branchId: context.branchId ?? "__missing__",
              role: { code: "AGENT" },
            }
          : {}),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        status: true,
        roleId: true,
        branchId: true,
        branch: { select: { name: true } },
      },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    }),
  ]);
  const counts = new Map<string, number>();
  for (const user of users)
    counts.set(user.roleId, (counts.get(user.roleId) ?? 0) + 1);
  return {
    roles: roles.map((role) => ({
      id: role.id,
      code: role.code,
      name: standardRoleNames[role.code] ?? role.name,
      scope: role.scope,
      isSystem: role.isSystem,
      userCount: counts.get(role.id) ?? 0,
      permissions: role.permissions.map((item) => item.permission.code),
      deletedAt: role.deletedAt,
      purgeAt: role.purgeAt,
    })),
    permissions,
    users: users.map(({ branch, ...user }) => ({
      ...user,
      branchName: branch?.name ?? null,
    })),
  };
}

export async function assignUserRole(
  context: AuthContext,
  userId: string,
  roleId: string,
  requested?: string,
) {
  const agencyId = await ensureAgencyAdmin(context, requested);
  if (userId === context.userId)
    fail(400, "INVALID_REQUEST", "You cannot change your own role");
  const [user, role] = await Promise.all([
    prisma.user.findFirst({
      where: { id: userId, agencyId, deletedAt: null },
      select: {
        id: true,
        roleId: true,
        branchId: true,
        role: { select: { code: true } },
      },
    }),
    prisma.role.findFirst({
      where: {
        id: roleId,
        deletedAt: null,
        OR: [
          { isSystem: true, code: { not: "SUPER_ADMIN" } },
          { agencyId, isSystem: false },
        ],
      },
    }),
  ]);
  if (!user) fail(404, "NOT_FOUND", "Team member not found");
  if (user.role.code === "SUPER_ADMIN")
    fail(403, "FORBIDDEN", "The platform admin role cannot be changed here");
  if (!role)
    fail(400, "INVALID_REQUEST", "Role is not available for this agency");
  if (role.scope === "BRANCH" && !user.branchId)
    fail(
      400,
      "INVALID_REQUEST",
      "Assign this user to a branch before selecting a branch role",
    );
  if (user.roleId === role.id) return { id: user.id, roleId: role.id };
  if (
    ["AGENCY_ADMIN", "BRANCH_ADMIN", "AGENT"].includes(role.code) ||
    role.scope === "BRANCH"
  )
    await assertActiveBranch(agencyId, user.branchId);
  await prisma.$transaction(async (tx) => {
    await protectLastOwner(tx, agencyId, userId, { roleCode: role.code });
    await tx.user.update({ where: { id: userId }, data: { roleId: role.id } });
    await tx.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await tx.invitation.updateMany({
      where: { userId, acceptedAt: null },
      data: { roleId: role.id },
    });
    await tx.auditLog.create({
      data: {
        agencyId,
        actorId: context.userId,
        action: "USER_ROLE_ASSIGNED",
        entityType: "User",
        entityId: userId,
        branchId: user.branchId,
        details: { fromRoleId: user.roleId, toRoleId: role.id },
      },
    });
  });
  return { id: user.id, roleId: role.id };
}

export async function customizeUserRole(
  context: AuthContext,
  userId: string,
  input: {
    agencyId?: string;
    name: string;
    scope: "AGENCY" | "BRANCH";
    permissions: string[];
  },
) {
  const agencyId = await ensureAgencyAdmin(context, input.agencyId);
  if (userId === context.userId)
    fail(400, "INVALID_REQUEST", "You cannot change your own role");
  const user = await prisma.user.findFirst({
    where: { id: userId, agencyId, deletedAt: null },
    select: {
      id: true,
      roleId: true,
      branchId: true,
      role: { select: { code: true } },
    },
  });
  if (!user) fail(404, "NOT_FOUND", "Team member not found");
  if (user.role.code === "SUPER_ADMIN")
    fail(403, "FORBIDDEN", "The platform admin role cannot be changed here");
  if (input.scope === "BRANCH" && !user.branchId)
    fail(
      400,
      "INVALID_REQUEST",
      "Assign this user to a branch before selecting a branch role",
    );
  if (input.scope === "BRANCH")
    await assertActiveBranch(agencyId, user.branchId);
  if (
    input.scope === "BRANCH" &&
    input.permissions.some((code) =>
      ["agency:create", "agency:update", "agency:delete"].includes(code),
    )
  )
    fail(
      400,
      "INVALID_REQUEST",
      "Branch-scoped roles cannot manage agency-wide settings",
    );
  const allowed = await prisma.permission.findMany({
    where: { code: { in: input.permissions } },
    select: { id: true },
  });
  if (allowed.length !== new Set(input.permissions).size)
    fail(400, "INVALID_REQUEST", "One or more permissions are not available");
  return prisma.$transaction(async (tx) => {
    await protectLastOwner(tx, agencyId, userId, { roleCode: "CUSTOM" });
    const role = await tx.role.create({
      data: {
        code: `CUSTOM_${randomUUID()}`,
        name: input.name.trim(),
        scope: input.scope,
        isSystem: false,
        agencyId,
        permissions: {
          create: allowed.map(({ id }) => ({ permissionId: id })),
        },
      },
    });
    await tx.user.update({ where: { id: userId }, data: { roleId: role.id } });
    await tx.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await tx.invitation.updateMany({
      where: { userId, acceptedAt: null },
      data: { roleId: role.id },
    });
    await tx.auditLog.create({
      data: {
        agencyId,
        actorId: context.userId,
        action: "USER_PERMISSIONS_CUSTOMIZED",
        entityType: "User",
        entityId: userId,
        branchId: user.branchId,
        details: {
          fromRoleId: user.roleId,
          toRoleId: role.id,
          permissionCount: allowed.length,
        },
      },
    });
    return { id: user.id, roleId: role.id };
  });
}

export async function createRole(
  context: AuthContext,
  input: {
    agencyId?: string;
    name: string;
    scope: "AGENCY" | "BRANCH";
    permissions: string[];
  },
) {
  const agencyId = await ensureAgencyAdmin(context, input.agencyId);
  if (
    input.scope === "BRANCH" &&
    input.permissions.some((code) =>
      ["agency:create", "agency:update", "agency:delete"].includes(code),
    )
  )
    fail(
      400,
      "INVALID_REQUEST",
      "Branch-scoped roles cannot manage agency-wide settings",
    );
  const allowed = await prisma.permission.findMany({
    where: { code: { in: input.permissions } },
    select: { id: true, code: true },
  });
  if (allowed.length !== new Set(input.permissions).size)
    fail(400, "INVALID_REQUEST", "One or more permissions are not available");
  const role = await prisma.role.create({
    data: {
      code: `CUSTOM_${randomUUID()}`,
      name: input.name.trim(),
      scope: input.scope,
      isSystem: false,
      agencyId,
      permissions: { create: allowed.map(({ id }) => ({ permissionId: id })) },
    },
    include: roleInclude,
  });
  await prisma.auditLog.create({
    data: {
      agencyId,
      actorId: context.userId,
      action: "ROLE_CREATED",
      entityType: "Role",
      entityId: role.id,
      details: {
        name: role.name,
        scope: role.scope,
        permissionCount: allowed.length,
      },
    },
  });
  return role;
}

export async function updateRole(
  context: AuthContext,
  id: string,
  input: {
    agencyId?: string;
    name: string;
    scope: "AGENCY" | "BRANCH";
    permissions: string[];
  },
) {
  const agencyId = await ensureAgencyAdmin(context, input.agencyId);
  const role = await prisma.role.findUnique({
    where: { id },
    include: roleInclude,
  });
  if (!role || role.deletedAt || role.isSystem || role.agencyId !== agencyId)
    fail(404, "NOT_FOUND", "Custom role not found");
  if (
    input.scope === "BRANCH" &&
    input.permissions.some((code) =>
      ["agency:create", "agency:update", "agency:delete"].includes(code),
    )
  )
    fail(
      400,
      "INVALID_REQUEST",
      "Branch-scoped roles cannot manage agency-wide settings",
    );
  if (
    input.scope === "BRANCH" &&
    (await prisma.user.count({ where: { roleId: id, branchId: null } }))
  )
    fail(
      400,
      "INVALID_REQUEST",
      "Assign every member of this role to a branch before changing its scope",
    );
  const allowed = await prisma.permission.findMany({
    where: { code: { in: input.permissions } },
    select: { id: true, code: true },
  });
  if (allowed.length !== new Set(input.permissions).size)
    fail(400, "INVALID_REQUEST", "One or more permissions are not available");
  const updated = await prisma.$transaction(async (tx) => {
    await tx.rolePermission.deleteMany({ where: { roleId: id } });
    await tx.session.updateMany({
      where: { user: { roleId: id }, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return tx.role.update({
      where: { id },
      data: {
        name: input.name.trim(),
        scope: input.scope,
        permissions: {
          create: allowed.map(({ id: permissionId }) => ({ permissionId })),
        },
      },
      include: roleInclude,
    });
  });
  await prisma.auditLog.create({
    data: {
      agencyId,
      actorId: context.userId,
      action: "ROLE_UPDATED",
      entityType: "Role",
      entityId: id,
      details: {
        name: updated.name,
        scope: updated.scope,
        permissionCount: allowed.length,
      },
    },
  });
  return updated;
}

export async function deleteRole(
  context: AuthContext,
  id: string,
  requested?: string,
) {
  const agencyId = await ensureAgencyAdmin(context, requested);
  const role = await prisma.role.findUnique({
    where: { id },
    include: { _count: { select: { users: true, invitations: true } } },
  });
  if (!role || role.isSystem || role.agencyId !== agencyId)
    fail(404, "NOT_FOUND", "Custom role not found");
  if (role._count.users || role._count.invitations)
    fail(
      409,
      "CONFLICT",
      "Reassign users and invitations before deleting this role",
    );
  await prisma.role.update({ where: { id }, data: deletionData() });
  await prisma.auditLog.create({
    data: {
      agencyId,
      actorId: context.userId,
      action: "ROLE_DELETED",
      entityType: "Role",
      entityId: id,
      details: { name: role.name },
    },
  });
  return { deleted: true };
}

export async function restoreRole(context: AuthContext, id: string, requested?: string) {
  const agencyId = await ensureAgencyAdmin(context, requested);
  const role = await prisma.role.findFirst({ where: { id, agencyId, isSystem: false,
    deletedAt: { not: null }, purgedAt: null, purgeAt: { gt: new Date() } } });
  if (!role) fail(404, "NOT_FOUND", "Deleted role is unavailable");
  if ((await prisma.agency.findUnique({ where: { id: agencyId } }))?.deletedAt)
    fail(409, "PARENT_DELETED", "Restore the agency first");
  return prisma.$transaction(async (tx) => {
    const restored = await tx.role.update({ where: { id }, data: restoreData() });
    await tx.auditLog.create({ data: { agencyId, actorId: context.userId,
      action: "ROLE_RESTORED", entityType: "Role", entityId: id } });
    return restored;
  });
}
