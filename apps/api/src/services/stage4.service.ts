import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { FinanceMethod } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import { actorAndBranchNames } from "./record-attribution.service.js";
import { environment } from "../config/env.js";
import type { AuthContext } from "../types/auth.js";
import {
  canAccessTenant,
  isBranchScoped,
} from "../middleware/tenant-policy.js";
import { createTicketDocument } from "@traos/shared/ticket";
import {
  buildBookingEmail,
  emailLayout,
  escapeHtml,
} from "./email-templates.js";
import { sendEmail } from "./email.service.js";
import { decodeDocumentImage } from "./user-documents.service.js";
import { deletionData, restoreData, visibilityWhere, type Visibility } from "./soft-delete.service.js";
import { queueDelivery } from "./notifications.service.js";
import { queueNotificationEvent } from "./notification-events.js";
import {
  allowedCategories,
  normalizePreferences,
} from "./notification-policy.js";
import type { NotificationPreferences } from "@traos/shared";
import { cancelBooking } from "./finance.service.js";

type Err = Error & { statusCode?: number; code?: string };
function fail(statusCode: number, code: string, message: string): never {
  const error = new Error(message) as Err;
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}
const agencyScope = (context: AuthContext) =>
  context.role === "SUPER_ADMIN"
    ? {}
    : { agencyId: context.agencyId ?? "__missing__" };

export async function audit(
  context: AuthContext,
  agencyId: string,
  action: string,
  entityType: string,
  entityId?: string,
  details: Prisma.InputJsonValue = {},
) {
  await prisma.auditLog.create({
    data: {
      agencyId,
      actorId: context.userId,
      branchId:
        details &&
        typeof details === "object" &&
        !Array.isArray(details) &&
        "branchId" in details &&
        typeof details.branchId === "string"
          ? details.branchId
          : undefined,
      action,
      entityType,
      entityId,
      details,
    },
  });
}

export async function postProviderMessage(
  endpoint: string,
  token: string,
  channel: "SMS" | "WHATSAPP",
  to: string,
  subject: string,
  message: string,
  request: (input: string, init: RequestInit) => Promise<Response> = (
    input,
    init,
  ) => fetch(input, init),
) {
  const response = await request(endpoint, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      to,
      subject,
      message,
      channel: channel.toLowerCase(),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok)
    throw new Error(`${channel} provider returned HTTP ${response.status}`);
}

async function deliver(
  channel: "EMAIL" | "SMS" | "WHATSAPP",
  to: string,
  subject: string,
  message: string,
  emailHtml?: string,
) {
  if (channel === "EMAIL") {
    await sendEmail({
      to,
      subject,
      text: message,
      html:
        emailHtml ??
        emailLayout(
          subject,
          `<p>${escapeHtml(message).replaceAll("\n", "<br>")}</p>`,
        ),
    });
    return;
  }
  const endpoint =
    channel === "SMS"
      ? environment.SMS_PROVIDER_URL
      : environment.WHATSAPP_PROVIDER_URL;
  const token =
    channel === "SMS"
      ? environment.SMS_PROVIDER_TOKEN
      : environment.WHATSAPP_PROVIDER_TOKEN;
  if (!endpoint || !token)
    throw new Error(`${channel} provider is not configured`);
  await postProviderMessage(endpoint, token, channel, to, subject, message);
}

