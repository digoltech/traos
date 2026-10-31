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
  revokeSession,
  requestPasswordReset,
  verifyPasswordResetOtp,
  resetPassword,
} from "../services/auth.service.js";
import {
  beginChallenge,
  completeChallenge,
  checkAdmin,
  reauthenticateAdmin,
  adminError,
} from "../services/admin-auth.service.js";
import { digest, recoveryCodes } from "../services/admin-crypto.js";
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
const codeSchema = z.object({
  code: z.string().regex(/^(\d{6}|[a-f0-9]{32})$/),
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
      "Confirm your password and authenticator code first",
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
      user.status !== "ACTIVE" ||
      !user.emailVerifiedAt
    ) {
      await adminAudit("LOGIN_FAILED", undefined, input.data.email);
      throw adminError("Invalid email or password");
    }
    const challenge = await beginChallenge(
      user.id,
      user.email,
      false,
      user.passwordHash,
    );
    setAdminCookie(res, ADMIN_CHALLENGE_COOKIE, challenge.token, 300);
    await adminAudit("PASSWORD_VERIFIED", user.id);
    res.json({
      success: true,
      data: {
        enrollment: challenge.enrollment,
        secret: challenge.secret,
        qr: challenge.qr,
      },
    });
  }),
);
adminAuthRouter.post(
  "/mfa/verify",
  adminLimit("all"),
  adminLimit("mfa"),
  wrapped(async (req, res) => {
    const input = codeSchema.safeParse(req.body);
    const token = readCookie(req, ADMIN_CHALLENGE_COOKIE);
    if (!input.success || !token) {
      sendError(
        res,
        400,
        "INVALID_REQUEST",
        "Enter a valid authenticator or recovery code",
      );
      return;
    }
    try {
      const result = await completeChallenge(token, input.data.code);
      setAdminCookie(res, ADMIN_COOKIE, result.token, 14400);
      setAdminCookie(res, ADMIN_CHALLENGE_COOKIE, "", 0);
      res.json({
        success: true,
        data: { user: toSafeUser(result.context), recoveryCodes: result.codes },
      });
    } catch (error) {
      await adminAudit("MFA_FAILED", undefined, digest(token));
      throw error;
    }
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
    const [credential, sessions] = await Promise.all([
      prisma.adminCredential.findUnique({ where: { userId } }),
      prisma.session.findMany({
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
      }),
    ]);
    res.json({
      success: true,
      data: {
        mfaEnabled: Boolean(credential),
        recoveryCodesRemaining: credential?.recoveryHashes.length ?? 0,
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
  adminLimit("mfa"),
  wrapped(async (req, res) => {
    const input = z
      .object({
        password: z.string().min(8).max(256),
        code: z.string().regex(/^\d{6}$/),
      })
      .safeParse(req.body);
    if (!input.success) {
      sendError(
        res,
        400,
        "INVALID_REQUEST",
        "Enter your password and authenticator code",
      );
      return;
    }
    try {
      const token = await reauthenticateAdmin(
        req.auth!.userId,
        req.auth!.sessionId!,
        input.data.password,
        input.data.code,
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
  "/recovery-codes",
  authenticate,
  requireRole("SUPER_ADMIN"),
  adminLimit("all"),
  recent,
  wrapped(async (req, res) => {
    const recovery = recoveryCodes();
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${req.auth!.userId} FOR UPDATE`;
      await tx.adminCredential.update({
        where: { userId: req.auth!.userId },
        data: { recoveryHashes: recovery.hashes, version: { increment: 1 } },
      });
    });
    await adminAudit("RECOVERY_CODES_REGENERATED", req.auth!.userId);
    res.json({ success: true, data: { recoveryCodes: recovery.codes } });
  }),
);
adminAuthRouter.post(
  "/mfa/replace",
  authenticate,
  requireRole("SUPER_ADMIN"),
  adminLimit("all"),
  recent,
  wrapped(async (req, res) => {
    const user = await checkAdmin(req.auth!.userId);
    const challenge = await beginChallenge(user.id, user.email, true);
    setAdminCookie(res, ADMIN_CHALLENGE_COOKIE, challenge.token, 300);
    res.json({
      success: true,
      data: { enrollment: true, secret: challenge.secret, qr: challenge.qr },
    });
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
    const [pending, failed, jobs, events] = await Promise.all([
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
      },
    });
  }),
);
