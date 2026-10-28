import type { RequestHandler } from "express";
import { environment } from "../config/env.js";
import {
  AUTH_COOKIE,
  ADMIN_COOKIE,
  ADMIN_CHALLENGE_COOKIE,
  readCookie,
} from "../utils/cookies.js";
import { sendError } from "../utils/api-response.js";

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

export const requireSameOrigin: RequestHandler = (request, response, next) => {
  if (safeMethods.has(request.method)) return next();
  // Bearer-only API clients do not rely on ambient browser cookies.
  const adminAuth = (request.originalUrl ?? "").startsWith(
    "/api/super-admin/auth/",
  );
  if (
    !adminAuth &&
    ![AUTH_COOKIE, ADMIN_COOKIE, ADMIN_CHALLENGE_COOKIE].some((name) =>
      readCookie(request, name),
    )
  )
    return next();
  const origin = request.get("origin");
  if (origin !== new URL(environment.CORS_ORIGIN).origin)
    return sendError(
      response,
      403,
      "INVALID_ORIGIN",
      "Request origin is not allowed",
    );
  return next();
};
