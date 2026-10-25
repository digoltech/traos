import type { RequestHandler } from "express";
import { prisma } from "../config/prisma.js";
import { digest } from "../services/admin-crypto.js";
import { sendError } from "../utils/api-response.js";
import { readCookie, ADMIN_CHALLENGE_COOKIE } from "../utils/cookies.js";
export async function adminAudit(
  action: string,
  userId?: string,
  identifier?: string,
) {
  await prisma.adminAuthEvent.create({
    data: {
      action,
      userId,
      identifierHash: identifier ? digest(identifier) : null,
    },
  });
}
export async function consumeAdminLimit(
  scope: string,
  identifier: string,
  max: number,
  windowMs: number,
  now = Date.now(),
) {
  const bucket = Math.floor(now / windowMs),
    expiresAt = new Date((bucket + 1) * windowMs);
  const key = digest(scope + ":" + identifier + ":" + bucket);
  const rows = await prisma.$queryRaw<
    { count: number }[]
  >`INSERT INTO "AdminRateLimit" ("key", "count", "expiresAt") VALUES (${key}, 1, ${expiresAt}) ON CONFLICT ("key") DO UPDATE SET "count" = LEAST("AdminRateLimit"."count" + 1, ${max + 1}) RETURNING "count"`;
  return {
    allowed: rows[0]!.count <= max,
    retryAfter: Math.max(1, Math.ceil((expiresAt.getTime() - now) / 1000)),
  };
}
export function adminLimit(
  kind: "all" | "login" | "mfa" | "reset" | "reset-code",
  consume = consumeAdminLimit,
): RequestHandler {
  return async (request, response, next) => {
    try {
      const ip = request.ip ?? "unknown";
      const account =
        typeof request.body?.email === "string"
          ? request.body.email.trim().toLowerCase().slice(0, 254)
          : "unknown";
      const limits: [string, string, number, number][] =
        kind === "all"
          ? [["all-ip", ip, 60, 900000]]
          : kind === "login"
            ? [
                ["login-ip", ip, 10, 900000],
                ["login-account", account, 5, 900000],
              ]
            : kind === "reset"
              ? [
                  ["reset-ip", ip, 5, 3600000],
                  ["reset-account", account, 3, 3600000],
                ]
              : kind === "reset-code"
                ? [
                    ["reset-code-ip", ip, 10, 900000],
                    ["reset-code-account", account, 5, 900000],
                  ]
                : [];
      if (kind === "mfa") {
        const token = readCookie(request, ADMIN_CHALLENGE_COOKIE);
        const challenge = token
          ? await prisma.adminChallenge.findUnique({
              where: { tokenHash: digest(token) },
            })
          : null;
        limits.push(
          ["mfa-challenge", token ?? ip, 5, 900000],
          [
            "mfa-account",
            request.auth?.userId ?? challenge?.userId ?? ip,
            10,
            900000,
          ],
        );
      }
      let retryAfter = 0;
      for (const [scope, id, max, windowMs] of limits) {
        const result = await consume(scope, id, max, windowMs);
        if (!result.allowed)
          retryAfter = Math.max(retryAfter, result.retryAfter);
      }
      if (retryAfter) {
        await adminAudit(
          "RATE_LIMITED_" + kind.toUpperCase(),
          request.auth?.userId,
          ip,
        );
        response.setHeader("Retry-After", retryAfter);
        return sendError(
          response,
          429,
          "ADMIN_RATE_LIMITED",
          "Too many attempts. Please try again later.",
        );
      }
      return next();
    } catch {
      return sendError(
        response,
        503,
        "ADMIN_SECURITY_UNAVAILABLE",
        "Admin security is temporarily unavailable",
      );
    }
  };
}
