import type { NextFunction, Request, Response } from "express";
import {
  verifySession,
  toAuthContext,
  accountIsActive,
} from "../services/auth.service.js";
import { AUTH_COOKIE, ADMIN_COOKIE, readCookie } from "../utils/cookies.js";
import { sendError } from "../utils/api-response.js";
import { canAccessTenant } from "./tenant-policy.js";
import { billingAllowsOperations } from "../services/billing-policy.js";

export async function authenticate(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  // Routers may overlap (for example booking payments). Authenticate once per request,
  // while retaining a fresh database session/permission check on every new request.
  if (request.auth) return enforceBillingBoundary(request, response, next);
  try {
    const adminToken = readCookie(request, ADMIN_COOKIE);
    const customerToken =
      readCookie(request, AUTH_COOKIE) ?? readBearerToken(request);
    const adminRoute =
      /^\/api\/(super-admin|admin|platform)(\/|$)/.test(request.originalUrl) ||
      request.get("X-Auth-Realm") === "ADMIN";
    const token = adminRoute ? adminToken : (customerToken ?? adminToken);
    const realm =
      token && token === adminToken && (adminRoute || !customerToken)
        ? "ADMIN"
        : "CUSTOMER";
    if (!token)
      return sendError(
        response,
        401,
        "UNAUTHENTICATED",
        "Authentication is required",
      );
    const user = await verifySession(token, realm);
    if (!user || !accountIsActive(user))
      return sendError(
        response,
        401,
        "INVALID_SESSION",
        "Authentication is invalid or expired",
      );
    request.auth = toAuthContext(user);
    if (
      !request.auth.emailVerified &&
      !["/me", "/verify-email/resend"].includes(request.path)
    )
      return sendError(
        response,
        403,
        "EMAIL_VERIFICATION_REQUIRED",
        "Verify your email address to continue",
      );
    return enforceBillingBoundary(request, response, next);
  } catch {
    return sendError(
      response,
      401,
      "INVALID_SESSION",
      "Authentication is invalid or expired",
    );
  }
}

function enforceBillingBoundary(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  const ownerSetup =
    request.method === "POST" &&
    request.originalUrl.split("?")[0].replace(/\/$/, "") ===
      "/api/auth/onboarding" &&
    request.auth?.role === "AGENCY_ADMIN" &&
    request.auth.emailVerified === true &&
    request.auth.onboardingCompleted === false;
  if (
    request.auth?.role !== "SUPER_ADMIN" &&
    request.auth?.billingAccess &&
    !billingAllowsOperations(request.auth.billingAccess) &&
    !billingRecoveryRoute(request.originalUrl) &&
    !ownerSetup
  )
    return sendError(
      response,
      402,
      "SUBSCRIPTION_REQUIRED",
      request.auth.role === "AGENCY_ADMIN"
        ? "Open billing to authorize or renew your subscription"
        : "Your agency subscription needs attention. Contact your agency owner.",
    );
  return enforcePlatformMutationBoundary(request, response, next);
}

const platformMutationAllowlist = [
  ["POST", /^\/api\/super-admin\/auth\//],
  ["DELETE", /^\/api\/super-admin\/auth\/sessions\//],
  ["PATCH", /^\/api\/super-admin\/auth\/profile$/],
  ["POST", /^\/api\/notifications\/push\/(subscriptions|test)$/],
  ["DELETE", /^\/api\/notifications\/push\/subscriptions$/],
  ["POST", /^\/api\/admin\/billing\/(plans|prices)$/],
  ["POST", /^\/api\/auth\/(logout|verify-email\/resend)$/],
  ["PATCH", /^\/api\/auth\/profile$/],
  ["POST", /^\/api\/agencies$/],
  ["PATCH", /^\/api\/agencies\/[^/]+$/],
  ["DELETE", /^\/api\/agencies\/[^/]+$/],
  ["POST", /^\/api\/agencies\/[^/]+\/restore$/],
  ["PUT", /^\/api\/admin\/agencies\/[^/]+\/subscription$/],
  ["POST", /^\/api\/subscription\/invoices$/],
  ["POST", /^\/api\/subscription\/invoices\/[^/]+\/paid$/],
  ["POST", /^\/api\/privacy\/requests\/[^/]+\/review$/],
  ["PUT", /^\/api\/notifications\/preferences$/],
  ["POST", /^\/api\/notifications\/[^/]+\/(read|unread)$/],
  ["DELETE", /^\/api\/notifications\/[^/]+$/],
] as const;

export function billingRecoveryRoute(url: string) {
  const path = url.split("?")[0];
  return /^\/api\/(billing(?:\/|$)|notifications(?:\/|$)|auth\/(?:me|logout|profile(?:\/|$)|verify-email(?:\/|$)|forgot-password(?:\/|$)))/.test(
    path,
  );
}

export function isPlatformMutationAllowed(method: string, path: string) {
  const normalizedMethod = method.toUpperCase();
  if (["GET", "HEAD", "OPTIONS"].includes(normalizedMethod)) return true;
  const normalizedPath = path.split("?")[0].replace(/\/$/, "");
  return platformMutationAllowlist.some(
    ([allowedMethod, pattern]) =>
      allowedMethod === normalizedMethod && pattern.test(normalizedPath),
  );
}

function enforcePlatformMutationBoundary(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  if (
    request.auth?.role === "SUPER_ADMIN" &&
    !isPlatformMutationAllowed(request.method, request.originalUrl)
  )
    return sendError(
      response,
      403,
      "PLATFORM_OPERATION_READ_ONLY",
      "Platform administrators have read-only access to agency operations",
    );
  return next();
}

function readBearerToken(request: Request) {
  const value = request.headers.authorization;
  return value?.startsWith("Bearer ") ? value.slice(7) : undefined;
}

export function requireRole(...roles: string[]) {
  return (request: Request, response: Response, next: NextFunction) => {
    if (!request.auth)
      return sendError(
        response,
        401,
        "UNAUTHENTICATED",
        "Authentication is required",
      );
    if (!roles.includes(request.auth.role))
      return sendError(
        response,
        403,
        "FORBIDDEN",
        "You do not have access to this resource",
      );
    return next();
  };
}

export function requirePermission(permission: string) {
  return (request: Request, response: Response, next: NextFunction) => {
    if (!request.auth)
      return sendError(
        response,
        401,
        "UNAUTHENTICATED",
        "Authentication is required",
      );
    if (
      request.auth.role !== "SUPER_ADMIN" &&
      !request.auth.permissions.includes(permission)
    )
      return sendError(
        response,
        403,
        "FORBIDDEN",
        "You do not have permission to perform this action",
      );
    return next();
  };
}

export function requireTenantAccess(
  getTarget: (request: Request) => { agencyId?: string; branchId?: string },
) {
  return (request: Request, response: Response, next: NextFunction) => {
    if (!request.auth)
      return sendError(
        response,
        401,
        "UNAUTHENTICATED",
        "Authentication is required",
      );
    const target = getTarget(request);
    if (
      !target.agencyId ||
      !canAccessTenant(request.auth, target.agencyId, target.branchId)
    )
      return sendError(
        response,
        403,
        "FORBIDDEN",
        "You do not have access to this agency or branch",
      );
    return next();
  };
}
