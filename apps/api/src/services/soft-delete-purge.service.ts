import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma.js";

const RUN_INTERVAL_MS = 60 * 60 * 1000;
const BATCH = 50;
let timer: ReturnType<typeof setInterval> | undefined;
let running = false;

function isReferenceConflict(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003";
}

async function audit(agencyId: string, entityType: string, entityId: string) {
  await prisma.auditLog.create({ data: { agencyId, action: "SOFT_DELETE_PURGED", entityType, entityId } });
}

export async function purgeExpiredSoftDeletes(now = new Date()) {
  const expired = { purgeAt: { lte: now }, purgedAt: null, deletedAt: { not: null } } as const;
  let processed = 0;
  for (const row of await prisma.userDocument.findMany({ where: expired, select: { id: true, user: { select: { agencyId: true } } }, take: BATCH })) {
    const result = await prisma.userDocument.deleteMany({ where: { id: row.id, ...expired } });
    if (result.count) { processed++; if (row.user.agencyId) await audit(row.user.agencyId, "UserDocument", row.id); }
  }
  for (const row of await prisma.notification.findMany({ where: expired, select: { id: true, agencyId: true }, take: BATCH })) {
    const result = await prisma.notification.deleteMany({ where: { id: row.id, ...expired } });
    if (result.count) { processed++; await audit(row.agencyId, "Notification", row.id); }
  }
  for (const row of await prisma.tripDraft.findMany({ where: expired, select: { id: true, agencyId: true }, take: BATCH })) {
    const result = await prisma.tripDraft.deleteMany({ where: { id: row.id, ...expired } });
    if (result.count) { processed++; await audit(row.agencyId, "TripDraft", row.id); }
  }
  for (const row of await prisma.role.findMany({ where: { ...expired, isSystem: false }, select: { id: true, agencyId: true }, take: BATCH })) {
    try {
      const result = await prisma.role.deleteMany({ where: { id: row.id, ...expired, users: { none: {} }, invitations: { none: {} } } });
      if (result.count) { processed++; if (row.agencyId) await audit(row.agencyId, "Role", row.id); continue; }
    } catch (error) { if (!isReferenceConflict(error)) throw error; }
    const result = await prisma.role.updateMany({ where: { id: row.id, ...expired },
      data: { code: `purged-${row.id}`, name: "Deleted role", purgedAt: now } });
    if (result.count) { processed++; if (row.agencyId) await audit(row.agencyId, "Role", row.id); }
  }
  for (const row of await prisma.trip.findMany({ where: expired, select: { id: true, agencyId: true }, take: BATCH })) {
    try {
      const result = await prisma.trip.deleteMany({ where: { id: row.id, ...expired, bookings: { none: {} }, interestedCustomers: { none: {} } } });
      if (result.count) { processed++; await audit(row.agencyId, "Trip", row.id); continue; }
    } catch (error) { if (!isReferenceConflict(error)) throw error; }
    const result = await prisma.trip.updateMany({ where: { id: row.id, ...expired },
      data: { tripCode: `purged-${row.id}`, purgedAt: now } });
    if (result.count) { processed++; await audit(row.agencyId, "Trip", row.id); }
  }
  for (const row of await prisma.stop.findMany({ where: expired, select: { id: true, route: { select: { agencyId: true } } }, take: BATCH })) {
    try {
      const result = await prisma.stop.deleteMany({ where: { id: row.id, ...expired, boardingBookings: { none: {} }, dropOffBookings: { none: {} } } });
      if (result.count) { processed++; await audit(row.route.agencyId, "Stop", row.id); continue; }
    } catch (error) { if (!isReferenceConflict(error)) throw error; }
    const result = await prisma.stop.updateMany({ where: { id: row.id, ...expired },
      data: { name: "Deleted stop", address: null, city: null, latitude: null, longitude: null, purgedAt: now } });
    if (result.count) { processed++; await audit(row.route.agencyId, "Stop", row.id); }
  }
  for (const row of await prisma.bus.findMany({ where: expired, select: { id: true, agencyId: true }, take: BATCH })) {
    try {
      const result = await prisma.bus.deleteMany({ where: { id: row.id, ...expired, trips: { none: {} } } });
      if (result.count) { processed++; await audit(row.agencyId, "Bus", row.id); continue; }
    } catch (error) { if (!isReferenceConflict(error)) throw error; }
    const result = await prisma.bus.updateMany({ where: { id: row.id, ...expired }, data: {
      busNumber: `purged-${row.id}`, registrationNumber: null, operatorName: null, make: null,
      model: null, color: null, description: null, amenities: [], photos: [], purgedAt: now,
    } });
    if (result.count) { processed++; await audit(row.agencyId, "Bus", row.id); }
  }
  for (const row of await prisma.driver.findMany({ where: expired, select: { id: true, agencyId: true }, take: BATCH })) {
    try {
      const result = await prisma.driver.deleteMany({ where: { id: row.id, ...expired, trips: { none: {} } } });
      if (result.count) { processed++; await audit(row.agencyId, "Driver", row.id); continue; }
    } catch (error) { if (!isReferenceConflict(error)) throw error; }
    const result = await prisma.driver.updateMany({ where: { id: row.id, ...expired }, data: {
      firstName: "Deleted", lastName: "driver", phone: "REDACTED", email: null,
      licenseNumber: `purged-${row.id}`, licenseExpiryDate: null, purgedAt: now,
    } });
    if (result.count) { processed++; await audit(row.agencyId, "Driver", row.id); }
  }
  for (const row of await prisma.route.findMany({ where: expired, select: { id: true, agencyId: true }, take: BATCH })) {
    try {
      const result = await prisma.route.deleteMany({ where: { id: row.id, ...expired, trips: { none: {} }, stops: { none: {} } } });
      if (result.count) { processed++; await audit(row.agencyId, "Route", row.id); continue; }
    } catch (error) { if (!isReferenceConflict(error)) throw error; }
    const result = await prisma.route.updateMany({ where: { id: row.id, ...expired }, data: {
      name: "Deleted route", code: `purged-${row.id}`, source: "Deleted", destination: "Deleted",
      description: null, purgedAt: now,
    } });
    if (result.count) { processed++; await audit(row.agencyId, "Route", row.id); }
  }
  for (const row of await prisma.operator.findMany({ where: expired, select: { id: true, agencyId: true }, take: BATCH })) {
    try {
      const result = await prisma.operator.deleteMany({ where: { id: row.id, ...expired, buses: { none: {} } } });
      if (result.count) { processed++; await audit(row.agencyId, "Operator", row.id); continue; }
    } catch (error) { if (!isReferenceConflict(error)) throw error; }
    const result = await prisma.operator.updateMany({ where: { id: row.id, ...expired }, data: {
      name: `Deleted operator ${row.id}`, contactPhone: null, email: null, address: null, gstin: null, purgedAt: now,
    } });
    if (result.count) { processed++; await audit(row.agencyId, "Operator", row.id); }
  }
  for (const row of await prisma.user.findMany({ where: expired, select: { id: true, agencyId: true }, take: BATCH })) {
    const result = await prisma.$transaction(async (tx) => {
      const changed = await tx.user.updateMany({ where: { id: row.id, ...expired }, data: {
        email: `purged-${row.id}@invalid.local`, passwordHash: "PURGED", firstName: "Deleted",
        lastName: "user", phone: null, status: "INACTIVE", purgedAt: now,
      } });
      if (changed.count) await tx.userPersonalDetails.updateMany({ where: { userId: row.id }, data: {
        dateOfBirth: null, gender: null, jobTitle: null, address: null, city: null,
        state: null, country: null, emergencyContactName: null, emergencyContactPhone: null,
      } });
      return changed;
    });
    if (result.count) { processed++; if (row.agencyId) await audit(row.agencyId, "User", row.id); }
  }
  for (const row of await prisma.branch.findMany({ where: expired, select: { id: true, agencyId: true }, take: BATCH })) {
    const result = await prisma.branch.updateMany({ where: { id: row.id, ...expired }, data: {
      name: "Deleted branch", code: `purged-${row.id}`, email: null, phone: null,
      address: null, city: null, state: null, country: null, status: "INACTIVE", purgedAt: now,
    } });
    if (result.count) { processed++; await audit(row.agencyId, "Branch", row.id); }
  }
  for (const row of await prisma.agency.findMany({ where: expired, select: { id: true }, take: BATCH })) {
    const result = await prisma.agency.updateMany({ where: { id: row.id, ...expired }, data: {
      name: "Deleted agency", slug: `purged-${row.id}`, email: null, phone: null,
      address: null, city: null, state: null, country: null, logoUrl: null,
      signatureUrl: null, gstNumber: null, websiteUrl: null, facebookUrl: null,
      instagramUrl: null, xUrl: null, linkedinUrl: null, status: "INACTIVE", purgedAt: now,
    } });
    if (result.count) { processed++; await audit(row.id, "Agency", row.id); }
  }
  return processed;
}

export function startSoftDeletePurge() {
  if (timer) return timer;
  const run = () => {
    if (running) return;
    running = true;
    void (async () => {
      for (let batch = 0; batch < 100; batch++) {
        if ((await purgeExpiredSoftDeletes()) === 0) break;
      }
    })().catch((error) => console.error("Soft delete purge failed", error))
      .finally(() => { running = false; });
  };
  run();
  timer = setInterval(run, RUN_INTERVAL_MS);
  timer.unref?.();
  return timer;
}
