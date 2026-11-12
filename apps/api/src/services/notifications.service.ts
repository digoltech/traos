import { Prisma } from "@prisma/client";
import { standardRolePermissions } from "@traos/shared/team-access";
import { prisma } from "../config/prisma.js";
import { environment } from "../config/env.js";
import type { AuthContext } from "../types/auth.js";
import {
  allowedCategories,
  channelEnabled,
  normalizePreferences,
  safeNotificationPath,
  type Category,
} from "./notification-policy.js";
import type { NotificationEvent } from "./notification-events.js";
import { sendEmail } from "./email.service.js";
import { emailButton, emailLayout, escapeHtml } from "./email-templates.js";
import { pushConfigured, sendBrowserPush } from "./push.service.js";

const userInclude = {
  role: { include: { permissions: { include: { permission: true } } } },
  agency: { select: { status: true, deletedAt: true } },
  branch: { select: { status: true, deletedAt: true } },
  notificationPreference: true,
} as const;
type Recipient = Prisma.UserGetPayload<{ include: typeof userInclude }>;
function recipientContext(user: Recipient): AuthContext {
  return {
    userId: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role.code,
    roleScope: user.role.scope,
    agencyId: user.agencyId,
    branchId: user.branchId,
    permissions: [
      ...(standardRolePermissions[user.role.code] ??
        user.role.permissions.map(({ permission }) => permission.code)),
    ],
  };
}
export function recipientCanReceive(
  context: AuthContext,
  category: Category,
  agencyId: string,
  branchId?: string | null,
) {
  if (
    context.agencyId !== agencyId ||
    !allowedCategories(context).includes(category)
  )
    return false;
  if (["trial", "subscriptionChanges", "payments"].includes(category))
    return context.role === "AGENCY_ADMIN";
  const branchScoped =
    ["AGENT", "BRANCH_ADMIN"].includes(context.role) ||
    (context.role !== "AGENCY_ADMIN" && context.roleScope === "BRANCH");
  return (
    (!branchScoped || Boolean(branchId && context.branchId === branchId)) &&
    context.permissions.includes(
      category === "cancellationRequests" ? "finance:cancel" : "booking:read",
    )
  );
}
function active(user: Recipient) {
  return (
    user.status === "ACTIVE" &&
    !user.deletedAt && !user.role.deletedAt && !user.agency?.deletedAt && !user.branch?.deletedAt &&
    user.emailVerifiedAt !== null &&
    user.agency?.status !== "INACTIVE" &&
    user.branch?.status !== "INACTIVE"
  );
}

type NoticeInput = {
  key: string;
  agencyId: string;
  userId: string;
  branchId?: string | null;
  bookingId?: string;
  category: Category;
  subject: string;
  message: string;
  targetPath: string;
  essential?: boolean;
  emailKey?: string;
};
export async function queueDelivery(
  tx: Prisma.TransactionClient,
  input: Prisma.NotificationDeliveryUncheckedCreateInput,
) {
  const delivery = await tx.notificationDelivery.upsert({
    where: { key: input.key },
    create: input,
    update: {},
  });
  await tx.billingJob.upsert({
    where: { key: `delivery:${input.key}` },
    update: {},
    create: {
      key: `delivery:${input.key}`,
      kind: "NOTIFICATION_DELIVERY",
      payload: { deliveryId: delivery.id },
    },
  });
  return delivery;
}
export async function queueUserNotice(
  tx: Prisma.TransactionClient,
  input: NoticeInput,
) {
  const user = await tx.user.findUnique({
    where: { id: input.userId },
    include: userInclude,
  });
  if (
    !user ||
    !active(user) ||
    !recipientCanReceive(
      recipientContext(user),
      input.category,
      input.agencyId,
      input.branchId,
    )
  )
    return;
  const preferences = normalizePreferences(
    user.notificationPreference as unknown as Parameters<
      typeof normalizePreferences
    >[0],
  );
  const targetPath = safeNotificationPath(input.targetPath);
  const notification = await tx.notification.upsert({
    where: { eventKey: `${input.key}:${user.id}` },
    update: {},
    create: {
      eventKey: `${input.key}:${user.id}`,
      agencyId: input.agencyId,
      userId: user.id,
      branchId: input.branchId,
      bookingId: input.bookingId,
      category: input.category,
      subject: input.subject,
      message: input.message,
      targetPath,
      visibleInApp: preferences.inApp,
      channel: "IN_APP",
      status: "SENT",
      recipient: user.email,
      sentAt: new Date(),
    },
  });
  const base = {
    notificationId: notification.id,
    agencyId: input.agencyId,
    userId: user.id,
    branchId: input.branchId,
    bookingId: input.bookingId,
    category: input.category,
    subject: input.subject,
    message: input.message,
    targetPath,
    essential: input.essential ?? false,
  };
  if (channelEnabled(preferences, input.category, "EMAIL", input.essential))
    await queueDelivery(tx, {
      ...base,
      key: input.emailKey ?? `${input.key}:${user.id}:email`,
      channel: "EMAIL",
      recipient: user.email,
    });
  if (pushConfigured() && channelEnabled(preferences, input.category, "PUSH")) {
    const subscriptions = await tx.browserPushSubscription.findMany({
      where: {
        userId: user.id,
        session: { revokedAt: null, expiresAt: { gt: new Date() } },
      },
    });
    for (const device of subscriptions)
      await queueDelivery(tx, {
        ...base,
        key: `${input.key}:${user.id}:push:${device.id}`,
        channel: "PUSH",
        recipient: user.id,
        pushId: device.id,
      });
  }
}

