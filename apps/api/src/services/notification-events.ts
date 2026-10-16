import type { Prisma } from "@prisma/client";

export type NotificationEvent = {
  type:
    | "BOOKING_CONFIRMED"
    | "BOOKING_CANCELLED"
    | "CANCELLATION_REQUESTED"
    | "CANCELLATION_REJECTED";
  agencyId: string;
  bookingId: string;
  requestId?: string;
  requesterId?: string;
};
export async function queueNotificationEvent(
  tx: Prisma.TransactionClient,
  key: string,
  event: NotificationEvent,
) {
  await tx.billingJob.upsert({
    where: { key: `notice-event:${key}` },
    update: {},
    create: {
      key: `notice-event:${key}`,
      kind: "NOTIFICATION_EVENT",
      payload: event,
    },
  });
}
