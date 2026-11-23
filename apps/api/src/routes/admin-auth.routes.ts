import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { environment } from "../config/env.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { saveWalkthroughOutcome } from "../controllers/walkthrough.controller.js";
import { adminLimit, adminAudit } from "../middleware/admin-rate-limit.js";
import {
  ADMIN_COOKIE,
  ADMIN_CHALLENGE_COOKIE,
  readCookie,
  setAdminCookie,
} from "../utils/cookies.js";
import { sendError } from "../utils/api-response.js";
import {
  findUserByEmail,
  verifyPassword,
  toSafeUser,
  toAuthContext,
  createSession,
  accountIsActive,
  revokeSession,
  requestPasswordReset,
  verifyPasswordResetOtp,
  resetPassword,
} from "../services/auth.service.js";
import {
  reauthenticateAdmin,
  adminError,
} from "../services/admin-auth.service.js";
export const adminAuthRouter = Router();
adminAuthRouter.use((_request, response, next) => {
  response.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
  response.setHeader("Cache-Control", "private, no-store");
  next();
});
adminAuthRouter.put(
  "/walkthrough",
  authenticate,
  requireRole("SUPER_ADMIN"),
  saveWalkthroughOutcome,
);
const dummyPasswordHash = Bun.password.hash("synthetic-admin-password", {
  algorithm: "argon2id",
});
const credentials = z.object({
  email: z
    .email()
    .max(254)
    .transform((v) => v.trim().toLowerCase()),
  password: z.string().min(8).max(256),
});
const emailSchema = z.object({ email: z.email().max(254) });
const otpSchema = emailSchema.extend({ otp: z.string().regex(/^\d{6}$/) });
const passwordSchema = z
  .string()
  .min(12)
  .max(256)
  .regex(/[a-z]/)
  .regex(/[A-Z]/)
  .regex(/\d/)
  .regex(/[^A-Za-z0-9]/);
const recent: RequestHandler = async (request, response, next) => {
  const session = await prisma.session.findUnique({
    where: { id: request.auth!.sessionId },
  });
  if (
    !session?.reauthenticatedAt ||
    session.reauthenticatedAt < new Date(Date.now() - 5 * 60000)
  )
    return sendError(
      response,
      403,
      "ADMIN_REAUTH_REQUIRED",
      "Confirm your password first",
    );
  next();
};
const wrapped =
  (handler: RequestHandler): RequestHandler =>
  async (req, res, next) => {
    try {
      await handler(req, res, next);
    } catch (error) {
      const item = error as { statusCode?: number };
      if (!item.statusCode || item.statusCode >= 500)
        console.error("[admin auth] request failed", {
          name: error instanceof Error ? error.name : "UnknownError",
          code:
            typeof (error as { code?: unknown })?.code === "string"
              ? (error as { code: string }).code
              : undefined,
        });
      if (item.statusCode)
        return sendError(
          res,
          item.statusCode,
          "ADMIN_AUTH_FAILED",
          (error as Error).message,
        );
      return sendError(
        res,
        503,
        "ADMIN_SECURITY_UNAVAILABLE",
        "Admin security is temporarily unavailable",
      );
    }
  };
