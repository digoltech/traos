import { prisma } from "../config/prisma.js";
import { appCache } from "../utils/in-memory-cache.js";

type AssignedRecord = { id: string; branchId?: string | null; branchIds?: string[] };

export async function actorAndBranchNames(actorIds: string[], branchIds: string[]) {
  const uncachedBranchIds = branchIds.filter((id) => !appCache.get<string>(`branch:${id}`));
  const [actors, freshBranches] = await Promise.all([
    actorIds.length && prisma.user?.findMany ? prisma.user.findMany({ where: { id: { in: [...new Set(actorIds)] } }, select: { id: true, firstName: true, lastName: true } }) : [],
    uncachedBranchIds.length && prisma.branch?.findMany ? prisma.branch.findMany({ where: { id: { in: [...new Set(uncachedBranchIds)] } }, select: { id: true, name: true } }) : [],
  ]);
  for (const branch of freshBranches) {
    appCache.set(`branch:${branch.id}`, branch.name, 120);
  }
  return {
    actors: new Map(actors.map((actor) => [actor.id, `${actor.firstName} ${actor.lastName}`.trim()])),
    branches: new Map(branchIds.map((id) => [id, appCache.get<string>(`branch:${id}`) ?? id])),
  };
}

/** Read attribution from the creation audit so existing records need no schema backfill. */
export async function recordAttribution<T extends AssignedRecord>(entityType: string, rows: T[]) {
  if (!rows.length) return rows.map((row) => ({ ...row, addedBy: null as string | null, branchNames: [] as string[] }));
  const branchIds = [...new Set(rows.flatMap((row) =>
    [row.branchId, ...(row.branchIds ?? [])].filter((id): id is string => Boolean(id)),
  ))];
  const isUserOrAgent = entityType.toLowerCase() === "user" || entityType.toLowerCase() === "agent";
  const audits = prisma.auditLog?.findMany ? await prisma.auditLog.findMany({
      where: isUserOrAgent
        ? {
            entityType: { in: ["User", "Agent", "user", "agent"] },
            action: { in: ["USER_CREATED", "AGENT_CREATED"] },
            entityId: { in: rows.map((row) => row.id) },
          }
        : { entityType, action: `${entityType.toUpperCase()}_CREATED`, entityId: { in: rows.map((row) => row.id) } },
      select: { entityId: true, branchId: true, actor: { select: { firstName: true, lastName: true } } },
      orderBy: { createdAt: "asc" },
    }) : [];
  const allBranchIds = [...new Set([...branchIds, ...audits.map((audit) => audit.branchId).filter((id): id is string => Boolean(id))])];
  const uncachedBranchIds = allBranchIds.filter((id) => !appCache.get<string>(`branch:${id}`));
  if (uncachedBranchIds.length && prisma.branch?.findMany) {
    const fresh = await prisma.branch.findMany({ where: { id: { in: uncachedBranchIds } }, select: { id: true, name: true } });
    for (const branch of fresh) {
      appCache.set(`branch:${branch.id}`, branch.name, 120);
    }
  }
  const branchNames = new Map(allBranchIds.map((id) => [id, appCache.get<string>(`branch:${id}`) ?? id]));
  const names = new Map<string, string>();
  const createdIn = new Map<string, string>();
  for (const audit of audits) {
    if (audit.entityId && audit.actor && !names.has(audit.entityId))
      names.set(audit.entityId, `${audit.actor.firstName} ${audit.actor.lastName}`.trim());
    if (audit.entityId && audit.branchId && !createdIn.has(audit.entityId)) createdIn.set(audit.entityId, audit.branchId);
  }
  return rows.map((row) => ({
    ...row,
    addedBy: names.get(row.id) ?? null,
    branchNames: [...new Set([row.branchId, ...(row.branchIds ?? []), ...(entityType === "Operator" ? [createdIn.get(row.id)] : [])].filter((id): id is string => Boolean(id)))].map((id) => branchNames.get(id) ?? id),
  }));
}