export async function sendBookingNotifications(
  bookingId: string,
  event: "BOOKING_CONFIRMED" | "CANCELLATION_APPROVED",
) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      passengers: true,
      boardingStop: true,
      dropOffStop: true,
      payments: { select: { amount: true } },
      refunds: { select: { amount: true } },
      agency: {
        select: {
          name: true,
          email: true,
          phone: true,
          address: true,
          city: true,
          state: true,
          logoUrl: true,
          brandColor: true,
        },
      },
      trip: {
        include: {
          route: true,
          bus: true,
          itinerary: { orderBy: { sequence: "asc" } },
        },
      },
    },
  });
  if (!booking) return;
  const email = buildBookingEmail(createTicketDocument(booking));
  const text = email.text;
  const smsText =
    event === "BOOKING_CONFIRMED"
      ? `Booking ${booking.pnr} confirmed for ${booking.trip.route.source} to ${booking.trip.route.destination}. Booking total: ${booking.currency} ${booking.totalAmount}.`
      : `Booking ${booking.pnr} has been cancelled. Contact your agency regarding the refund due.`;
  const user = await prisma.user.findUnique({
    where: { id: booking.bookedById },
    include: { notificationPreference: true },
  });
  const preferences = user?.notificationPreference ?? {
    inApp: true,
    email: true,
    sms: false,
    whatsapp: false,
  };
  const tasks: Promise<unknown>[] = [];
  const sentRecipients = new Set<string>();
  for (const passenger of booking.passengers) {
    const channels: Array<
      ["EMAIL" | "SMS" | "WHATSAPP", string | null, boolean]
    > = [
      ["EMAIL", passenger.email, true],
      ["SMS", passenger.phone, preferences.sms],
      ["WHATSAPP", passenger.phone, preferences.whatsapp],
    ];
    for (const [channel, to, enabled] of channels) {
      if (!to || !enabled) continue;
      const recipientKey = `${channel}:${channel === "EMAIL" ? to.trim().toLowerCase() : to.trim()}`;
      if (sentRecipients.has(recipientKey)) continue;
      sentRecipients.add(recipientKey);
      const channelText = channel === "SMS" ? smsText : text;
      if (channel === "EMAIL") {
        await prisma.$transaction((tx) =>
          queueDelivery(tx, {
            key: `passenger:${event}:${bookingId}:${recipientKey}`,
            agencyId: booking.agencyId,
            bookingId,
            category:
              event === "BOOKING_CONFIRMED"
                ? "passengerBooking"
                : "passengerCancellation",
            channel: "EMAIL",
            essential: true,
            recipient: to.trim().toLowerCase(),
            subject: email.subject,
            message: text,
            html: email.html,
            targetPath: "/dashboard/notifications",
          }),
        );
        continue;
      }
      tasks.push(
        (async () => {
          const record = await prisma.notification.create({
            data: {
              agencyId: booking.agencyId,
              bookingId,
              channel,
              recipient: to,
              subject: event,
              message: channelText,
            },
          });
          try {
            await deliver(channel, to, email.subject, channelText, email.html);
            await prisma.notification.update({
              where: { id: record.id },
              data: { status: "SENT", sentAt: new Date() },
            });
          } catch (error) {
            await prisma.notification.update({
              where: { id: record.id },
              data: {
                status: "FAILED",
                error:
                  error instanceof Error
                    ? error.message.slice(0, 500)
                    : "Delivery failed",
              },
            });
          }
        })(),
      );
    }
  }
  await Promise.all(tasks);
}

