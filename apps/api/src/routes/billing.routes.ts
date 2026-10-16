import { createHash } from "node:crypto";
import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { z } from "zod";
import { environment } from "../config/env.js";
import { prisma } from "../config/prisma.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { sendError } from "../utils/api-response.js";
import * as billing from "../services/billing.service.js";
import { validSignature } from "../services/billing-policy.js";

const route =
  (fn: (req: Request, res: Response) => Promise<unknown>) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await fn(req, res);
    } catch (error) {
      if (error instanceof z.ZodError)
        return sendError(
          res,
          400,
          "INVALID_REQUEST",
          error.issues[0]?.message ?? "Invalid billing request",
        );
      const failure = error as {
        statusCode?: number;
        code?: string;
        message?: string;
      };
      if (failure.statusCode)
        return sendError(
          res,
          failure.statusCode,
          failure.code ?? "BILLING_ERROR",
          failure.message ?? "Billing request failed",
        );
      next(error);
    }
  };
const ok = (res: Response, data: unknown) => res.json({ success: true, data });
const selection = z.object({
  planSlug: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .max(80),
  interval: z.enum(["monthly", "yearly"]),
});
export const billingRouter = Router();
billingRouter.get(
  "/billing/plans",
  route(async (_req, res) => {
    ok(res, await billing.listBillingPlans());
  }),
);
billingRouter.use("/billing", authenticate, requireRole("AGENCY_ADMIN"));
billingRouter.get(
  "/billing",
  route(async (req, res) => {
    ok(res, await billing.billingSummary(req.auth!));
  }),
);
billingRouter.post(
  "/billing/checkout",
  route(async (req, res) => {
    const input = selection.parse(req.body);
    ok(
      res,
      await billing.createBillingCheckout(
        req.auth!,
        input.planSlug,
        input.interval,
      ),
    );
  }),
);
billingRouter.post(
  "/billing/verify",
  route(async (req, res) => {
    const input = z
      .object({
        attemptId: z.string().min(1),
        razorpay_subscription_id: z.string().regex(/^sub_/),
        razorpay_payment_id: z.string().regex(/^pay_/),
        razorpay_signature: z.string().length(64),
      })
      .parse(req.body);
    ok(res, await billing.verifyBillingCheckout(req.auth!, input));
  }),
);
billingRouter.post(
  "/billing/cancel",
  route(async (req, res) => {
    const input = z
      .object({ pendingOnly: z.boolean().default(false) })
      .parse(req.body ?? {});
    ok(res, await billing.cancelBilling(req.auth!, input.pendingOnly));
  }),
);
billingRouter.post(
  "/billing/reconcile",
  route(async (req, res) => {
    ok(res, await billing.refreshBilling(req.auth!));
  }),
);
billingRouter.use("/admin/billing", authenticate, requireRole("SUPER_ADMIN"));
billingRouter.get(
  "/admin/billing/plans",
  route(async (_req, res) => {
    ok(res, await billing.listBillingPlans(true));
  }),
);
billingRouter.post(
  "/admin/billing/plans",
  route(async (req, res) => {
    const input = z
      .object({
        id: z.string().optional(),
        slug: selection.shape.planSlug,
        name: z.string().trim().min(2).max(80),
        description: z.string().trim().max(1000).default(""),
        sortOrder: z.number().int().min(0).max(10000).default(0),
        enabled: z.boolean().default(false),
      })
      .parse(req.body);
    ok(res, await billing.saveBillingPlan(input));
  }),
);
billingRouter.post(
  "/admin/billing/prices",
  route(async (req, res) => {
    const input = z
      .object({
        planId: z.string().min(1),
        interval: selection.shape.interval,
        amountPaise: z.number().int().min(100).max(1000000000),
      })
      .parse(req.body);
    ok(
      res,
      await billing.publishBillingPrice(
        input.planId,
        input.interval,
        input.amountPaise,
      ),
    );
  }),
);

export const razorpayWebhook = route(async (req, res) => {
  if (!environment.RAZORPAY_WEBHOOK_SECRET)
    return sendError(res, 503, "BILLING_UNAVAILABLE", "Webhook not configured");
  if (
    !Buffer.isBuffer(req.body) ||
    !validSignature(
      req.body,
      req.get("x-razorpay-signature") ?? "",
      environment.RAZORPAY_WEBHOOK_SECRET,
    )
  )
    return sendError(
      res,
      400,
      "INVALID_SIGNATURE",
      "Invalid webhook signature",
    );
  let decoded: unknown;
  try {
    decoded = JSON.parse(req.body.toString("utf8"));
  } catch {
    return sendError(res, 400, "INVALID_REQUEST", "Malformed webhook payload");
  }
  const payload = z
    .object({ event: z.string(), payload: z.record(z.string(), z.unknown()) })
    .parse(decoded);
  const id =
    req.get("x-razorpay-event-id") ??
    createHash("sha256").update(req.body).digest("hex");
  const subscription = payload.payload.subscription as
    { entity?: { id?: string; notes?: Record<string, string> } } | undefined;
  const invoice = payload.payload.invoice as
    { entity?: { subscription_id?: string } } | undefined;
  const providerId =
    subscription?.entity?.id ?? invoice?.entity?.subscription_id;
  const attempt = providerId
    ? await prisma.billingAttempt.findUnique({
        where: { providerSubscriptionId: providerId },
      })
    : null;
  // Notes also recover webhooks arriving before the creation response is persisted.
  const notedId = subscription?.entity?.notes?.billing_attempt_id;
  const noted =
    !attempt && notedId
      ? await prisma.billingAttempt.findUnique({ where: { id: notedId } })
      : null;
  const agencyId = attempt?.agencyId ?? noted?.agencyId;
  await prisma.$transaction(async (tx) => {
    await tx.billingWebhookEvent.upsert({
      where: { id },
      create: { id, payload: JSON.parse(req.body.toString("utf8")) },
      update: {},
    });
    await tx.billingJob.upsert({
      where: { key: `event:${id}` },
      update: {},
      create: {
        key: `event:${id}`,
        kind: "WEBHOOK",
        payload: { eventId: id, ...(agencyId ? { agencyId } : {}) },
      },
    });
  });
  res.json({ received: true });
});