export async function dispatchNotificationEvent(
  key: string,
  event: NotificationEvent,
) {
  await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: event.bookingId },
    });
    if (!booking || booking.agencyId !== event.agencyId) return;
    if (event.type === "BOOKING_CONFIRMED" && booking.status !== "CONFIRMED")
      return;
    const request =
      event.type !== "BOOKING_CONFIRMED"
        ? await tx.cancellationRequest.findUnique({
            where: { bookingId: booking.id },
          })
        : null;
    let userIds: string[];
    let category: Category;
    let subject: string;
    let message: string;
    if (event.type === "CANCELLATION_REQUESTED") {
      if (
        request?.status !== "PENDING" ||
        request.id !== event.requestId ||
        (event.requesterId && request.requestedBy !== event.requesterId)
      )
        return;
      const managers = await tx.user.findMany({
        where: { agencyId: booking.agencyId, status: "ACTIVE" },
        include: userInclude,
      });
      userIds = managers
        .filter((user) =>
          recipientCanReceive(
            recipientContext(user),
            "cancellationRequests",
            booking.agencyId,
            booking.branchId,
          ),
        )
        .map((user) => user.id);
      category = "cancellationRequests";
      subject = "Cancellation request needs your review";
      message = `A cancellation was requested for booking ${booking.pnr}. Open the booking to review it.`;
    } else {
      userIds = [
        ...new Set([
          booking.bookedById,
          ...(event.requesterId && event.type !== "BOOKING_CONFIRMED"
            ? [event.requesterId]
            : []),
        ]),
      ];
      category =
        event.type === "BOOKING_CONFIRMED" ? "bookings" : "cancellationResults";
      subject =
        event.type === "BOOKING_CONFIRMED"
          ? "Booking confirmed"
          : event.type === "CANCELLATION_REJECTED"
            ? "Cancellation request declined"
            : "Booking cancellation confirmed";
      message = `${subject} for ${booking.pnr}.${event.type === "BOOKING_CANCELLED" ? " Open the booking for refund records; a refund record does not initiate a transfer." : ""}`;
    }
    for (const userId of userIds)
      await queueUserNotice(tx, {
        key,
        agencyId: booking.agencyId,
        branchId: booking.branchId,
        bookingId: booking.id,
        userId,
        category,
        subject,
        message,
        targetPath: `/dashboard/bookings/${encodeURIComponent(booking.pnr)}`,
      });
  });
}

export async function dispatchBillingNotice(
  job: { id: string; key: string },
  payload: Record<string, string>,
) {
  const category: Category = job.key.startsWith("mail:trial")
    ? "trial"
    : job.key.startsWith("mail:change:")
      ? "subscriptionChanges"
      : "payments";
  await prisma.$transaction(async (tx) => {
    const owners = await tx.user.findMany({
      where: {
        agencyId: payload.agencyId,
        role: { code: "AGENCY_ADMIN" },
        status: "ACTIVE",
      },
      select: { id: true },
    });
    for (const user of owners) {
      // Preserve legacy queue keys when old jobs are retried; provider deduplication is unavailable.
      const account = await tx.user.findUnique({
        where: { id: user.id },
        select: { email: true },
      });
      if (!account) continue;
      await queueUserNotice(tx, {
        key: job.key,
        agencyId: payload.agencyId,
        userId: user.id,
        category,
        subject: payload.subject,
        message: payload.message,
        targetPath: "/billing",
        essential: category === "payments",
        emailKey: `${job.id}:${account.email}`,
      });
    }
  });
}