export async function getPreferences(context: AuthContext) {
  const value = await prisma.notificationPreference.upsert({
    where: { userId: context.userId },
    create: { userId: context.userId },
    update: {},
  });
  return normalizePreferences(value as unknown as NotificationPreferences);
}
export async function updatePreferences(
  context: AuthContext,
  input: NotificationPreferences,
) {
  const existing = await getPreferences(context);
  const allowed = allowedCategories(context);
  const categories = { ...existing.categories };
  for (const [key, value] of Object.entries(input.categories ?? {})) {
    if (!allowed.includes(key as (typeof allowed)[number]))
      fail(
        403,
        "FORBIDDEN",
        "This notification category is not available for your role",
      );
    categories[key as keyof typeof categories] = value;
  }
  const { categories: _unused, ...masters } = input;
  void _unused;
  const value = await prisma.notificationPreference.upsert({
    where: { userId: context.userId },
    create: { userId: context.userId, ...masters, categories },
    update: { ...masters, categories },
  });
  return normalizePreferences(value as unknown as NotificationPreferences);
}
export function notificationScope(
  context: AuthContext,
  visibility: Visibility = "active",
): Prisma.NotificationWhereInput {
  return {
    agencyId: context.agencyId ?? "__missing__",
    visibleInApp: true,
    ...visibilityWhere(visibility),
    OR: [
      { userId: context.userId },
      ...(context.role === "AGENCY_ADMIN"
        ? [{ channel: "IN_APP" as const, userId: null }]
        : []),
    ],
    AND: [
      {
        OR: [
          { category: null },
          { category: { in: allowedCategories(context) } },
        ],
      },
      ...(isBranchScoped(context)
        ? [
            {
              OR: [
                { branchId: context.branchId ?? "__missing__" },
                {
                  branchId: null,
                  booking: { branchId: context.branchId ?? "__missing__" },
                },
              ],
            },
          ]
        : []),
    ],
  };
}
export async function listNotifications(
  context: AuthContext,
  query: { cursor?: string; search?: string; read?: "all" | "read" | "unread"; category?: string; visibility?: Visibility } = {},
) {
  const scope = notificationScope(context, query.visibility);
  const search = query.search?.trim();
  const where: Prisma.NotificationWhereInput = {
    AND: [
      scope,
      ...(search ? [{ OR: [
        { subject: { contains: search, mode: "insensitive" as const } },
        { message: { contains: search, mode: "insensitive" as const } },
        { booking: { pnr: { contains: search, mode: "insensitive" as const } } },
      ] }] : []),
      ...(query.read === "read" ? [{ userId: context.userId, channel: "IN_APP" as const, readAt: { not: null } }] : []),
      ...(query.read === "unread" ? [{ userId: context.userId, channel: "IN_APP" as const, readAt: null }] : []),
      ...(query.category ? [{ category: query.category === "general" ? null : query.category }] : []),
    ],
  };
  const [rows, unreadCount, totalCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { booking: { select: { pnr: true } } },
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      take: 51,
    }),
    prisma.notification.count({
      where: {
        AND: [notificationScope(context), {
        userId: context.userId,
        channel: "IN_APP",
        readAt: null,
        }],
      },
    }),
    prisma.notification.count({ where }),
  ]);
  return {
    items: rows.slice(0, 50),
    nextCursor: rows.length > 50 ? rows[49].id : null,
    unreadCount,
    totalCount,
  };
}
export async function markAllNotificationsRead(context: AuthContext) {
  const result = await prisma.notification.updateMany({
    where: {
      ...notificationScope(context),
      userId: context.userId,
      channel: "IN_APP",
      readAt: null,
    },
    data: { readAt: new Date() },
  });
  return { count: result.count };
}
export async function markNotificationRead(context: AuthContext, id: string) {
  const item = await prisma.notification.findFirst({
    where: {
      ...notificationScope(context),
      id,
      userId: context.userId,
      channel: "IN_APP",
    },
  });
  if (!item) fail(404, "NOT_FOUND", "Notification not found");
  return prisma.notification.update({
    where: { id },
    data: { readAt: new Date() },
  });
}
export async function updateNotificationState(
  context: AuthContext,
  id: string,
  action: "unread" | "delete",
) {
  const item = await prisma.notification.findFirst({
    where: {
      ...notificationScope(context),
      id,
      userId: context.userId,
      channel: "IN_APP",
    },
  });
  if (!item) fail(404, "NOT_FOUND", "Notification not found");
  if (action === "delete")
    return prisma.notification.update({
      where: { id },
      data: { ...deletionData(), readAt: new Date() },
    });
  return prisma.notification.update({ where: { id }, data: { readAt: null } });
}
export async function restoreNotification(context: AuthContext, id: string) {
  const item = await prisma.notification.findFirst({ where: {
    ...notificationScope(context, "deleted"), id, userId: context.userId,
    channel: "IN_APP", purgeAt: { gt: new Date() },
  } });
  if (!item) fail(404, "NOT_FOUND", "Deleted notification is unavailable");
  return prisma.$transaction(async (tx) => {
    const restored = await tx.notification.update({ where: { id }, data: restoreData() });
    await tx.auditLog.create({ data: { agencyId: item.agencyId, actorId: context.userId,
      action: "NOTIFICATION_RESTORED", entityType: "Notification", entityId: id } });
    return restored;
  });
}

