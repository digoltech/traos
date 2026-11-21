// Run separately against the migrated, disposable local database.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { Server } from "node:http";

const connection = process.env.SECURITY_TEST_DATABASE_URL;
if (
  !connection ||
  !["127.0.0.1", "localhost"].includes(new URL(connection).hostname) ||
  new URL(connection).pathname !== "/Traos_security"
)
  throw new Error("Use a disposable local Traos_security database");

process.env.DATABASE_URL = connection;
process.env.DOTENV_CONFIG_PATH = ".security-tests-no-env";
process.env.JWT_SECRET =
  "disposable-admin-security-secret-at-least-32-characters";
process.env.ADMIN_MFA_ENCRYPTION_KEY = "11".repeat(32);
process.env.WEB_URL = "http://localhost:3000";
process.env.COOKIE_DOMAIN = ".digoltech.com";
process.env.NODE_ENV = "test";
for (const name of [
  "RELOOP_API_KEY",
  "RAZORPAY_KEY_ID",
  "RAZORPAY_KEY_SECRET",
  "RAZORPAY_WEBHOOK_SECRET",
])
  delete process.env[name];

const { prisma } = await import("../src/config/prisma.js");
const auth = await import("../src/services/auth.service.js");
const password = "Synthetic-Admin-2026!";
const clientIp = "198.18.12.34";
let userId: string;
let email: string;
let base: string;
let server: Server;
let adminToken: string;

function cookie(response: Response, name: string) {
  return (
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith(name + "="))
      ?.split(";")[0]
      ?.slice(name.length + 1) ?? ""
  );
}

async function call(
  path: string,
  body?: unknown,
  cookieValue?: string,
  extra: Record<string, string> = {},
) {
  return fetch(base + "/api" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Origin: "http://localhost:3000",
      "X-Forwarded-For": clientIp,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(cookieValue ? { Cookie: cookieValue } : {}),
      ...extra,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeAll(async () => {
  const role = await prisma.role.upsert({
    where: { code: "SUPER_ADMIN" },
    update: {},
    create: { code: "SUPER_ADMIN", name: "Super admin", scope: "PLATFORM" },
  });
  email = "admin-" + globalThis.crypto.randomUUID() + "@security.invalid";
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash: await auth.hashPassword(password),
      firstName: "Synthetic",
      lastName: "Admin",
      roleId: role.id,
      emailVerifiedAt: new Date(),
      onboardingCompleted: true,
    },
  });
  userId = user.id;
  // Password sign-in must not read or decrypt an existing MFA credential.
  await prisma.adminCredential.create({
    data: {
      userId,
      encryptedSecret: "unreadable-legacy-credential",
      recoveryHashes: [],
    },
  });
  const { app } = await import("../src/app.js");
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw Error("No port");
  base = "http://127.0.0.1:" + address.port;
}, 30_000);

afterAll(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (userId) {
    await prisma.adminChallenge.deleteMany({ where: { userId } });
    await prisma.adminCredential.deleteMany({ where: { userId } });
    await prisma.adminAuthEvent.deleteMany({ where: { userId } });
    await prisma.securityEvent.deleteMany({ where: { userId } });
    await prisma.user.delete({ where: { id: userId } });
  }
  await prisma.$disconnect();
});

describe("password-only super-admin authentication", () => {
  test("customer login and customer sessions cannot grant admin access", async () => {
    const response = await call("/auth/login", { email, password });
    expect(response.status).toBe(401);
    expect(cookie(response, "traos_session")).toBe("");
    await expect(
      auth.createSession(
        auth.toAuthContext((await auth.findUserById(userId))!),
      ),
    ).rejects.toThrow("Admin session is required");
  });

  test("password signs in despite an unreadable legacy MFA credential", async () => {
    const response = await call("/super-admin/auth/login", { email, password });
    expect(response.status).toBe(200);
    expect((await response.json()).data.user.role).toBe("SUPER_ADMIN");
    expect(cookie(response, "traos_admin_challenge")).toBe("");
    expect(response.headers.getSetCookie().join(";")).toContain(
      "Domain=.digoltech.com",
    );
    adminToken = cookie(response, "traos_admin_session");
    expect(adminToken).not.toBe("");
    expect(
      (
        await call(
          "/super-admin/auth/me",
          undefined,
          "traos_admin_session=" + adminToken,
        )
      ).status,
    ).toBe(200);
    const sessions = await prisma.session.findMany({ where: { userId } });
    expect(
      sessions.some(
        (session) => session.realm === "ADMIN" && !session.mfaVerifiedAt,
      ),
    ).toBe(true);
  });

  test("MFA endpoints are no longer available", async () => {
    for (const path of ["/mfa/verify", "/mfa/replace", "/recovery-codes"]) {
      const response = await call(
        "/super-admin/auth" + path,
        {},
        "traos_admin_session=" + adminToken,
      );
      expect(response.status).toBe(404);
    }
  });

  test("password-only reauthentication rotates the admin session", async () => {
    const stale = await auth.createSession(
      auth.toAuthContext((await auth.findUserById(userId))!),
      true,
      false,
    );
    const blocked = await call(
      "/super-admin/auth/password",
      { password: "Another-Synthetic-2026!" },
      "traos_admin_session=" + stale,
    );
    expect(blocked.status).toBe(403);
    const wrong = await call(
      "/super-admin/auth/reauth",
      { password: "wrong-password" },
      "traos_admin_session=" + stale,
    );
    expect(wrong.status).toBe(401);
    const response = await call(
      "/super-admin/auth/reauth",
      { password },
      "traos_admin_session=" + stale,
    );
    expect(response.status).toBe(200);
    const fresh = cookie(response, "traos_admin_session");
    expect(fresh).not.toBe(stale);
    expect(
      (
        await call(
          "/super-admin/auth/me",
          undefined,
          "traos_admin_session=" + stale,
        )
      ).status,
    ).toBe(401);
    const security = await call(
      "/super-admin/auth/security",
      undefined,
      "traos_admin_session=" + fresh,
    );
    expect(security.status).toBe(200);
    const state = (await security.json()).data;
    expect(
      state.sessions.some((session: { current: boolean }) => session.current),
    ).toBe(true);
    expect(state).not.toHaveProperty("mfaEnabled");
    adminToken = fresh;
  });

  test("wrong password and foreign origins cannot sign in", async () => {
    const wrong = await call("/super-admin/auth/login", {
      email,
      password: "wrong-password",
    });
    expect(wrong.status).toBe(401);
    expect(cookie(wrong, "traos_admin_session")).toBe("");
    const foreign = await fetch(base + "/api/super-admin/auth/login", {
      method: "POST",
      headers: {
        Origin: "https://foreign.invalid",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    });
    expect(foreign.status).toBe(403);
  });
});
