import { randomUUID } from "node:crypto";
import { signupPlanOffers } from "@traos/shared";
import type { BillingAttempt, Prisma } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import { environment } from "../config/env.js";
import type { AuthContext } from "../types/auth.js";
import {
  addCalendarMonth,
  billingAccess,
  billingPreviewEndsAt,
  billingFailure,
  validSignature,
} from "./billing-policy.js";
import {
  fetchProviderSubscription,
  razorpay,
  razorpayConfigured,
  razorpayMode,
  type ProviderSubscription,
  type ProviderInvoice,
} from "./razorpay.service.js";

const DAY = 86400000;
const terminal = ["cancelled", "completed", "expired"];
const iso = (seconds: number | null | undefined) =>
  seconds ? new Date(seconds * 1000) : null;
const seconds = (date: Date) => Math.floor(date.getTime() / 1000);
const attemptInclude = { price: { include: { plan: true } } } as const;

function owner(context: AuthContext) {
  if (context.role !== "AGENCY_ADMIN" || !context.agencyId)
    billingFailure(
      403,
      "FORBIDDEN",
      "Only the agency owner can manage subscriptions",
    );
  return context.agencyId;
}
export async function billingLock<T>(
  agencyId: string,
  action: () => Promise<T>,
) {
  const token = randomUUID();
  const acquired = await prisma.subscription.updateMany({
    where: {
      agencyId,
      OR: [{ lockUntil: null }, { lockUntil: { lt: new Date() } }],
    },
    data: { lockToken: token, lockUntil: new Date(Date.now() + 300000) },
  });
  if (!acquired.count)
    billingFailure(
      409,
      "BILLING_BUSY",
      "Billing is being updated. Please retry shortly.",
    );
  const heartbeat = setInterval(() => {
    void prisma.subscription
      .updateMany({
        where: { agencyId, lockToken: token },
        data: { lockUntil: new Date(Date.now() + 300000) },
      })
      .catch(() => console.error("Billing lock heartbeat failed"));
  }, 30000);
  heartbeat.unref?.();
  try {
    return await action();
  } finally {
    clearInterval(heartbeat);
    await prisma.subscription.updateMany({
      where: { agencyId, lockToken: token },
      data: { lockUntil: null, lockToken: null },
    });
  }
}
export async function enqueueBillingJob(
  key: string,
  kind: string,
  payload: Prisma.InputJsonObject,
  runAt = new Date(),
) {
  return prisma.billingJob.upsert({
    where: { key },
    create: { key, kind, payload, runAt },
    update: {},
  });
}
export async function queueBillingEmail(
  agencyId: string,
  key: string,
  subject: string,
  message: string,
  runAt = new Date(),
) {
  return enqueueBillingJob(
    `mail:${key}`,
    "EMAIL",
    { agencyId, subject, message },
    runAt,
  );
}
export async function listBillingPlans(admin = false) {
  const configured = razorpayConfigured();
  const plans = await prisma.billingPlan.findMany({
    where: admin ? {} : { enabled: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      prices: {
        where: { enabled: true, providerMode: razorpayMode() },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  return {
    configured,
    plans:
      !admin && !configured
        ? signupPlanOffers.map((offer, index) => {
            const existing = plans.find((plan) => plan.slug === offer.slug);
            return {
              id: existing?.id ?? `signup-${offer.slug}`,
              slug: offer.slug,
              name: existing?.name ?? offer.name,
              description: existing?.description ?? offer.features[0],
              sortOrder: existing?.sortOrder ?? index,
              enabled: true,
              // Signup offers do not create provider plans or authorize workspace access.
              prices: (["monthly", "yearly"] as const).map((interval) => {
                const published = existing?.prices.find(
                  (price) => price.interval === interval,
                );
                return {
                  id: published?.id ?? `signup-${offer.slug}-${interval}`,
                  interval,
                  amountPaise:
                    published?.amountPaise ??
                    (interval === "monthly"
                      ? offer.monthlyPaise
                      : offer.yearlyPaise),
                };
              }),
            };
          })
        : plans.map((plan) => ({
            ...plan,
            prices: plan.prices.map(({ id, interval, amountPaise }) => ({
              id,
              interval,
              amountPaise,
            })),
          })),
  };
}
export async function saveBillingPlan(input: {
  id?: string;
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
  enabled: boolean;
}) {
  const { id, ...data } = input;
  if (id) return prisma.billingPlan.update({ where: { id }, data });
  return prisma.billingPlan.create({ data });
}
export async function publishBillingPrice(
  planId: string,
  interval: "monthly" | "yearly",
  amountPaise: number,
) {
  const plan = await prisma.billingPlan.findUniqueOrThrow({
    where: { id: planId },
  });
  const provider = await razorpay<{
    id: string;
    period: string;
    interval: number;
    item: { amount: number; currency: string };
  }>("/plans", "POST", {
    period: interval,
    interval: 1,
    item: {
      name: `${plan.name} (${interval})`,
      amount: amountPaise,
      currency: "INR",
      description: plan.description || plan.name,
    },
  });
  if (
    provider.item.amount !== amountPaise ||
    provider.item.currency !== "INR" ||
    provider.period !== interval ||
    provider.interval !== 1
  )
    billingFailure(
      502,
      "INVALID_PROVIDER_PLAN",
      "Provider plan does not match this price",
    );
  return prisma.$transaction(async (tx) => {
    // Serialize publication so concurrent edits cannot leave two active prices.
    await tx.$queryRaw`SELECT id FROM "BillingPlan" WHERE id = ${planId} FOR UPDATE`;
    await tx.billingPrice.updateMany({
      where: { planId, interval, providerMode: razorpayMode(), enabled: true },
      data: { enabled: false },
    });
    return tx.billingPrice.create({
      data: {
        planId,
        interval,
        amountPaise,
        providerPlanId: provider.id,
        providerMode: razorpayMode(),
      },
    });
  });
}
export async function billingSummary(context: AuthContext) {
  const agencyId = owner(context);
  const subscription = await prisma.subscription.findUniqueOrThrow({
    where: { agencyId },
  });
  const [current, pending, invoices] = await Promise.all([
    subscription.currentAttemptId
      ? prisma.billingAttempt.findUnique({
          where: { id: subscription.currentAttemptId },
          include: attemptInclude,
        })
      : null,
    subscription.pendingAttemptId
      ? prisma.billingAttempt.findUnique({
          where: { id: subscription.pendingAttemptId },
          include: attemptInclude,
        })
      : null,
    prisma.subscriptionInvoice.findMany({
      where: { agencyId },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);
  const { lockToken: _token, lockUntil: _until, ...safe } = subscription;
  void _token;
  void _until;
  return {
    subscription: safe,
    access: billingAccess(subscription),
    previewEndsAt: billingPreviewEndsAt(subscription),
    current,
    pending,
    invoices,
    configured: razorpayConfigured(),
  };
}

// If creation timed out after Razorpay accepted it, recover by our persisted notes.
// Do not create another mandate until that outcome is resolved.
async function recoverCreation(attempt: BillingAttempt) {
  for (let skip = 0; ; skip += 100) {
    const result = await razorpay<{ items: ProviderSubscription[] }>(
      `/subscriptions?count=100&skip=${skip}&from=${seconds(attempt.createdAt) - 60}&to=${seconds(new Date(attempt.createdAt.getTime() + 300000))}`,
    );
    const match = result.items.find(
      (item) => item.notes?.billing_attempt_id === attempt.id,
    );
    if (match) {
      return prisma.billingAttempt.update({
        where: { id: attempt.id },
        data: {
          providerSubscriptionId: match.id,
          providerStatus: match.status,
          state: "PENDING",
        },
      });
    }
    if (result.items.length < 100) break;
  }
  if (Date.now() - attempt.createdAt.getTime() < 300000)
    billingFailure(
      409,
      "CHECKOUT_CONFIRMING",
      "Your previous checkout is still being confirmed. Please retry in a few minutes.",
    );
  await prisma.billingAttempt.update({
    where: { id: attempt.id },
    data: { state: "ABANDONED" },
  });
  return null;
}
async function stopProvider(attempt: BillingAttempt, atPeriodEnd: boolean) {
  void atPeriodEnd;
  if (!attempt.providerSubscriptionId) return;
  const remote = await fetchProviderSubscription(
    attempt.providerSubscriptionId,
  );
  if (terminal.includes(remote.status)) return;
  // End the mandate immediately; local entitlements retain the already-paid/trial
  // period. This gives replacement subscriptions a confirmed non-charging predecessor.
  await razorpay(`/subscriptions/${remote.id}/cancel`, "POST", {
    cancel_at_cycle_end: false,
  });
  const confirmed = await fetchProviderSubscription(remote.id);
  if (!terminal.includes(confirmed.status))
    billingFailure(
      409,
      "CANCELLATION_PENDING",
      "Razorpay is still confirming cancellation. Refresh billing shortly.",
    );
}

export async function createBillingCheckout(
  context: AuthContext,
  planSlug: string,
  interval: "monthly" | "yearly",
) {
  const agencyId = owner(context);
  return billingLock(agencyId, async () => {
    if (!razorpayConfigured())
      billingFailure(
        503,
        "BILLING_UNAVAILABLE",
        "Subscriptions are not configured yet. Please contact support.",
      );
    let sub = await prisma.subscription.findUniqueOrThrow({
      where: { agencyId },
    });
    // Resolve existing attempts before changing selection or opening another checkout.
    if (sub.pendingAttemptId) {
      let pending = await prisma.billingAttempt.findUniqueOrThrow({
        where: { id: sub.pendingAttemptId },
      });
      if (!pending.providerSubscriptionId && pending.state === "CREATING") {
        const recovered = await recoverCreation(pending);
        if (recovered) pending = recovered;
      }
      if (pending.providerSubscriptionId) {
        await reconcileAttempt(pending.id);
        sub = await prisma.subscription.findUniqueOrThrow({
          where: { agencyId },
        });
        pending = await prisma.billingAttempt.findUniqueOrThrow({
          where: { id: pending.id },
        });
        const price = await prisma.billingPrice.findUniqueOrThrow({
          where: { id: pending.priceId },
          include: { plan: true },
        });
        if (pending.authorizedAt && sub.pendingAttemptId === pending.id)
          billingFailure(
            409,
            "CHANGE_SCHEDULED",
            "A plan change is already scheduled. Cancel it before choosing another plan.",
          );
        if (
          sub.currentAttemptId === pending.id &&
          billingAccess(sub) !== "RESTRICTED"
        )
          billingFailure(
            409,
            "ALREADY_SUBSCRIBED",
            "Your subscription is already authorized. Refresh billing to continue.",
          );
        if (
          price.plan.slug === planSlug &&
          price.interval === interval &&
          pending.state === "PENDING" &&
          !terminal.includes(pending.providerStatus ?? "")
        )
          return checkoutResponse(pending.id, context);
        if (!pending.authorizedAt) await stopProvider(pending, false);
      }
      await prisma.subscription.updateMany({
        where: { agencyId, pendingAttemptId: pending.id },
        data: { pendingAttemptId: null },
      });
    }
    sub = await prisma.subscription.findUniqueOrThrow({ where: { agencyId } });
    const price = await prisma.billingPrice.findFirst({
      where: {
        interval,
        enabled: true,
        providerMode: razorpayMode(),
        plan: { slug: planSlug, enabled: true },
      },
      orderBy: { createdAt: "desc" },
      include: { plan: true },
    });
    if (!price)
      billingFailure(
        400,
        "PLAN_UNAVAILABLE",
        "This billing option is not available yet.",
      );
    const now = new Date();
    const access = billingAccess(sub, now);
    const current = sub.currentAttemptId
      ? await prisma.billingAttempt.findUniqueOrThrow({
          where: { id: sub.currentAttemptId },
        })
      : null;
    const changing = Boolean(current && ["ACTIVE", "TRIAL"].includes(access));
    if (changing && current?.priceId === price.id && !sub.cancelAt)
      billingFailure(409, "SAME_PLAN", "You are already on this plan.");
    if (current && !changing) {
      // Cancel failed/expired billing before recovery so it cannot charge in parallel.
      await stopProvider(current, false);
      await prisma.billingAttempt.update({
        where: { id: current.id },
        data: { cancelRequestedAt: now, cancelledAt: now },
      });
    }
    const trialEligible = sub.billingProvider !== "LEGACY" && !sub.trialUsedAt;
    const firstTrial = trialEligible ? (sub.trialStartedAt ?? now) : null;
    const trialEnd = firstTrial ? addCalendarMonth(firstTrial) : null;
    const startAt = changing
      ? access === "TRIAL"
        ? sub.trialEndsAt!
        : sub.periodEndsAt!
      : trialEnd && trialEnd > now
        ? trialEnd
        : now;
    if (
      (changing || (trialEnd && trialEnd > now)) &&
      startAt.getTime() - now.getTime() < 5 * 60000
    )
      billingFailure(
        409,
        "RENEWAL_NEAR",
        "Your renewal is being processed. Please retry after it completes.",
      );
    const attempt = await prisma.$transaction(async (tx) => {
      const result = await tx.billingAttempt.create({
        data: {
          agencyId,
          priceId: price.id,
          purpose: changing ? "CHANGE" : "ENROLL",
          startAt,
          trialStartedAt: changing ? null : firstTrial,
          trialEndsAt: changing ? null : trialEnd,
        },
      });
      await tx.subscription.update({
        where: { agencyId },
        data: {
          pendingAttemptId: result.id,
          selectedPlanSlug: planSlug,
          billingInterval: interval,
          ...(firstTrial && !sub.trialStartedAt
            ? { trialStartedAt: firstTrial, trialEndsAt: trialEnd }
            : {}),
        },
      });
      return result;
    });
    const provider = await razorpay<ProviderSubscription>(
      "/subscriptions",
      "POST",
      {
        plan_id: price.providerPlanId,
        total_count: interval === "monthly" ? 120 : 10,
        quantity: 1,
        customer_notify: 1,
        ...(startAt > now ? { start_at: seconds(startAt) } : {}),
        ...(startAt > now
          ? { expire_by: seconds(new Date(startAt.getTime() - 300000)) }
          : {}),
        notes: { billing_attempt_id: attempt.id, agency_id: agencyId },
      },
    );
    await prisma.billingAttempt.update({
      where: { id: attempt.id },
      data: {
        providerSubscriptionId: provider.id,
        providerStatus: provider.status,
        state: "PENDING",
      },
    });
    return checkoutResponse(attempt.id, context);
  });
}
async function checkoutResponse(id: string, context: AuthContext) {
  const attempt = await prisma.billingAttempt.findUniqueOrThrow({
    where: { id },
    include: attemptInclude,
  });
  return {
    attemptId: id,
    subscriptionId: attempt.providerSubscriptionId!,
    keyId: environment.RAZORPAY_KEY_ID!,
    planName: attempt.price.plan.name,
    amountPaise: attempt.price.amountPaise,
    interval: attempt.price.interval,
    startAt: attempt.startAt,
    trialEndsAt: attempt.trialEndsAt,
    email: context.email,
    name: `${context.firstName} ${context.lastName}`,
  };
}
export async function verifyBillingCheckout(
  context: AuthContext,
  input: {
    attemptId: string;
    razorpay_subscription_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  },
) {
  const agencyId = owner(context);
  const attempt = await prisma.billingAttempt.findFirst({
    where: { id: input.attemptId, agencyId },
  });
  if (
    !attempt?.providerSubscriptionId ||
    input.razorpay_subscription_id !== attempt.providerSubscriptionId
  )
    billingFailure(
      403,
      "INVALID_CHECKOUT",
      "This checkout does not belong to your agency.",
    );
  if (
    !environment.RAZORPAY_KEY_SECRET ||
    !validSignature(
      `${input.razorpay_payment_id}|${attempt.providerSubscriptionId}`,
      input.razorpay_signature,
      environment.RAZORPAY_KEY_SECRET,
    )
  )
    billingFailure(400, "INVALID_SIGNATURE", "Payment verification failed.");
  await billingLock(agencyId, () => reconcileAttempt(attempt.id));
  const confirmed = await prisma.billingAttempt.findUniqueOrThrow({
    where: { id: attempt.id },
  });
  if (!confirmed.authorizedAt)
    billingFailure(
      409,
      "AUTHORIZATION_PENDING",
      "Razorpay is still confirming authorization. Refresh billing shortly.",
    );
  return billingSummary(context);
}

async function syncInvoices(attempt: BillingAttempt) {
  let paidThrough = attempt.paidThroughAt;
  for (let skip = 0; ; skip += 100) {
    const result = await razorpay<{ items: ProviderInvoice[] }>(
      `/invoices?subscription_id=${encodeURIComponent(attempt.providerSubscriptionId!)}&count=100&skip=${skip}`,
    );
    for (const invoice of result.items) {
      // Authorization invoices have no recurring billing period and must not grant paid access.
      if (
        invoice.subscription_id !== attempt.providerSubscriptionId ||
        invoice.status !== "paid" ||
        !invoice.payment_id ||
        !invoice.billing_start ||
        !invoice.billing_end ||
        invoice.amount_paid <= 0
      )
        continue;
      if (invoice.currency !== "INR")
        billingFailure(
          502,
          "INVOICE_CURRENCY",
          "Unexpected subscription invoice currency",
        );
      const end = iso(invoice.billing_end)!;
      if (!paidThrough || end > paidThrough) paidThrough = end;
      await prisma.$transaction(async (tx) => {
        const exists = await tx.subscriptionInvoice.findUnique({
          where: { providerInvoiceId: invoice.id },
        });
        if (exists) return;
        const record = await tx.subscriptionInvoice.create({
          data: {
            agencyId: attempt.agencyId,
            providerInvoiceId: invoice.id,
            providerPaymentId: invoice.payment_id,
            number: `RZP-${invoice.id}`,
            description: "Subscription renewal",
            amount: invoice.amount_paid / 100,
            currency: "INR",
            status: "PAID",
            paidAt: iso(invoice.paid_at),
            method: "OTHER",
            reference: invoice.payment_id,
          },
        });
        await tx.billingJob.upsert({
          where: { key: `mail:paid:${invoice.id}` },
          update: {},
          create: {
            key: `mail:paid:${invoice.id}`,
            kind: "EMAIL",
            payload: {
              agencyId: attempt.agencyId,
              subject: "Your subscription payment is confirmed",
              message: `Thank you! We received INR ${(invoice.amount_paid / 100).toFixed(2)}. Invoice ${record.number}. Your paid period ends ${end.toISOString()}.`,
            },
          },
        });
      });
    }
    if (result.items.length < 100) break;
  }
  return paidThrough;
}

// Call under the agency lock, including from the worker and webhook processing.
export async function reconcileAttempt(attemptId: string) {
  let attempt = await prisma.billingAttempt.findUniqueOrThrow({
    where: { id: attemptId },
    include: attemptInclude,
  });
  if (!attempt.providerSubscriptionId) {
    const recovered = await recoverCreation(attempt);
    if (!recovered) {
      await prisma.subscription.updateMany({
        where: { agencyId: attempt.agencyId, pendingAttemptId: attempt.id },
        data: { pendingAttemptId: null },
      });
      return;
    }
    attempt = await prisma.billingAttempt.findUniqueOrThrow({
      where: { id: attemptId },
      include: attemptInclude,
    });
  }
  if (attempt.price.providerMode !== razorpayMode()) return;
  let remote = await fetchProviderSubscription(attempt.providerSubscriptionId!);
  if (
    remote.plan_id !== attempt.price.providerPlanId ||
    remote.notes?.billing_attempt_id !== attempt.id
  )
    billingFailure(
      502,
      "SUBSCRIPTION_MISMATCH",
      "Subscription verification failed.",
    );
  if (attempt.cancelRequestedAt && !terminal.includes(remote.status)) {
    await stopProvider(attempt, false);
    remote = await fetchProviderSubscription(attempt.providerSubscriptionId!);
  }
  const authorized = [
    "authenticated",
    "active",
    "pending",
    "halted",
    "completed",
  ].includes(remote.status);
  const paidThroughAt = await syncInvoices(attempt);
  const now = new Date();
  attempt = await prisma.billingAttempt.update({
    where: { id: attempt.id },
    data: {
      providerStatus: remote.status,
      providerCustomerId: remote.customer_id,
      state: terminal.includes(remote.status)
        ? "CLOSED"
        : authorized
          ? "AUTHORIZED"
          : "PENDING",
      authorizedAt: attempt.authorizedAt ?? (authorized ? now : null),
      paidThroughAt,
      ...(remote.status === "cancelled"
        ? { cancelledAt: attempt.cancelledAt ?? now }
        : {}),
    },
    include: attemptInclude,
  });
  let sub = await prisma.subscription.findUniqueOrThrow({
    where: { agencyId: attempt.agencyId },
  });
  if (
    sub.pendingAttemptId === attempt.id &&
    terminal.includes(remote.status) &&
    !(paidThroughAt && paidThroughAt > now)
  ) {
    await prisma.subscription.update({
      where: { agencyId: attempt.agencyId },
      data: { pendingAttemptId: null },
    });
    return;
  }
  if (!attempt.authorizedAt) return;
  if (sub.pendingAttemptId === attempt.id) {
    // A mandate alone is not a paid subscription. Non-trial enrollments and
    // recoveries must wait for a recurring invoice, without resetting grace.
    if (
      attempt.purpose === "ENROLL" &&
      !(attempt.trialEndsAt && attempt.trialEndsAt > now) &&
      !(paidThroughAt && paidThroughAt > now)
    )
      return;
    const old = sub.currentAttemptId
      ? await prisma.billingAttempt.findUniqueOrThrow({
          where: { id: sub.currentAttemptId },
        })
      : null;
    if (old && old.id !== attempt.id) {
      // Persist the cancellation intent before the external call; retries finish it.
      await prisma.billingAttempt.update({
        where: { id: old.id },
        data: { cancelRequestedAt: old.cancelRequestedAt ?? now },
      });
      await stopProvider(old, false);
      if (attempt.startAt > now && attempt.purpose === "CHANGE") {
        const oldEnd =
          old.paidThroughAt &&
          (!sub.trialEndsAt || old.paidThroughAt > sub.trialEndsAt)
            ? old.paidThroughAt
            : sub.trialEndsAt;
        await prisma.subscription.update({
          where: { agencyId: attempt.agencyId },
          data: { cancelAt: oldEnd, graceEndsAt: null },
        });
        await enqueueBillingJob(
          `activate:${attempt.id}`,
          "RECONCILE",
          { agencyId: attempt.agencyId },
          attempt.startAt,
        );
        await queueBillingEmail(
          attempt.agencyId,
          `change:${attempt.id}`,
          "Your subscription change is scheduled",
          `Your ${attempt.price.plan.name} ${attempt.price.interval} subscription is authorized and starts ${attempt.startAt.toISOString()}. The previous mandate has been canceled, and your current access remains available until the change.`,
        );
        return;
      }
    }
    const trialEndsAt = attempt.trialEndsAt;
    sub = await prisma.subscription.update({
      where: { agencyId: attempt.agencyId },
      data: {
        billingProvider: "RAZORPAY",
        currentAttemptId: attempt.id,
        pendingAttemptId: null,
        planName: attempt.price.plan.name,
        price: attempt.price.amountPaise / 100,
        currency: "INR",
        selectedPlanSlug: attempt.price.plan.slug,
        billingInterval: attempt.price.interval,
        trialStartedAt: attempt.trialStartedAt ?? sub.trialStartedAt,
        trialEndsAt:
          trialEndsAt ??
          (sub.trialEndsAt && sub.trialEndsAt > now ? sub.trialEndsAt : null),
        trialUsedAt: sub.trialUsedAt ?? (attempt.trialStartedAt ? now : null),
        periodEndsAt: paidThroughAt,
        cancelAt: null,
      },
    });
  }
  if (sub.currentAttemptId !== attempt.id) return;
  if (attempt.trialStartedAt && attempt.trialEndsAt) {
    await queueBillingEmail(
      attempt.agencyId,
      `trial:${attempt.id}`,
      "Welcome aboard — your free month has started",
      `Your ${attempt.price.plan.name} workspace is ready. Your free trial ends ${attempt.trialEndsAt!.toISOString()}. Then INR ${(attempt.price.amountPaise / 100).toFixed(2)} will be charged ${attempt.price.interval}. Cancel any time from billing before renewal.`,
    );
    await enqueueBillingJob(
      `reminder:${attempt.id}`,
      "TRIAL_REMINDER",
      { agencyId: attempt.agencyId, attemptId: attempt.id },
      new Date(
        Math.max(now.getTime(), attempt.trialEndsAt.getTime() - 3 * DAY),
      ),
    );
  }
  const trialEndsAt = sub.trialEndsAt;
  const entitlementEnd =
    paidThroughAt && (!trialEndsAt || paidThroughAt > trialEndsAt)
      ? paidThroughAt
      : trialEndsAt;
  const cancelled = Boolean(
    attempt.cancelRequestedAt ||
    remote.status === "cancelled" ||
    remote.status === "completed",
  );
  const cancelAt = cancelled
    ? (sub.cancelAt ?? entitlementEnd ?? now)
    : sub.cancelAt;
  const due = entitlementEnd ?? attempt.startAt;
  const graceEndsAt = cancelAt ? null : new Date(due.getTime() + 3 * DAY);
  const state =
    cancelAt && cancelAt <= now
      ? "CANCELED"
      : trialEndsAt && trialEndsAt > now
        ? "TRIAL"
        : paidThroughAt && paidThroughAt > now
          ? "ACTIVE"
          : "PAST_DUE";
  await prisma.subscription.update({
    where: { agencyId: attempt.agencyId },
    data: { status: state, periodEndsAt: paidThroughAt, cancelAt, graceEndsAt },
  });
  if (state === "PAST_DUE" && !cancelAt && due <= now)
    await queueBillingEmail(
      attempt.agencyId,
      `failed:${attempt.id}:${due.toISOString()}`,
      "Please update your subscription payment",
      `Your renewal has not been paid. Please open billing to resolve it. Workspace access is available until ${graceEndsAt!.toISOString()}.`,
    );
}

export async function cancelBilling(context: AuthContext, pendingOnly = false) {
  const agencyId = owner(context);
  await billingLock(agencyId, async () => {
    const sub = await prisma.subscription.findUniqueOrThrow({
      where: { agencyId },
    });
    if (sub.pendingAttemptId) {
      const pending = await prisma.billingAttempt.findUniqueOrThrow({
        where: { id: sub.pendingAttemptId },
      });
      await prisma.billingAttempt.update({
        where: { id: pending.id },
        data: { cancelRequestedAt: new Date() },
      });
      if (!pending.providerSubscriptionId && pending.state === "CREATING") {
        const recovered = await recoverCreation(pending);
        if (recovered) await stopProvider(recovered, false);
      } else await stopProvider(pending, false);
      await prisma.billingAttempt.update({
        where: { id: pending.id },
        data: {
          cancelRequestedAt: new Date(),
          cancelledAt: new Date(),
          state: "CLOSED",
        },
      });
      await prisma.subscription.update({
        where: { agencyId },
        data: { pendingAttemptId: null },
      });
    }
    if (!pendingOnly && sub.currentAttemptId) {
      const current = await prisma.billingAttempt.findUniqueOrThrow({
        where: { id: sub.currentAttemptId },
      });
      await prisma.billingAttempt.update({
        where: { id: current.id },
        data: { cancelRequestedAt: new Date() },
      });
      await stopProvider(
        current,
        Boolean(current.paidThroughAt && current.paidThroughAt > new Date()),
      );
      const cancelAt =
        current.paidThroughAt && current.paidThroughAt > new Date()
          ? current.paidThroughAt
          : sub.trialEndsAt && sub.trialEndsAt > new Date()
            ? sub.trialEndsAt
            : new Date();
      await prisma.subscription.update({
        where: { agencyId },
        data: { cancelAt, graceEndsAt: null },
      });
      await queueBillingEmail(
        agencyId,
        `cancel:${current.id}`,
        "Your subscription renewal is canceled",
        `Automatic renewal has been canceled. Your workspace remains available until ${cancelAt.toISOString()}. Thank you for trying Traos by DigolTech.`,
      );
    }
  });
  return billingSummary(context);
}
export async function reconcileAgency(agencyId: string) {
  return billingLock(agencyId, async () => {
    const sub = await prisma.subscription.findUniqueOrThrow({
      where: { agencyId },
    });
    if (sub.currentAttemptId) await reconcileAttempt(sub.currentAttemptId);
    if (sub.pendingAttemptId) await reconcileAttempt(sub.pendingAttemptId);
  });
}
export async function refreshBilling(context: AuthContext) {
  await reconcileAgency(owner(context));
  return billingSummary(context);
}
