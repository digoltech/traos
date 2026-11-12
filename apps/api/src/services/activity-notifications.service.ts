import { prisma } from "../config/prisma.js";

export async function notifyAgencyActivity(input: {
  agencyId: string;
  branchId?: string | null;
  entityType: "bus" | "trip" | "tour" | "customer";
  entityId: string;
  label: string;
  path: string;
}) {
  try {
    const users = await prisma.user.findMany({
      where: {
        agencyId: input.agencyId,
        status: "ACTIVE",
        deletedAt: null,
        ...(input.branchId ? { OR: [{ branchId: input.branchId }, { branchId: null }, { role: { name: "AGENCY_ADMIN" } }] } : {}),
      },
      select: { id: true, email: true, notificationPreference: { select: { inApp: true } } },
    });
    const entity = input.entityType === "tour" ? "tour package" : input.entityType;
    const subject = `New ${entity} added`;
    const message = `${input.label} was added to your workspace.`;
    const rows = users.filter((user) => user.notificationPreference?.inApp !== false).map((user) => ({
      agencyId: input.agencyId,
      branchId: input.branchId ?? null,
      userId: user.id,
      channel: "IN_APP" as const,
      status: "SENT" as const,
      recipient: user.email,
      subject,
      message,
      eventKey: `activity:${input.entityType}:${input.entityId}:${user.id}`,
      category: null,
      targetPath: input.path,
      visibleInApp: true,
      sentAt: new Date(),
    }));
    if (rows.length) await prisma.notification.createMany({ data: rows, skipDuplicates: true });
  } catch (error) {
    if (process.env.NODE_ENV !== "test") console.warn("Unable to create activity notifications", error);
  }
}