async function loadBooking(context: AuthContext, id: string) {
  const booking = await prisma.booking.findUnique({ where: { id } });
  if (!booking) fail(404, "NOT_FOUND", "Booking not found");
  if (!canAccessTenant(context, booking.agencyId, booking.branchId))
    fail(403, "FORBIDDEN", "You do not have access to this booking");
  return booking;
}
export async function requestCancellation(
  context: AuthContext,
  bookingId: string,
  reason?: string,
) {
  const booking = await loadBooking(context, bookingId);
  if (booking.status !== "CONFIRMED")
    fail(409, "BOOKING_CLOSED", "Only confirmed bookings can be cancelled");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Booking" WHERE id = ${bookingId} FOR UPDATE`;
    const currentBooking = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
    });
    if (currentBooking.status !== "CONFIRMED")
      fail(409, "BOOKING_CLOSED", "Only confirmed bookings can be cancelled");
    const previous = await tx.cancellationRequest.findUnique({
      where: { bookingId },
    });
    if (previous?.status === "PENDING")
      fail(409, "REQUEST_PENDING", "A cancellation request is already pending");
    const request = await tx.cancellationRequest.upsert({
      where: { bookingId },
      create: {
        agencyId: booking.agencyId,
        bookingId,
        requestedBy: context.userId,
        reason: reason?.trim() || null,
      },
      update: {
        requestedBy: context.userId,
        reason: reason?.trim() || null,
        status: "PENDING",
        reviewedBy: null,
        reviewNote: null,
        reviewedAt: null,
      },
    });
    await tx.auditLog.create({
      data: {
        agencyId: booking.agencyId,
        branchId: booking.branchId,
        actorId: context.userId,
        action: "CANCELLATION_REQUESTED",
        entityType: "Booking",
        entityId: bookingId,
        details: { requestId: request.id },
      },
    });
    await queueNotificationEvent(
      tx,
      `cancellation-request:${request.id}:${randomUUID()}`,
      {
        type: "CANCELLATION_REQUESTED",
        agencyId: booking.agencyId,
        bookingId,
        requestId: request.id,
        requesterId: context.userId,
      },
    );
    return request;
  });
}
export async function listCancellationRequests(context: AuthContext) {
  const requests = await prisma.cancellationRequest.findMany({
    where: {
      ...agencyScope(context),
      ...(isBranchScoped(context)
        ? { booking: { branchId: context.branchId ?? "__missing__" } }
        : {}),
      status: "PENDING",
    },
    include: {
      booking: {
        include: { passengers: true, trip: { include: { route: true } } },
      },
    },
    orderBy: { createdAt: "asc" },
  });
  const names = await actorAndBranchNames(
    requests.flatMap((request) => [request.requestedBy, request.booking.bookedById]),
    requests.map((request) => request.booking.branchId),
  );
  return requests.map((request) => ({
    ...request,
    branchName: names.branches.get(request.booking.branchId) ?? request.booking.branchId,
    requestedByName: names.actors.get(request.requestedBy) ?? null,
    bookedByName: names.actors.get(request.booking.bookedById) ?? null,
  }));
}
export async function reviewCancellation(
  context: AuthContext,
  id: string,
  input: {
    approve: boolean;
    note?: string;
    chargeMode?: "NONE" | "FIXED";
    chargeAmount?: number;
  },
) {
  const item = await prisma.cancellationRequest.findUnique({
    where: { id },
    include: { booking: true },
  });
  if (!item) fail(404, "NOT_FOUND", "Cancellation request not found");
  if (!canAccessTenant(context, item.agencyId, item.booking.branchId))
    fail(403, "FORBIDDEN", "You do not have access to this request");
  if (item.status !== "PENDING")
    fail(409, "REQUEST_CLOSED", "This request has already been reviewed");
  if (input.approve)
    await cancelBooking(
      context,
      item.bookingId,
      item.reason ?? undefined,
      {
        mode: input.chargeMode ?? "NONE",
        amount: input.chargeAmount,
      },
      { requestId: id, note: input.note },
    );
  else {
    await prisma.$transaction(async (tx) => {
      const reviewed = await tx.cancellationRequest.updateMany({
        where: { id, status: "PENDING" },
        data: {
          status: "REJECTED",
          reviewedBy: context.userId,
          reviewNote: input.note?.trim() || null,
          reviewedAt: new Date(),
        },
      });
      if (reviewed.count !== 1)
        fail(409, "REQUEST_CLOSED", "This request has already been reviewed");
      await queueNotificationEvent(
        tx,
        `cancellation-rejected:${id}:${randomUUID()}`,
        {
          type: "CANCELLATION_REJECTED",
          agencyId: item.agencyId,
          bookingId: item.bookingId,
          requestId: id,
          requesterId: item.requestedBy,
        },
      );
    });
  }
  const updated = await prisma.cancellationRequest.findUniqueOrThrow({
    where: { id },
  });
  try {
    await audit(
      context,
      item.agencyId,
      input.approve ? "CANCELLATION_APPROVED" : "CANCELLATION_REJECTED",
      "Booking",
      item.bookingId,
      { requestId: id, note: input.note ?? null },
    );
  } catch (error) {
    console.error("Cancellation review follow-up failed", error);
  }
  return updated;
}