export async function deliverNotification(deliveryId: string) {
  const delivery = await prisma.notificationDelivery.findUniqueOrThrow({
    where: { id: deliveryId },
  });
  if (delivery.status !== "PENDING") return;
  if (delivery.userId) {
    const user = await prisma.user.findUnique({
      where: { id: delivery.userId },
      include: userInclude,
    });
    if (
      !user ||
      !active(user) ||
      !recipientCanReceive(
        recipientContext(user),
        delivery.category as Category,
        delivery.agencyId,
        delivery.branchId,
      ) ||
      !channelEnabled(
        normalizePreferences(
          user.notificationPreference as unknown as Parameters<
            typeof normalizePreferences
          >[0],
        ),
        delivery.category as Category,
        delivery.channel as "EMAIL" | "PUSH",
        delivery.essential,
      )
    ) {
      await prisma.notificationDelivery.update({
        where: { id: deliveryId },
        data: { status: "SKIPPED" },
      });
      return;
    }
    if (delivery.channel === "EMAIL" && user.email !== delivery.recipient) {
      await prisma.notificationDelivery.update({
        where: { id: deliveryId },
        data: { status: "SKIPPED" },
      });
      return;
    }
  } else if (delivery.bookingId) {
    // Passenger messages remain transactional, but a stale ticket must not be sent after cancellation.
    const booking = await prisma.booking.findUnique({
      where: { id: delivery.bookingId },
    });
    if (
      !booking ||
      booking.agencyId !== delivery.agencyId ||
      (delivery.category === "passengerBooking" &&
        booking.status !== "CONFIRMED")
    ) {
      await prisma.notificationDelivery.update({
        where: { id: deliveryId },
        data: { status: "SKIPPED" },
      });
      return;
    }
  }
  await prisma.notificationDelivery.update({
    where: { id: deliveryId },
    data: { attempts: { increment: 1 } },
  });
  try {
    if (delivery.channel === "EMAIL") {
      const result = await sendEmail({
        to: delivery.recipient,
        subject: delivery.subject,
        text: delivery.userId
          ? `${delivery.message}\n${environment.WEB_URL}${safeNotificationPath(delivery.targetPath)}`
          : delivery.message,
        html:
          delivery.html ??
          emailLayout(
            delivery.subject,
            `<p>${escapeHtml(delivery.message)}</p>${emailButton("View update", `${environment.WEB_URL}${safeNotificationPath(delivery.targetPath)}`)}`,
          ),
        idempotencyKey: delivery.key,
      });
      if (result?.accepted === false) {
        await prisma.notificationDelivery.update({
          where: { id: deliveryId },
          data: {
            status: "SIMULATED",
            lastError: "Development email logged; no email provider configured",
          },
        });
        return;
      }
    } else {
      const device = delivery.pushId
        ? await prisma.browserPushSubscription.findFirst({
            where: {
              id: delivery.pushId,
              userId: delivery.userId!,
              session: { revokedAt: null, expiresAt: { gt: new Date() } },
            },
          })
        : null;
      if (!device) {
        await prisma.notificationDelivery.update({
          where: { id: deliveryId },
          data: { status: "SKIPPED" },
        });
        return;
      }
      await sendBrowserPush(device, {
        title: "Traos by DigolTech",
        body: "You have a new workspace update. Open Traos to view it.",
        path: safeNotificationPath(delivery.targetPath),
        tag: delivery.notificationId ?? delivery.id,
      });
    }
    await prisma.notificationDelivery.update({
      where: { id: deliveryId },
      data: { status: "ACCEPTED", acceptedAt: new Date(), lastError: null },
    });
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    const expired =
      delivery.channel === "PUSH" && (status === 404 || status === 410);
    if (expired && delivery.pushId)
      await prisma.browserPushSubscription.deleteMany({
        where: { id: delivery.pushId },
      });
    const exhausted = delivery.attempts + 1 >= 8;
    await prisma.notificationDelivery.update({
      where: { id: deliveryId },
      data: {
        status: expired ? "EXPIRED" : exhausted ? "FAILED" : "PENDING",
        lastError: status
          ? `Provider HTTP ${status}`
          : "Provider delivery failed",
      },
    });
    if (!expired && !exhausted)
      throw new Error("Notification delivery will be retried", {
        cause: error,
      });
  }
}
