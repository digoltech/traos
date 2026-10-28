// Run separately against the migrated, disposable local database.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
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
process.env.NODE_ENV = "test";
for (const name of [
  "RELOOP_API_KEY",
  "RAZORPAY_KEY_ID",
  "RAZORPAY_KEY_SECRET",
  "RAZORPAY_WEBHOOK_SECRET",
  "SMS_PROVIDER_URL",
  "SMS_PROVIDER_TOKEN",
  "WHATSAPP_PROVIDER_URL",
  "WHATSAPP_PROVIDER_TOKEN",
])
  delete process.env[name];
const { prisma } = await import("../src/config/prisma.js");
const auth = await import("../src/services/auth.service.js");
const admin = await import("../src/services/admin-auth.service.js");
const crypto = await import("../src/services/admin-crypto.js");
const { consumeAdminLimit, adminLimit } =
  await import("../src/middleware/admin-rate-limit.js");
const password = "Synthetic-Admin-2026!";
const clientIp =
  "198.18." +
  Math.floor(Math.random() * 254) +
  "." +
  Math.floor(Math.random() * 254);
let userId: string,
  email: string,
  base: string,
  server: Server,
  adminToken: string,
  secret: string,
  codes: string[],
  challengeToken: string;
const cookie = (response: Response, name: string) =>
  response.headers
    .getSetCookie()
    .find((value) => value.startsWith(name + "="))
    ?.split(";")[0]
    ?.slice(name.length + 1) ?? "";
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
  const { app } = await import("../src/app.js");
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw Error("No port");
  base = "http://127.0.0.1:" + addr.port;
}, 30000);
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
describe("isolated admin authentication", () => {
  test("customer login and direct session creation cannot grant admin access", async () => {
    const response = await call("/auth/login", { email, password });
    expect(response.status).toBe(401);
    expect(cookie(response, "traos_session")).toBe("");
    await expect(
      auth.createSession(
        auth.toAuthContext((await auth.findUserById(userId))!),
      ),
    ).rejects.toThrow("MFA");
  });
  test("password grants only enrollment, verified TOTP grants an isolated session", async () => {
    const response = await call("/super-admin/auth/login", { email, password });
    expect(response.status).toBe(200);
    const data = (await response.json()).data;
    expect(data.enrollment).toBe(true);
    secret = data.secret;
    expect(data.qr.startsWith("data:image/png;base64,")).toBe(true);
    challengeToken = cookie(response, "traos_admin_challenge");
    expect(cookie(response, "traos_admin_session")).toBe("");
    expect(
      (
        await call(
          "/super-admin/auth/me",
          undefined,
          "traos_admin_challenge=" + challengeToken,
        )
      ).status,
    ).toBe(401);
    const verification = await call(
      "/super-admin/auth/mfa/verify",
      { code: crypto.authenticator(secret).generate() },
      "traos_admin_challenge=" + challengeToken,
    );
    expect(verification.status).toBe(200);
    const result = (await verification.json()).data;
    codes = result.recoveryCodes;
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    adminToken = cookie(verification, "traos_admin_session");
    expect(adminToken).not.toBe("");
    expect(verification.headers.getSetCookie().join(";")).toContain(
      "SameSite=Strict",
    );
    const credential = await prisma.adminCredential.findUniqueOrThrow({
      where: { userId },
    });
    expect(credential.encryptedSecret).not.toContain(secret);
    expect(credential.recoveryHashes).not.toContain(codes[0]!);
    expect(
      (
        await call(
          "/super-admin/auth/me",
          undefined,
          "traos_admin_session=" + adminToken,
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await call(
          "/super-admin/auth/mfa/verify",
          { code: crypto.authenticator(secret).generate() },
          "traos_admin_challenge=" + challengeToken,
        )
      ).status,
    ).toBe(401);
  });
  test("wrong cookie, bearer, customer session, and legacy tokens cannot cross realms", async () => {
    await expect(auth.verifySession(adminToken)).resolves.toBeNull();
    expect(
      (
        await call(
          "/super-admin/auth/me",
          undefined,
          "traos_session=" + adminToken,
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await call("/super-admin/auth/me", undefined, undefined, {
          Authorization: "Bearer " + adminToken,
        })
      ).status,
    ).toBe(401);
    const { SignJWT } = await import("jose");
    const jti = globalThis.crypto.randomUUID();
    await prisma.session.create({
      data: {
        userId,
        tokenHash: crypto.digest(jti),
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    const legacy = await new SignJWT({ type: "session" })
      .setSubject(userId)
      .setJti(jti)
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(process.env.JWT_SECRET));
    expect(
      (await call("/auth/me", undefined, "traos_session=" + legacy)).status,
    ).toBe(401);
    expect(
      (
        await call(
          "/super-admin/auth/me",
          undefined,
          "traos_admin_session=" + legacy,
        )
      ).status,
    ).toBe(401);
  });
  test("authenticator replay and concurrent recovery-code reuse permit only one success", async () => {
    const a = await admin.beginChallenge(userId, email),
      b = await admin.beginChallenge(userId, email);
    const next = crypto
      .authenticator(secret)
      .generate({ timestamp: Date.now() + 30000 });
    const results = await Promise.allSettled([
      admin.completeChallenge(a.token, next),
      admin.completeChallenge(b.token, next),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const c = await admin.beginChallenge(userId, email),
      d = await admin.beginChallenge(userId, email);
    const recovery = await Promise.allSettled([
      admin.completeChallenge(c.token, codes[0]!),
      admin.completeChallenge(d.token, codes[0]!),
    ]);
    expect(recovery.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
  test("expired challenges cannot authorize access", async () => {
    const challenge = await admin.beginChallenge(userId, email);
    await prisma.adminChallenge.update({
      where: { tokenHash: crypto.digest(challenge.token) },
      data: { expiresAt: new Date(Date.now() - 1) },
    });
    let failed = false;
    try {
      await admin.completeChallenge(challenge.token, codes[1]!);
    } catch {
      failed = true;
    }
    expect(failed).toBe(true);
  });
  test("idle, absolute expiry, and revocation are checked by the API", async () => {
    const user = auth.toAuthContext((await auth.findUserById(userId))!);
    for (const change of [
      { lastSeenAt: new Date(Date.now() - 901000) },
      { expiresAt: new Date(Date.now() - 1) },
      { revokedAt: new Date() },
    ]) {
      const token = await auth.createSession(user, true);
      const active = (await auth.verifySession(token, "ADMIN"))!;
      await prisma.session.update({
        where: { id: active.sessionId },
        data: change,
      });
      expect(
        (
          await call(
            "/super-admin/auth/me",
            undefined,
            "traos_admin_session=" + token,
          )
        ).status,
      ).toBe(401);
    }
  });
  test("security operations require recent password and authenticator, recovery login is insufficient", async () => {
    const token = await auth.createSession(
      auth.toAuthContext((await auth.findUserById(userId))!),
      true,
      false,
    );
    expect(
      (
        await call(
          "/super-admin/auth/recovery-codes",
          {},
          "traos_admin_session=" + token,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await call(
          "/super-admin/auth/mfa/replace",
          {},
          "traos_admin_session=" + token,
        )
      ).status,
    ).toBe(403);
  });
  test("reauthentication rotates sessions; recovery regeneration and authenticator replacement invalidate old credentials", async () => {
    const stale = await auth.createSession(
      auth.toAuthContext((await auth.findUserById(userId))!),
      true,
      false,
    );
    await prisma.adminCredential.update({
      where: { userId },
      data: { lastUsedStep: 0 },
    });
    const response = await call(
      "/super-admin/auth/reauth",
      { password, code: crypto.authenticator(secret).generate() },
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
    const pending = await admin.beginChallenge(userId, email);
    const regenerated = await call(
      "/super-admin/auth/recovery-codes",
      {},
      "traos_admin_session=" + fresh,
    );
    expect(regenerated.status).toBe(200);
    const nextCodes = (await regenerated.json()).data.recoveryCodes;
    expect(nextCodes).toHaveLength(10);
    expect(
      await admin.completeChallenge(pending.token, codes[1]!).then(
        () => false,
        () => true,
      ),
    ).toBe(true);
    const replacement = await call(
      "/super-admin/auth/mfa/replace",
      {},
      "traos_admin_session=" + fresh,
    );
    expect(replacement.status).toBe(200);
    const setup = (await replacement.json()).data;
    const challenge = cookie(replacement, "traos_admin_challenge");
    const verified = await call(
      "/super-admin/auth/mfa/verify",
      { code: crypto.authenticator(setup.secret).generate() },
      "traos_admin_challenge=" + challenge,
    );
    expect(verified.status).toBe(200);
    secret = setup.secret;
    codes = (await verified.json()).data.recoveryCodes;
    adminToken = cookie(verified, "traos_admin_session");
    expect(
      (
        await call(
          "/super-admin/auth/me",
          undefined,
          "traos_admin_session=" + fresh,
        )
      ).status,
    ).toBe(401);
    const settings = await call(
      "/super-admin/auth/security",
      undefined,
      "traos_admin_session=" + adminToken,
    );
    const state = (await settings.json()).data;
    expect(state.mfaEnabled).toBe(true);
    expect(state.recoveryCodesRemaining).toBe(10);
    expect(
      state.sessions.filter((item: { current: boolean }) => item.current),
    ).toHaveLength(1);
  });
  test("origin checks cover login and admin cookies without weakening tenant mutation restrictions", async () => {
    const foreign = await fetch(base + "/api/super-admin/auth/login", {
      method: "POST",
      headers: {
        Origin: "https://foreign.invalid",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    });
    expect(foreign.status).toBe(403);
    expect(
      (
        await call("/bookings", {}, "traos_admin_session=" + adminToken, {
          "X-Auth-Realm": "ADMIN",
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await call(
          "/auth/profile/email-change",
          { email: "other@security.invalid", password },
          "traos_admin_session=" + adminToken,
          { "X-Auth-Realm": "ADMIN" },
        )
      ).status,
    ).toBe(403);
  });
  test("persistent rate counters enforce simultaneous attempts across connections and ignore spoofed IP", async () => {
    const id = globalThis.crypto.randomUUID();
    const limits = await Promise.all(
      Array.from({ length: 12 }, () =>
        consumeAdminLimit("concurrency-test", id, 5, 900000),
      ),
    );
    expect(limits.filter((r) => r.allowed)).toHaveLength(5);
    const second = new PrismaClient({
      adapter: new PrismaPg({ connectionString: connection! }),
    });
    try {
      expect(
        await second.adminRateLimit.count({
          where: {
            key: crypto.digest(
              "concurrency-test:" + id + ":" + Math.floor(Date.now() / 900000),
            ),
          },
        }),
      ).toBe(1);
    } finally {
      await second.$disconnect();
    }
    for (let i = 0; i < 5; i++) {
      const response = await call(
        "/super-admin/auth/login",
        { email, password: "wrong-password" },
        undefined,
        { "X-Forwarded-For": "198.51.100.44" },
      );
      expect([401, 429]).toContain(response.status);
    }
    const blocked = await call(
      "/super-admin/auth/login",
      { email, password },
      undefined,
      { "X-Forwarded-For": "198.51.100.45" },
    );
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
  });
  test("password changes invalidate a challenge even if it is created after the password check", async () => {
    const old = (await auth.findUserById(userId))!.passwordHash;
    const pending = await admin.beginChallenge(userId, email, false, old);
    await prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: await auth.hashPassword("Changed-Synthetic-2026!"),
      },
    });
    expect(
      await admin.completeChallenge(pending.token, codes[2]!).then(
        () => false,
        () => true,
      ),
    ).toBe(true);
    const delayed = await admin.beginChallenge(userId, email, false, old);
    expect(
      await admin.completeChallenge(delayed.token, codes[2]!).then(
        () => false,
        () => true,
      ),
    ).toBe(true);
  });
  test("password recovery purpose is isolated, single-use, revokes sessions, and retains MFA", async () => {
    const code = "123456";
    const record = await prisma.passwordResetOtp.create({
      data: {
        userId,
        email,
        purpose: "ADMIN",
        codeHash: await auth.hashPassword(code),
        expiresAt: new Date(Date.now() + 600000),
      },
    });
    expect(
      await auth.verifyPasswordResetOtp(email, code).then(
        () => false,
        () => true,
      ),
    ).toBe(true);
    await auth.verifyPasswordResetOtp(email, code, "ADMIN");
    const pending = await admin.beginChallenge(userId, email);
    const attempts = await Promise.allSettled([
      auth.resetPassword(email, code, "New-Synthetic-Password-2026!", "ADMIN"),
      auth.resetPassword(
        email,
        code,
        "Other-Synthetic-Password-2026!",
        "ADMIN",
      ),
    ]);
    expect(attempts.filter((item) => item.status === "fulfilled")).toHaveLength(
      1,
    );
    expect(
      (
        await prisma.passwordResetOtp.findUniqueOrThrow({
          where: { id: record.id },
        })
      ).usedAt,
    ).not.toBeNull();
    expect(
      await admin.completeChallenge(pending.token, codes[2]!).then(
        () => false,
        () => true,
      ),
    ).toBe(true);
    expect(
      await prisma.adminCredential.findUnique({ where: { userId } }),
    ).not.toBeNull();
    expect(
      await prisma.session.count({ where: { userId, revokedAt: null } }),
    ).toBe(0);
  });
  test("exhausted challenges and a failed limiter store fail closed", async () => {
    const challenge = await admin.beginChallenge(userId, email);
    for (let i = 0; i < 5; i++)
      expect(
        await admin.completeChallenge(challenge.token, "invalid").then(
          () => false,
          () => true,
        ),
      ).toBe(true);
    expect(
      await admin.completeChallenge(challenge.token, codes[4]!).then(
        () => false,
        () => true,
      ),
    ).toBe(true);
    let status = 200;
    const res = {
      status(value: number) {
        status = value;
        return res;
      },
      json() {
        return res;
      },
    };
    await adminLimit("all", async () => {
      throw new Error("store unavailable");
    })({ ip: clientIp, body: {} } as never, res as never, () => {
      throw new Error("Must not grant access");
    });
    expect(status).toBe(503);
  });
  test("disabled accounts and changed roles invalidate admin sessions immediately", async () => {
    const user = (await auth.findUserById(userId))!;
    const token = await auth.createSession(auth.toAuthContext(user), true);
    const other = await prisma.role.upsert({
      where: { code: "SECURITY_TEST_NON_ADMIN" },
      update: {},
      create: {
        code: "SECURITY_TEST_NON_ADMIN",
        name: "Test account",
        scope: "PLATFORM",
      },
    });
    try {
      await prisma.user.update({
        where: { id: userId },
        data: { status: "INACTIVE" },
      });
      expect(
        (
          await call(
            "/super-admin/auth/me",
            undefined,
            "traos_admin_session=" + token,
          )
        ).status,
      ).toBe(401);
      await prisma.user.update({
        where: { id: userId },
        data: { status: "ACTIVE", roleId: other.id },
      });
      expect(
        (
          await call(
            "/super-admin/auth/me",
            undefined,
            "traos_admin_session=" + token,
          )
        ).status,
      ).toBe(401);
    } finally {
      await prisma.user.update({
        where: { id: userId },
        data: { status: "ACTIVE", roleId: user.roleId },
      });
    }
  });
  test("service status only returns redacted integration readiness and job summaries", async () => {
    const token = await auth.createSession(
      auth.toAuthContext((await auth.findUserById(userId))!),
      true,
    );
    const response = await call(
      "/super-admin/auth/service-status",
      undefined,
      "traos_admin_session=" + token,
    );
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).not.toContain(secret);
    expect(body).not.toContain("lastError");
    expect(body).not.toContain("payload");
    expect(body).toContain("configured");
    expect(response.headers.get("x-robots-tag")).toContain("noindex");
  });
});
