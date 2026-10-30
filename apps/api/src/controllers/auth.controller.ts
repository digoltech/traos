import type { Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import {
  AUTH_COOKIE,
  clearAuthCookie,
  readCookie,
  setAuthCookie,
} from "../utils/cookies.js";
import { sendError } from "../utils/api-response.js";
import {
  standardRoleNames,
  standardRoleDescriptions,
} from "@traos/shared/team-access";
import {
  createSession,
  findUserByEmail,
  toAuthContext,
  toSafeUser,
  verifyPassword,
  registerUser,
  completeOnboarding,
  requestPasswordReset,
  verifyPasswordResetOtp,
  resetPassword,
  createEmailVerificationToken,
  verifyEmail,
  acceptInvitation,
  revokeSession,
  resendEmailVerification,
  accountIsActive,
} from "../services/auth.service.js";
import { enqueueBillingJob } from "../services/billing.service.js";
import { sendRegistrationConfirmation } from "../services/email.service.js";
import { environment } from "../config/env.js";
import { startLoginMfa } from "../services/account-security.service.js";

const loginSchema = z.object({
  email: z
    .string()
    .email()
    .transform((value) => value.toLowerCase()),
  password: z.string().min(8),
});
const registerSchema = z
  .object({
    firstName: z.string().trim().min(2),
    lastName: z.string().trim().min(2),
    email: z
      .string()
      .email()
      .transform((value) => value.toLowerCase()),
    password: z.string().min(8),
    confirmPassword: z.string(),
    planSlug: z
      .string()
      .regex(/^[a-z0-9-]+$/)
      .max(80)
      .default("plus"),
    interval: z.enum(["monthly", "yearly"]).default("monthly"),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });
const onboardingSchema = z.object({
  agencyName: z.string().trim().min(2),
  branchName: z.string().trim().min(2),
  phone: z.string().trim().optional(),
});
const resetRequestSchema = z.object({
  email: z
    .string()
    .email()
    .transform((value) => value.toLowerCase()),
});
const otpSchema = resetRequestSchema.extend({
  otp: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
});
const resetPasswordSchema = otpSchema.extend({
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export async function login(request: Request, response: Response) {
  const result = loginSchema.safeParse(request.body);
  if (!result.success)
    return sendError(
      response,
      400,
      "INVALID_REQUEST",
      "Enter a valid email and password",
    );
  const user = await findUserByEmail(result.data.email);
  if (
    !user ||
    !accountIsActive(user) ||
    user.role.code === "SUPER_ADMIN" ||
    !(await verifyPassword(result.data.password, user.passwordHash))
  )
    return sendError(
      response,
      401,
      "INVALID_CREDENTIALS",
      "Invalid email or password",
    );
  const context = toAuthContext(user);
  const secondFactor = await startLoginMfa(user.id);
  if (secondFactor)
    return response.json({ success: true, data: { mfa: secondFactor } });
  setAuthCookie(response, await createSession(context), context.role);
  return response.json({ success: true, data: { user: toSafeUser(context) } });
}

export async function register(request: Request, response: Response) {
  const result = registerSchema.safeParse(request.body);
  if (!result.success)
    return sendError(
      response,
      400,
      "INVALID_REQUEST",
      "Complete all registration fields with valid values",
    );
  try {
    const user = await registerUser(result.data);
    const context = toAuthContext(user);
    const verificationToken = await createEmailVerificationToken(user.id);
    const verificationUrl = `${environment.WEB_URL}/auth/verify-email?token=${encodeURIComponent(verificationToken)}`;
    await enqueueBillingJob(`registration:${user.id}`, "REGISTRATION", {
      email: user.email,
      firstName: user.firstName,
      verificationUrl,
    });
    setAuthCookie(response, await createSession(context), context.role);
    return response
      .status(201)
      .json({ success: true, data: { user: toSafeUser(context) } });
  } catch (error) {
    const item = error as { statusCode?: number; code?: string };
    return sendError(
      response,
      item.statusCode ?? 500,
      item.code ?? "INTERNAL_SERVER_ERROR",
      error instanceof Error ? error.message : "Unable to register",
    );
  }
}

export async function confirmEmail(request: Request, response: Response) {
  const parsed = z.string().min(20).safeParse(request.body?.token);
  if (!parsed.success)
    return sendError(
      response,
      400,
      "INVALID_REQUEST",
      "A valid confirmation token is required",
    );
  const token = parsed.data;
  try {
    const result = await verifyEmail(token);
    return response.json({
      success: true,
      data: { verified: true, ...result },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      return sendError(
        response,
        409,
        "CONFLICT",
        "This email address is already in use",
      );
    return sendError(
      response,
      400,
      "EMAIL_VERIFICATION_FAILED",
      error instanceof Error ? error.message : "Unable to verify email",
    );
  }
}

export async function invitationDetails(request: Request, response: Response) {
  const token = z.string().min(20).parse(request.params.token);
  try {
    const { prisma } = await import("../config/prisma.js");
    const crypto = await import("node:crypto");
    const invitation = await prisma.invitation.findUnique({
      where: {
        tokenHash: crypto.createHash("sha256").update(token).digest("hex"),
      },
      select: {
        email: true,
        firstName: true,
        lastName: true,
        agency: { select: { name: true } },
        branch: { select: { name: true } },
        role: { select: { code: true, name: true } },
        acceptedAt: true,
        expiresAt: true,
      },
    });
    if (
      !invitation ||
      invitation.acceptedAt ||
      invitation.expiresAt <= new Date()
    )
      return sendError(
        response,
        404,
        "INVITATION_NOT_FOUND",
        "This invitation is invalid or expired",
      );
    return response.json({
      success: true,
      data: {
        email: invitation.email,
        firstName: invitation.firstName,
        lastName: invitation.lastName,
        agencyName: invitation.agency.name,
        branchName: invitation.branch?.name ?? null,
        roleName:
          standardRoleNames[invitation.role.code] ?? invitation.role.name,
        roleDescription:
          standardRoleDescriptions[invitation.role.code] ??
          "Custom access is managed by the agency owner.",
      },
    });
  } catch (error) {
    return sendError(
      response,
      404,
      "INVITATION_NOT_FOUND",
      error instanceof Error ? error.message : "Invitation not found",
    );
  }
}

export async function acceptInvitationController(
  request: Request,
  response: Response,
) {
  const result = z
    .object({ token: z.string().min(20), password: z.string().min(8) })
    .safeParse(request.body);
  if (!result.success)
    return sendError(
      response,
      400,
      "INVALID_REQUEST",
      "Provide a valid invitation and a password with at least 8 characters",
    );
  try {
    const context = await acceptInvitation(
      result.data.token,
      result.data.password,
    );
    setAuthCookie(response, await createSession(context), context.role);
    return response.json({
      success: true,
      data: { user: toSafeUser(context) },
    });
  } catch (error) {
    return sendError(
      response,
      400,
      "INVITATION_FAILED",
      error instanceof Error ? error.message : "Unable to accept invitation",
    );
  }
}

export async function onboarding(request: Request, response: Response) {
  const result = onboardingSchema.safeParse(request.body);
  if (!result.success)
    return sendError(
      response,
      400,
      "INVALID_REQUEST",
      "Complete the onboarding fields with valid values",
    );
  try {
    const context = await completeOnboarding(request.auth!.userId, result.data);
    return response.json({
      success: true,
      data: { user: toSafeUser(context) },
    });
  } catch (error) {
    return sendError(
      response,
      400,
      "ONBOARDING_FAILED",
      error instanceof Error ? error.message : "Unable to complete onboarding",
    );
  }
}

export async function forgotPassword(request: Request, response: Response) {
  const result = resetRequestSchema.safeParse(request.body);
  if (!result.success)
    return sendError(
      response,
      400,
      "INVALID_REQUEST",
      "Enter a valid email address",
    );
  try {
    await requestPasswordReset(result.data.email);
    return response.json({
      success: true,
      data: { message: "If an account exists, a reset code has been sent." },
    });
  } catch {
    return sendError(
      response,
      503,
      "EMAIL_UNAVAILABLE",
      "Password reset email could not be sent right now",
    );
  }
}

export async function confirmResetOtp(request: Request, response: Response) {
  const result = otpSchema.safeParse(request.body);
  if (!result.success)
    return sendError(
      response,
      400,
      "INVALID_REQUEST",
      "Enter your email and 6-digit code",
    );
  try {
    await verifyPasswordResetOtp(result.data.email, result.data.otp);
    return response.json({ success: true, data: { verified: true } });
  } catch (error) {
    const item = error as { statusCode?: number; code?: string };
    return sendError(
      response,
      item.statusCode ?? 400,
      item.code ?? "INVALID_OTP",
      error instanceof Error
        ? error.message
        : "The reset code is invalid or expired",
    );
  }
}

export async function changePassword(request: Request, response: Response) {
  const result = resetPasswordSchema.safeParse(request.body);
  if (!result.success)
    return sendError(
      response,
      400,
      "INVALID_REQUEST",
      "Enter your email, code, and a valid new password",
    );
  try {
    await resetPassword(
      result.data.email,
      result.data.otp,
      result.data.password,
    );
    return response.json({ success: true, data: { reset: true } });
  } catch (error) {
    const item = error as { statusCode?: number; code?: string };
    return sendError(
      response,
      item.statusCode ?? 400,
      item.code ?? "RESET_FAILED",
      error instanceof Error ? error.message : "Unable to reset password",
    );
  }
}

export function me(request: Request, response: Response) {
  if (!request.auth)
    return sendError(
      response,
      401,
      "UNAUTHENTICATED",
      "Authentication is required",
    );
  return response.json({ success: true, data: toSafeUser(request.auth) });
}

export async function resendVerification(request: Request, response: Response) {
  const pending = await resendEmailVerification(request.auth!.userId);
  if (pending) {
    const verificationUrl = `${environment.WEB_URL}/auth/verify-email?token=${encodeURIComponent(pending.token)}`;
    await sendRegistrationConfirmation({
      email: pending.user.email,
      firstName: pending.user.firstName,
      verificationUrl,
    });
  }
  return response.json({
    success: true,
    data: { sent: Boolean(pending), alreadyVerified: !pending },
  });
}

export async function logout(request: Request, response: Response) {
  const token = readCookie(request, AUTH_COOKIE);
  if (token) await revokeSession(token);
  clearAuthCookie(response);
  return response.json({ success: true, data: { loggedOut: true } });
}
