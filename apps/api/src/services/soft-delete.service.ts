import { randomUUID } from "node:crypto";

export type Visibility = "active" | "deleted" | "all";

export function visibilityWhere(visibility: Visibility = "active") {
  return visibility === "all"
    ? { purgedAt: null, NOT: { AND: [{ deletedAt: { not: null } }, { purgeAt: { lte: new Date() } }] } }
    : visibility === "deleted"
      ? { deletedAt: { not: null }, purgedAt: null, purgeAt: { gt: new Date() } }
      : { deletedAt: null, purgedAt: null };
}

export function purgeDeadline(deletedAt: Date): Date {
  const year = deletedAt.getUTCFullYear();
  const month = deletedAt.getUTCMonth() + 6;
  const day = deletedAt.getUTCDate();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(
    year,
    month,
    Math.min(day, lastDay),
    deletedAt.getUTCHours(),
    deletedAt.getUTCMinutes(),
    deletedAt.getUTCSeconds(),
    deletedAt.getUTCMilliseconds(),
  ));
}

export function deletionData(now = new Date(), groupId: string = randomUUID()) {
  return { deletedAt: now, purgeAt: purgeDeadline(now), deletionGroupId: groupId };
}

export function restoreData() {
  return { deletedAt: null, purgeAt: null, deletionGroupId: null };
}

