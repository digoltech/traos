import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { environment } from "../config/env.js";
import { authenticate } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rate-limit.js";
import { sendError } from "../utils/api-response.js";
import {
  allowedCategories,
  normalizePreferences,
  validPushEndpoint,
} from "../services/notification-policy.js";
import { pushConfigured } from "../services/push.service.js";
import {
  queueDelivery,
  recipientCanReceive,
} from "../services/notifications.service.js";
import { randomUUID } from "node:crypto";

const run =
  (action: (req: Request, res: Response) => Promise<unknown>) =>
  async (req: Request, res: Response) => {
    try {
      await action(req, res);
    } catch (error) {
      if (error instanceof z.ZodError)
        return sendError(
          res,
          400,
          "INVALID_REQUEST",
          error.issues[0]?.message ?? "Invalid push registration",
        );
      console.error("Push settings request failed");
      return sendError(
        res,
        500,
        "PUSH_ERROR",
        "Unable to update browser notifications. Please retry.",
      );
    }
  };
const endpoint = z
  .url()
  .max(2048)
  .refine(validPushEndpoint, "Unsupported push service endpoint");
const key = (bytes: number) =>
  z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/)
    .refine(
      (value) => Buffer.from(value, "base64url").length === bytes,
      "Invalid push encryption key",
    );
export const pushRouter = Router();
pushRouter.use(authenticate);
pushRouter.get(
  "/config",
  run(async (req, res) => {
    const subscriptions = req.auth!.sessionId
      ? await prisma.browserPushSubscription.findMany({
          where: { userId: req.auth!.userId, sessionId: req.auth!.sessionId },
          select: { endpoint: true },
        })
      : [];
    res.json({
      success: true,
      data: {
        configured: pushConfigured(),
        publicKey: pushConfigured() ? environment.WEB_PUSH_PUBLIC_KEY : null,
        categories: allowedCategories(req.auth!),
        subscriptions,
      },
    });
  }),
);
pushRouter.post(
  "/subscriptions",
  run(async (req, res) => {
    if (!pushConfigured())
      return sendError(
        res,
        503,
        "PUSH_UNAVAILABLE",
        "Browser notifications have not been configured yet.",
      );
    if (!req.auth!.agencyId || !req.auth!.sessionId)
      return sendError(
        res,
        403,
        "FORBIDDEN",
        "Sign in to an agency account to enable browser notifications.",
      );
    const input = z
      .object({ endpoint, keys: z.object({ p256dh: key(65), auth: key(16) }) })
      .parse(req.body);
    await prisma.$transaction(async (tx) => {
      await tx.browserPushSubscription.upsert({
        where: { endpoint: input.endpoint },
        create: {
          userId: req.auth!.userId,
          sessionId: req.auth!.sessionId!,
          endpoint: input.endpoint,
          p256dh: input.keys.p256dh,
          auth: input.keys.auth,
        },
        update: {
          userId: req.auth!.userId,
          sessionId: req.auth!.sessionId!,
          p256dh: input.keys.p256dh,
          auth: input.keys.auth,
        },
      });
      await tx.notificationPreference.upsert({
        where: { userId: req.auth!.userId },
        create: { userId: req.auth!.userId, browser: true },
        update: { browser: true },
      });
    });
    res.json({ success: true, data: { enabled: true } });
  }),
);
pushRouter.delete(
  "/subscriptions",
  run(async (req, res) => {
    const input = z.object({ endpoint }).parse(req.body);
    await prisma.browserPushSubscription.deleteMany({
      where: {
        endpoint: input.endpoint,
        userId: req.auth!.userId,
        sessionId: req.auth!.sessionId ?? "__missing__",
      },
    });
    res.json({ success: true, data: { enabled: false } });
  }),
);
pushRouter.post(
  "/test",
  rateLimit("push-test", 5, 3600, (req) => req.auth!.userId),
  run(async (req, res) => {
    if (!pushConfigured())
      return sendError(
        res,
        503,
        "PUSH_UNAVAILABLE",
        "Browser notifications have not been configured yet.",
      );
    const input = z.object({ endpoint }).parse(req.body);
    const device = await prisma.browserPushSubscription.findFirst({
      where: {
        endpoint: input.endpoint,
        userId: req.auth!.userId,
        sessionId: req.auth!.sessionId ?? "__missing__",
      },
    });
    if (!device || !req.auth!.agencyId)
      return sendError(
        res,
        404,
        "DEVICE_NOT_FOUND",
        "Enable this device first.",
      );
    const preferences = normalizePreferences(
      (await prisma.notificationPreference.findUnique({
        where: { userId: req.auth!.userId },
      })) as unknown as Parameters<typeof normalizePreferences>[0],
    );
    const category = allowedCategories(req.auth!).find(
      (category) =>
        preferences.categories[category].browser &&
        recipientCanReceive(
          req.auth!,
          category,
          req.auth!.agencyId!,
          req.auth!.branchId,
        ),
    );
    if (!preferences.browser || !category)
      return sendError(
        res,
        409,
        "PUSH_DISABLED",
        "Enable browser notifications and at least one category first.",
      );
    await prisma.$transaction((tx) =>
      queueDelivery(tx, {
        key: `test:${randomUUID()}`,
        agencyId: req.auth!.agencyId!,
        userId: req.auth!.userId,
        branchId: req.auth!.branchId,
        category,
        channel: "PUSH",
        recipient: req.auth!.userId,
        subject: "Browser notifications are ready",
        message: "Your test notification",
        targetPath: "/settings?tab=notifications",
        pushId: device.id,
      }),
    );
    res.json({ success: true, data: { queued: true } });
  }),
);
