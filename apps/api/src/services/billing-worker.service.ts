import { prisma } from "../config/prisma.js";
import { randomUUID } from "node:crypto";
import { sendRegistrationConfirmation } from "./email.service.js";
import { deliverContactInquiry } from "./contact-notification.service.js";
import {
  enqueueBillingJob,
  queueBillingEmail,
  reconcileAgency,
} from "./billing.service.js";
import { razorpayConfigured } from "./razorpay.service.js";
import {
  dispatchBillingNotice,
  dispatchNotificationEvent,
  deliverNotification,
} from "./notifications.service.js";
import { sendBookingNotifications } from "./stage4.service.js";
import type { NotificationEvent } from "./notification-events.js";

let running = false;
let nextAdminCleanup = 0;
let nextReconcileSweep = 0;
let timer: ReturnType<typeof setInterval> | undefined;
export async function runBillingJobs() {
  if (running) return;
  running = true;
  try {
    const jobs = await prisma.billingJob.findMany({
      where: {
        completedAt: null,
        runAt: { lte: new Date() },
        OR: [{ lockedUntil: null }, { lockedUntil: { lt: new Date() } }],
      },
      orderBy: { runAt: "asc" },
      take: 20,
    });
    for (const job of jobs) {
      const lease = new Date(Date.now() + 300000);
      const token = randomUUID();
      const claimed = await prisma.billingJob.updateMany({
        where: {
          id: job.id,
          completedAt: null,
          OR: [{ lockedUntil: null }, { lockedUntil: { lt: new Date() } }],
        },
        data: {
          lockToken: token,
          lockedUntil: lease,
          attempts: { increment: 1 },
        },
      });
      if (!claimed.count) continue;
      const heartbeat = setInterval(() => {
        void prisma.billingJob
          .updateMany({
            where: { id: job.id, lockToken: token, completedAt: null },
            data: { lockedUntil: new Date(Date.now() + 300000) },
          })
          .catch(() => console.error("Billing job lease refresh failed"));
      }, 30000);
      try {
        const payload = job.payload as Record<string, string>;
        if (job.kind === "EMAIL") {
          await dispatchBillingNotice(job, payload);
        } else if (job.kind === "CONTACT_INQUIRY") {
          await deliverContactInquiry(payload.inquiryId);
        } else if (job.kind === "NOTIFICATION_DELIVERY") {
          await deliverNotification(payload.deliveryId);
        } else if (job.kind === "NOTIFICATION_EVENT") {
          const event = job.payload as NotificationEvent;
          await dispatchNotificationEvent(job.key, event);
          if (
            event.type === "BOOKING_CONFIRMED" ||
            event.type === "BOOKING_CANCELLED"
          )
            await sendBookingNotifications(
              event.bookingId,
              event.type === "BOOKING_CONFIRMED"
                ? "BOOKING_CONFIRMED"
                : "CANCELLATION_APPROVED",
            );
        } else if (job.kind === "REGISTRATION") {
          await sendRegistrationConfirmation({
            email: payload.email,
            firstName: payload.firstName,
            verificationUrl: payload.verificationUrl,
            idempotencyKey: job.id,
          });
        } else if (job.kind === "TRIAL_REMINDER") {
          const sub = await prisma.subscription.findUnique({
            where: { agencyId: payload.agencyId },
          });
          if (
            sub?.currentAttemptId === payload.attemptId &&
            !sub.cancelAt &&
            sub.trialEndsAt &&
            sub.trialEndsAt > new Date()
          )
            await queueBillingEmail(
              payload.agencyId,
              `trial-ending:${payload.attemptId}`,
              "Your free month ends soon",
              `Your ${sub.planName} trial ends ${sub.trialEndsAt.toISOString()}. Your ${sub.billingInterval} subscription will renew for INR ${sub.price.toString()}. Cancel before this date from billing if you do not wish to continue.`,
            );
        } else if (job.kind === "RECONCILE" || job.kind === "WEBHOOK") {
          if (payload.agencyId) await reconcileAgency(payload.agencyId);
          if (payload.eventId)
            await prisma.billingWebhookEvent.update({
              where: { id: payload.eventId },
              data: { processedAt: new Date() },
            });
        } else {
          throw new Error(`Unsupported background job kind: ${job.kind}`);
        }
        await prisma.billingJob.updateMany({
          where: { id: job.id, lockToken: token },
          data: {
            completedAt: new Date(),
            lockedUntil: null,
            lockToken: null,
            lastError: null,
          },
        });
      } catch (error) {
        console.error("Billing job failed", job.id, job.kind);
        await prisma.billingJob.updateMany({
          where: { id: job.id, lockToken: token },
          data: {
            lockedUntil: null,
            lockToken: null,
            lastError:
              error instanceof Error
                ? error.message.slice(0, 300)
                : "Job failed",
            runAt: new Date(
              Date.now() +
                Math.min(
                  job.kind === "RECONCILE" || job.kind === "WEBHOOK"
                    ? 30000
                    : 3600000,
                  15000 * 2 ** Math.min(job.attempts, 8),
                ),
            ),
          },
        });
      } finally {
        clearInterval(heartbeat);
      }
    }
    if (razorpayConfigured() && Date.now() >= nextReconcileSweep) {
      // Pending checkouts need minute-level reconciliation. Scanning every
      // five-second worker tick only adds repeated reads and job upserts.
      nextReconcileSweep = Date.now() + 60_000;
      // Stable hourly keys make restart/multi-process scheduling safe.
      const hour = Math.floor(Date.now() / 3600000);
      const subscriptions = await prisma.subscription.findMany({
        where: {
          OR: [
            { currentAttemptId: { not: null } },
            { pendingAttemptId: { not: null } },
          ],
        },
        select: { agencyId: true, pendingAttemptId: true },
      });
      for (const sub of subscriptions)
        await enqueueBillingJob(
          `sync:${sub.agencyId}:${sub.pendingAttemptId ? `minute-${Math.floor(Date.now() / 60000)}` : hour}`,
          "RECONCILE",
          { agencyId: sub.agencyId },
        );
    }
  } finally {
    running = false;
  }
}
export function startBillingWorker() {
  if (timer) return;
  const run = () => {
    if (Date.now() >= nextAdminCleanup) {
      nextAdminCleanup = Date.now() + 15 * 60000;
      void Promise.all([
        prisma.adminRateLimit.deleteMany({
          where: { expiresAt: { lt: new Date(Date.now() - 3600000) } },
        }),
        prisma.adminChallenge.deleteMany({
          where: { expiresAt: { lt: new Date(Date.now() - 86400000) } },
        }),
      ]).catch(() => console.error("Admin security cleanup failed"));
    }
    void runBillingJobs().catch(() =>
      console.error("Billing worker failed; retrying on next tick"),
    );
  };
  run();
  timer = setInterval(run, 5000);
  timer.unref?.();
}