export async function getAgencySettings(context: AuthContext) {
  const agencyId = context.agencyId;
  if (!agencyId) fail(400, "INVALID_REQUEST", "Select an agency first");
  const agency = await prisma.agency.findUnique({
    where: { id: agencyId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      address: true,
      city: true,
      state: true,
      country: true,
      brandColor: true,
      logoUrl: true,
      signatureUrl: true,
      gstNumber: true,
      websiteUrl: true,
      facebookUrl: true,
      instagramUrl: true,
      xUrl: true,
      linkedinUrl: true,
      currency: true,
      defaultFare: true,
    },
  });
  if (!agency) fail(404, "NOT_FOUND", "Agency not found");
  return agency;
}
export async function updateAgencySettings(
  context: AuthContext,
  input: {
    name: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    country?: string | null;
    gstNumber?: string | null;
    websiteUrl?: string | null;
    facebookUrl?: string | null;
    instagramUrl?: string | null;
    xUrl?: string | null;
    linkedinUrl?: string | null;
    logoUrl?: string | null;
    signatureUrl?: string | null;
  },
) {
  if (
    context.role !== "AGENCY_ADMIN" ||
    !context.agencyId ||
    !context.permissions.includes("agency:update")
  )
    fail(403, "FORBIDDEN", "Only agency owners can update agency settings");
  const updated = await prisma.agency.update({
    where: { id: context.agencyId },
    data: {
      name: input.name.trim(),
      email: input.email?.trim() || null,
      phone: input.phone?.trim() || null,
      address: input.address?.trim() || null,
      city: input.city?.trim() || null,
      state: input.state?.trim() || null,
      country: input.country?.trim() || null,
      gstNumber: input.gstNumber?.trim() || null,
      websiteUrl: input.websiteUrl?.trim() || null,
      facebookUrl: input.facebookUrl?.trim() || null,
      instagramUrl: input.instagramUrl?.trim() || null,
      xUrl: input.xUrl?.trim() || null,
      linkedinUrl: input.linkedinUrl?.trim() || null,
      logoUrl: input.logoUrl?.trim() || null,
      signatureUrl: input.signatureUrl?.trim() || null,
    },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      address: true,
      city: true,
      state: true,
      country: true,
      gstNumber: true,
      websiteUrl: true,
      facebookUrl: true,
      instagramUrl: true,
      xUrl: true,
      linkedinUrl: true,
      logoUrl: true,
      signatureUrl: true,
      brandColor: true,
      currency: true,
      defaultFare: true,
    },
  });
  await audit(
    context,
    context.agencyId,
    "AGENCY_SETTINGS_UPDATED",
    "Agency",
    context.agencyId,
  );
  return updated;
}
export async function uploadAgencyAsset(
  context: AuthContext,
  input: { kind: "logo" | "signature"; mimeType: string; base64: string },
) {
  if (
    context.role !== "AGENCY_ADMIN" ||
    !context.agencyId ||
    !context.permissions.includes("agency:update")
  )
    fail(403, "FORBIDDEN", "Only agency owners can upload agency images");
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_STORAGE_BUCKET } =
    environment;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !SUPABASE_STORAGE_BUCKET)
    fail(503, "NOT_CONFIGURED", "Agency image storage is not configured yet");
  const content = decodeDocumentImage(input.mimeType, input.base64);
  const objectPath = `${context.agencyId}/${input.kind}/${randomUUID()}`;
  const objectUrl = `${SUPABASE_URL.replace(/\/$/, "")}/storage/v1/object/${encodeURIComponent(SUPABASE_STORAGE_BUCKET)}/${objectPath}`;
  const response = await fetch(objectUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      "Content-Type": input.mimeType,
      "cache-control": "3600",
    },
    body: new Uint8Array(content),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    fail(
      502,
      "UPLOAD_FAILED",
      "Image upload failed. Check the storage bucket configuration",
    );
  const url = `${SUPABASE_URL.replace(/\/$/, "")}/storage/v1/object/public/${encodeURIComponent(SUPABASE_STORAGE_BUCKET)}/${objectPath}`;
  const publicResponse = await fetch(url, {
    method: "GET",
    signal: AbortSignal.timeout(10000),
  });
  await publicResponse.body?.cancel();
  if (!publicResponse.ok)
    fail(
      502,
      "BUCKET_NOT_PUBLIC",
      "The storage bucket must allow public image reads",
    );
  await audit(
    context,
    context.agencyId,
    "AGENCY_ASSET_UPLOADED",
    "Agency",
    context.agencyId,
    { kind: input.kind },
  );
  return { url };
}

