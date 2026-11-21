import type { Request, Response } from "express";
import { environment } from "../config/env.js";

export const AUTH_COOKIE = "traos_session";

export function readCookie(request: Request, name: string) {
  const header = request.headers.cookie;
  if (!header) return undefined;
  const value = header
    .split(";")
    .find((part) => part.trim().startsWith(`${name}=`));
  if (!value) return undefined;
  try {
    return decodeURIComponent(value.trim().slice(name.length + 1));
  } catch {
    return undefined;
  }
}

function cookieAttributes(production: boolean) {
  const domain = environment.COOKIE_DOMAIN
    ? `; Domain=${environment.COOKIE_DOMAIN}`
    : "";
  return `Path=/; HttpOnly; SameSite=Lax${domain}${production ? "; Secure" : ""}`;
}

export function authCookieValue(
  token: string,
  role: string,
  production: boolean,
) {
  return `${AUTH_COOKIE}=${encodeURIComponent(token)}; ${cookieAttributes(production)}; Max-Age=${role === "SUPER_ADMIN" ? 28800 : 86400}`;
}

export function setAuthCookie(response: Response, token: string, role: string) {
  response.setHeader(
    "Set-Cookie",
    authCookieValue(token, role, environment.NODE_ENV === "production"),
  );
}

export function clearAuthCookie(response: Response) {
  response.setHeader(
    "Set-Cookie",
    `${AUTH_COOKIE}=; ${cookieAttributes(environment.NODE_ENV === "production")}; Max-Age=0`,
  );
}

export const ADMIN_COOKIE = "traos_admin_session";
export const ADMIN_CHALLENGE_COOKIE = "traos_admin_challenge";
export function setAdminCookie(
  response: Response,
  name: string,
  token: string,
  seconds: number,
) {
  const domain = environment.COOKIE_DOMAIN
    ? `; Domain=${environment.COOKIE_DOMAIN}`
    : "";
  response.append(
    "Set-Cookie",
    name +
      "=" +
      encodeURIComponent(token) +
      "; Path=/; HttpOnly; SameSite=Strict" +
      domain +
      (environment.NODE_ENV === "production" ? "; Secure" : "") +
      "; Max-Age=" +
      seconds,
  );
}