adminAuthRouter.post(
  "/login",
  adminLimit("all"),
  adminLimit("login"),
  wrapped(async (req, res) => {
    const input = credentials.safeParse(req.body);
    if (!input.success) {
      sendError(
        res,
        400,
        "INVALID_REQUEST",
        "Enter a valid email and password",
      );
      return;
    }
    const user = await findUserByEmail(input.data.email);
    // Perform the password check even for non-admin accounts; never create a password-only admin session.
    const valid = user
      ? await verifyPassword(input.data.password, user.passwordHash)
      : await verifyPassword(input.data.password, await dummyPasswordHash);
    if (
      !valid ||
      !user ||
      user.role.code !== "SUPER_ADMIN" ||
      !accountIsActive(user) ||
      !user.emailVerifiedAt
    ) {
      await adminAudit("LOGIN_FAILED", undefined, input.data.email);
      throw adminError("Invalid email or password");
    }
    const token = await createSession(toAuthContext(user), true);
    setAdminCookie(res, ADMIN_COOKIE, token, 14400);
    setAdminCookie(res, ADMIN_CHALLENGE_COOKIE, "", 0);
    await adminAudit("LOGIN_SUCCEEDED", user.id);
    res.json({
      success: true,
      data: { user: toSafeUser(toAuthContext(user)) },
    });
  }),
);
adminAuthRouter.post(
  "/forgot-password",
  adminLimit("all"),
  adminLimit("reset"),
  wrapped(async (req, res) => {
    const input = emailSchema.safeParse(req.body);
    if (!input.success) {
      sendError(res, 400, "INVALID_REQUEST", "Enter a valid email address");
      return;
    }
    try {
      await requestPasswordReset(input.data.email, "ADMIN");
    } catch {
      await adminAudit("RECOVERY_DELIVERY_FAILED", undefined, input.data.email);
    }
    await adminAudit("RECOVERY_REQUESTED", undefined, input.data.email);
    res.json({
      success: true,
      data: {
        message:
          "If an active admin account exists, a reset code has been sent.",
      },
    });
  }),
);
adminAuthRouter.post(
  "/forgot-password/verify",
  adminLimit("all"),
  adminLimit("reset-code"),
  wrapped(async (req, res) => {
    const input = otpSchema.safeParse(req.body);
    if (!input.success) {
      sendError(
        res,
        400,
        "INVALID_REQUEST",
        "Enter your email and six-digit reset code",
      );
      return;
    }
    await verifyPasswordResetOtp(input.data.email, input.data.otp, "ADMIN");
    res.json({ success: true, data: { verified: true } });
  }),
);
adminAuthRouter.post(
  "/forgot-password/reset",
  adminLimit("all"),
  adminLimit("reset-code"),
  wrapped(async (req, res) => {
    const input = otpSchema
      .extend({ password: passwordSchema })
      .safeParse(req.body);
    if (!input.success) {
      sendError(
        res,
        400,
        "INVALID_REQUEST",
        "Use at least 12 characters with uppercase, lowercase, number and symbol",
      );
      return;
    }
    await resetPassword(
      input.data.email,
      input.data.otp,
      input.data.password,
      "ADMIN",
    );
    const user = await findUserByEmail(input.data.email);
    if (user)
      await prisma.adminChallenge.updateMany({
        where: { userId: user.id, consumedAt: null },
        data: { consumedAt: new Date() },
      });
    await adminAudit("PASSWORD_RESET", user?.id);
    setAdminCookie(res, ADMIN_COOKIE, "", 0);
    res.json({ success: true, data: { reset: true } });
  }),
);
adminAuthRouter.get(
  "/me",
  authenticate,
  requireRole("SUPER_ADMIN"),
  adminLimit("all"),
  async (req, res) => {
    res.json({ success: true, data: toSafeUser(req.auth!) });
  },
);
adminAuthRouter.post(
  "/logout",
  authenticate,
  requireRole("SUPER_ADMIN"),
  adminLimit("all"),
  wrapped(async (req, res) => {
    const token = readCookie(req, ADMIN_COOKIE);
    if (token) await revokeSession(token);
    setAdminCookie(res, ADMIN_COOKIE, "", 0);
    setAdminCookie(res, ADMIN_CHALLENGE_COOKIE, "", 0);
    await adminAudit("LOGOUT", req.auth!.userId);
    res.json({ success: true, data: {} });
  }),
);
adminAuthRouter.get(
  "/security",
  authenticate,
  requireRole("SUPER_ADMIN"),
  adminLimit("all"),
  async (req, res) => {
    const userId = req.auth!.userId;
    const sessions = await prisma.session.findMany({
      where: {
        userId,
        realm: "ADMIN",
        revokedAt: null,
        expiresAt: { gt: new Date() },
        lastSeenAt: { gt: new Date(Date.now() - 900000) },
      },
      select: {
        id: true,
        createdAt: true,
        lastSeenAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
    res.json({
      success: true,
      data: {
        sessions: sessions.map((session) => ({
          ...session,
          current: session.id === req.auth!.sessionId,
        })),
      },
    });
  },
);
adminAuthRouter.post(
  "/reauth",
  authenticate,
  requireRole("SUPER_ADMIN"),
  adminLimit("all"),
  adminLimit("reauth"),
  wrapped(async (req, res) => {
    const input = z
      .object({
        password: z.string().min(8).max(256),
      })
      .safeParse(req.body);
    if (!input.success) {
      sendError(res, 400, "INVALID_REQUEST", "Enter your password");
      return;
    }
    try {
      const token = await reauthenticateAdmin(
        req.auth!.userId,
        req.auth!.sessionId!,
        input.data.password,
      );
      setAdminCookie(res, ADMIN_COOKIE, token, 14400);
    } catch (error) {
      await adminAudit("REAUTH_FAILED", req.auth!.userId);
      throw error;
    }
    res.json({ success: true, data: {} });
  }),
);
adminAuthRouter.post(
  "/password",
  authenticate,
  requireRole("SUPER_ADMIN"),
  adminLimit("all"),
  recent,
  wrapped(async (req, res) => {
    const input = z.object({ password: passwordSchema }).safeParse(req.body);
    if (!input.success) {
      sendError(
        res,
        400,
        "INVALID_REQUEST",
        "Use at least 12 characters with uppercase, lowercase, number and symbol",
      );
      return;
    }
    const hash = await Bun.password.hash(input.data.password, {
      algorithm: "argon2id",
    });
    await prisma.$transaction([
      prisma.user.update({
        where: { id: req.auth!.userId },
        data: { passwordHash: hash },
      }),
      prisma.session.updateMany({
        where: { userId: req.auth!.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      prisma.adminChallenge.updateMany({
        where: { userId: req.auth!.userId, consumedAt: null },
        data: { consumedAt: new Date() },
      }),
    ]);
    await adminAudit("PASSWORD_CHANGED", req.auth!.userId);
    setAdminCookie(res, ADMIN_COOKIE, "", 0);
    res.json({ success: true, data: {} });
  }),
);
adminAuthRouter.delete(
  "/sessions/:id",
  authenticate,
  requireRole("SUPER_ADMIN"),
  adminLimit("all"),
  recent,
  wrapped(async (req, res) => {
    await prisma.session.updateMany({
      where: {
        id: String(req.params.id),
        userId: req.auth!.userId,
        realm: "ADMIN",
      },
      data: { revokedAt: new Date() },
    });
    await adminAudit("SESSION_REVOKED", req.auth!.userId);
    res.json({ success: true, data: {} });
  }),
);
adminAuthRouter.patch(
  "/profile",
  authenticate,
  requireRole("SUPER_ADMIN"),
  adminLimit("all"),
  wrapped(async (req, res) => {
    const input = z
      .object({
        firstName: z.string().trim().min(2).max(80),
        lastName: z.string().trim().min(2).max(80),
      })
      .safeParse(req.body);
    if (!input.success) {
      sendError(res, 400, "INVALID_REQUEST", "Enter your first and last names");
      return;
    }
    await prisma.user.update({
      where: { id: req.auth!.userId },
      data: input.data,
    });
    await adminAudit("PROFILE_UPDATED", req.auth!.userId);
    res.json({ success: true, data: {} });
  }),
);
adminAuthRouter.get(
  "/service-status",
  authenticate,
  requireRole("SUPER_ADMIN"),
  adminLimit("all"),
  wrapped(async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    const [pending, failed, jobs, events, inquiries] = await Promise.all([
      prisma.billingJob.count({ where: { completedAt: null } }),
      prisma.billingJob.count({
        where: {
          completedAt: null,
          attempts: { gt: 0 },
          lastError: { not: null },
        },
      }),
      prisma.billingJob.findMany({
        where: { completedAt: null, lastError: { not: null } },
        select: { id: true, kind: true, attempts: true, runAt: true },
        take: 10,
        orderBy: { runAt: "desc" },
      }),
      prisma.adminAuthEvent.findMany({
        select: { id: true, action: true, createdAt: true },
        take: 15,
        orderBy: { createdAt: "desc" },
      }),
      prisma.contactInquiry.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          phoneNumber: true,
          subject: true,
          message: true,
          createdAt: true,
        },
        take: 20,
        orderBy: { createdAt: "desc" },
      }),
    ]);
    res.json({
      success: true,
      data: {
        database: "Connected",
        checkedAt: new Date().toISOString(),
        integrations: [
          { name: "Email", configured: Boolean(environment.RELOOP_API_KEY) },
          {
            name: "Razorpay",
            configured: Boolean(
              environment.RAZORPAY_KEY_ID &&
              environment.RAZORPAY_KEY_SECRET &&
              environment.RAZORPAY_WEBHOOK_SECRET,
            ),
          },
          {
            name: "Storage",
            configured: Boolean(
              environment.SUPABASE_URL &&
              environment.SUPABASE_SERVICE_ROLE_KEY &&
              environment.SUPABASE_STORAGE_BUCKET,
            ),
          },
          {
            name: "Browser notifications",
            configured: Boolean(
              environment.WEB_PUSH_PUBLIC_KEY &&
              environment.WEB_PUSH_PRIVATE_KEY,
            ),
          },
        ],
        pending,
        failed,
        jobs,
        events,
        inquiries,
      },
    });
  }),
);