export async function sendTestEmailNotification(context: AuthContext) {
  if (!environment.RELOOP_API_KEY)
    fail(503, "NOT_CONFIGURED", "Email delivery is not configured yet");
  const now = new Date();
  const cutoff = new Date(now.getTime() - 120_000);
  let reserved: boolean;
  try {
    await prisma.notificationTestCooldown.create({
      data: { userId: context.userId, sentAt: now },
    });
    reserved = true;
  } catch (cause) {
    if (
      !(cause instanceof Prisma.PrismaClientKnownRequestError) ||
      cause.code !== "P2002"
    )
      throw cause;
    const result = await prisma.notificationTestCooldown.updateMany({
      where: { userId: context.userId, sentAt: { lte: cutoff } },
      data: { sentAt: now },
    });
    reserved = result.count === 1;
  }
  if (!reserved)
    fail(
      429,
      "RATE_LIMITED",
      "Wait two minutes before sending another test email",
    );
  try {
    await sendEmail({
      to: context.email,
      subject: "Your Traos by DigolTech test notification",
      text: "Email notifications are working for your account.",
      html: emailLayout(
        "Test notification",
        "<p>Email notifications are working for your account.</p>",
      ),
    });
  } catch (error) {
    await prisma.notificationTestCooldown.deleteMany({
      where: { userId: context.userId, sentAt: now },
    });
    throw error;
  }
  return { retryAfterSeconds: 120 };
}
export async function listAuditLogs(
  context: AuthContext,
  filters: {
    from?: string;
    to?: string;
    branchId?: string;
    actorId?: string;
    action?: string;
    entityType?: string;
  } = {},
) {
  if (
    context.role !== "SUPER_ADMIN" &&
    context.role !== "BRANCH_ADMIN" &&
    (context.role === "AGENT" || !context.permissions.includes("agency:read"))
  )
    fail(403, "FORBIDDEN", "You do not have permission to view activity");
  if (
    isBranchScoped(context) &&
    filters.branchId &&
    !(context.branchIds?.length ? context.branchIds : [context.branchId ?? "__missing__"]).includes(filters.branchId)
  )
    fail(
      403,
      "FORBIDDEN",
      "You can only view activity in your assigned branch",
    );
  const entries = await prisma.auditLog.findMany({
    where: {
      ...agencyScope(context),
      ...(isBranchScoped(context)
        ? { branchId: filters.branchId ?? { in: context.branchIds?.length ? context.branchIds : [context.branchId ?? "__missing__"] } }
        : filters.branchId
          ? { branchId: filters.branchId }
          : {}),
      ...(filters.from || filters.to
        ? {
            createdAt: {
              ...(filters.from ? { gte: new Date(filters.from) } : {}),
              ...(filters.to ? { lte: new Date(filters.to) } : {}),
            },
          }
        : {}),
      ...(filters.actorId ? { actorId: filters.actorId } : {}),
      ...(filters.action
        ? { action: { contains: filters.action, mode: "insensitive" as const } }
        : {}),
      ...(filters.entityType
        ? {
            entityType: {
              equals: filters.entityType,
              mode: "insensitive" as const,
            },
          }
        : {}),
    },
    include: {
      actor: { select: { id: true, firstName: true, lastName: true } },
      agency: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  const branches = await prisma.branch.findMany({
    where: {
      ...agencyScope(context),
      id: {
        in: entries.flatMap((row) => (row.branchId ? [row.branchId] : [])),
      },
    },
    select: { id: true, name: true },
  });
  const branchById = new Map(branches.map((branch) => [branch.id, branch]));
  const rows = entries.map((row) => ({
    ...row,
    branch: row.branchId ? (branchById.get(row.branchId) ?? null) : null,
  }));
  if (context.role === "SUPER_ADMIN") return rows.slice(0, 200);
  const can = (permission: string) => context.permissions.includes(permission);
  return rows
    .filter((row) => {
      if (["SETTLEMENT_POSTED", "COMMISSION_SETTLEMENT_POSTED"].includes(row.action)) {
        const selfOnly = context.role === "AGENT" || (context.roleScope === "BRANCH" && context.role !== "BRANCH_ADMIN" && !context.permissions.includes("agent:read"));
        if (selfOnly) {
          const details = row.details && typeof row.details === "object" && !Array.isArray(row.details) ? row.details as Record<string, unknown> : {};
          return (row.action === "COMMISSION_SETTLEMENT_POSTED" ? details.agentId : details.partyId) === context.userId;
        }
        return can("finance:read");
      }
      if (
        [
          "PAYMENT_RECORDED",
          "REFUND_RECORDED",
          "FINANCE_SETTINGS_UPDATED",
          "BOOKING_CANCELLED",
        ].includes(row.action)
      )
        return can("finance:read") || can("booking:read");
      if (row.entityType === "Booking") return can("booking:read");
      if (row.entityType === "Bus") return can("bus:read");
      if (row.entityType === "Driver") return can("driver:read");
      if (["Route", "Stop", "BoardingPoint"].includes(row.entityType))
        return can("route:read") || can("stop:read");
      if (["Trip", "TripSeries"].includes(row.entityType))
        return can("trip:read");
      if (["Branch"].includes(row.entityType)) return can("branch:read");
      if (
        ["User", "UserDocument", "UserPersonalDetails"].includes(row.entityType)
      )
        return can("agent:read");
      return can("agency:read");
    })
    .slice(0, 200);
}

export async function getSubscription(context: AuthContext) {
  if (!["AGENCY_ADMIN", "SUPER_ADMIN"].includes(context.role))
    fail(403, "FORBIDDEN", "Only agency owners can access billing");
  if (!context.agencyId) fail(400, "INVALID_REQUEST", "Select an agency first");
  const record = await prisma.subscription.findUnique({
    where: { agencyId: context.agencyId },
  });
  if (!record) return null;
  if (
    record.status === "TRIAL" &&
    record.trialEndsAt &&
    record.trialEndsAt < new Date()
  )
    return { ...record, status: "PAST_DUE" as const };
  return record;
}
export async function requestPlan(
  context: AuthContext,
  input: { planName: string; price: number },
) {
  void context;
  void input;
  fail(
    409,
    "USE_BILLING_CHECKOUT",
    "Choose a published plan from billing to change your subscription",
  );
}

export async function getAdminSubscription(
  context: AuthContext,
  agencyId: string,
) {
  if (context.role !== "SUPER_ADMIN")
    fail(403, "FORBIDDEN", "Only Super Admin can view tenant subscriptions");
  return prisma.subscription.findUnique({ where: { agencyId } });
}
export async function adminSubscription(
  context: AuthContext,
  agencyId: string,
  input: {
    planName: string;
    price: number;
    status: "TRIAL" | "ACTIVE" | "PAST_DUE" | "CANCELED";
    trialEndsAt?: string | null;
    periodEndsAt?: string | null;
  },
) {
  if (context.role !== "SUPER_ADMIN")
    fail(403, "FORBIDDEN", "Only Super Admin can manage subscription status");
  const managed = await prisma.subscription.findUnique({ where: { agencyId } });
  if (managed?.billingProvider === "RAZORPAY")
    fail(
      409,
      "PROVIDER_MANAGED",
      "Razorpay manages this subscription. Manual status changes are disabled.",
    );
  const result = await prisma.subscription.upsert({
    where: { agencyId },
    create: {
      agencyId,
      planName: input.planName,
      price: input.price,
      status: input.status,
      trialEndsAt: input.trialEndsAt ? new Date(input.trialEndsAt) : null,
      periodEndsAt: input.periodEndsAt ? new Date(input.periodEndsAt) : null,
    },
    update: {
      planName: input.planName,
      price: input.price,
      status: input.status,
      trialEndsAt: input.trialEndsAt ? new Date(input.trialEndsAt) : null,
      periodEndsAt: input.periodEndsAt ? new Date(input.periodEndsAt) : null,
      requestedPlanName: null,
      requestedPrice: null,
    },
  });
  await audit(
    context,
    agencyId,
    "SUBSCRIPTION_UPDATED",
    "Subscription",
    result.id,
    { status: input.status, planName: input.planName },
  );
  return result;
}
export async function invoices(
  context: AuthContext,
  requestedAgencyId?: string,
) {
  if (!["AGENCY_ADMIN", "SUPER_ADMIN"].includes(context.role))
    fail(403, "FORBIDDEN", "Only agency owners can access billing");
  const agencyId =
    context.role === "SUPER_ADMIN" ? requestedAgencyId : context.agencyId;
  if (!agencyId)
    fail(400, "INVALID_REQUEST", "Select an agency before loading invoices");
  if (context.role !== "SUPER_ADMIN" && context.agencyId !== agencyId)
    fail(403, "FORBIDDEN", "You can only view your agency invoices");
  return prisma.subscriptionInvoice.findMany({
    where: { agencyId },
    orderBy: { createdAt: "desc" },
  });
}
export async function createInvoice(
  context: AuthContext,
  input: {
    agencyId: string;
    description: string;
    amount: number;
    dueAt?: string;
  },
) {
  if (context.role !== "SUPER_ADMIN")
    fail(403, "FORBIDDEN", "Only Super Admin can create invoices");
  const invoice = await prisma.subscriptionInvoice.create({
    data: {
      agencyId: input.agencyId,
      number: `INV-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`,
      description: input.description.trim(),
      amount: input.amount,
      dueAt: input.dueAt ? new Date(input.dueAt) : null,
    },
  });
  await audit(
    context,
    input.agencyId,
    "INVOICE_CREATED",
    "SubscriptionInvoice",
    invoice.id,
    { number: invoice.number, amount: input.amount },
  );
  return invoice;
}
export async function markInvoicePaid(
  context: AuthContext,
  id: string,
  method: FinanceMethod,
  reference?: string,
) {
  const invoice = await prisma.subscriptionInvoice.findUnique({
    where: { id },
  });
  if (!invoice) fail(404, "NOT_FOUND", "Invoice not found");
  if (
    context.role !== "SUPER_ADMIN" &&
    (context.role !== "AGENCY_ADMIN" || context.agencyId !== invoice.agencyId)
  )
    fail(
      403,
      "FORBIDDEN",
      "Only your agency administrator or Super Admin can record invoice payment",
    );
  if (invoice.providerInvoiceId)
    fail(
      409,
      "PROVIDER_MANAGED",
      "Razorpay confirms payment for this invoice.",
    );
  if (invoice.status !== "OPEN")
    fail(409, "INVOICE_CLOSED", "Only open invoices can be marked paid");
  const updated = await prisma.subscriptionInvoice.update({
    where: { id },
    data: {
      status: "PAID",
      method,
      paidAt: new Date(),
      reference: reference?.trim() || null,
    },
  });
  await audit(
    context,
    invoice.agencyId,
    "INVOICE_MARKED_PAID",
    "SubscriptionInvoice",
    invoice.id,
    { method, reference: reference ?? null },
  );
  return updated;
}
