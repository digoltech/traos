import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import { discoverSecurityRoutes } from "../src/security/route-inventory.js";

const routes = discoverSecurityRoutes();
let server: Server;
let baseUrl: string;

beforeAll(async () => {
  process.env.DATABASE_URL ??=
    "postgresql://unused:unused@127.0.0.1:5432/unused";
  process.env.JWT_SECRET ??= "route-security-test-secret-is-long-enough";
  process.env.WEB_URL ??= "http://localhost:3000";
  process.env.RAZORPAY_WEBHOOK_SECRET =
    "synthetic-webhook-signature-test-secret";
  const { app } = await import("../src/app.js");
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Test server has no TCP address");
  baseUrl = `http://127.0.0.1:${address.port}`;
}, 30_000);

afterAll(async () => {
  if (server)
    await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("effective API authentication boundary", () => {
  test("all public routes have an explicit test and public forms reject missing fields", async () => {
    const cases: Record<string, number> = {
      "POST /api/super-admin/auth/login": 403,
      "POST /api/super-admin/auth/forgot-password": 403,
      "POST /api/super-admin/auth/forgot-password/verify": 403,
      "POST /api/super-admin/auth/forgot-password/reset": 403,
      "POST /api/auth/login": 400,
      "POST /api/auth/login/mfa": 400,
      "POST /api/auth/register": 400,
      "POST /api/auth/forgot-password": 400,
      "POST /api/auth/forgot-password/verify": 400,
      "POST /api/auth/forgot-password/reset": 400,
      "POST /api/auth/verify-email": 400,
      "POST /api/auth/invitations/accept": 400,
      "POST /api/auth/logout": 200,
      "POST /api/contact": 400,
      "POST /api/newsletter/subscribe": 400,
      "POST /api/newsletter/confirm": 400,
      "POST /api/newsletter/unsubscribe": 400,
      "POST /api/privacy/public-requests": 400,
    };
    const separateTests = [
      "GET /api/health",
      "GET /api/health/live",
      "GET /api/billing/plans",
      "GET /api/auth/invitations/:token",
      "GET /api/india-cities",
      "POST /api/webhooks/razorpay",
      "GET /api/public/tickets/:pnr",
      "GET /api/public/trips/:tripCode",
    ];
    for (const route of routes.filter((entry) => entry.access === "public")) {
      const key = `${route.method} ${route.path}`;
      if (separateTests.includes(key)) continue;
      if (!(key in cases))
        throw new Error(`Public route lacks an explicit security test: ${key}`);
      const response = await fetch(`${baseUrl}${route.path}`, {
        method: route.method,
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.88",
        },
        body: "{}",
      });
      expect(response.status).toBe(cases[key]);
    }
  });
  test("liveness responds without a database connection", async () => {
    const response = await fetch(`${baseUrl}/api/health/live`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
  test("malformed and oversized JSON fail without echoing submitted data", async () => {
    for (const [body, status] of [
      ['{"password":"private-marker"', 400],
      [JSON.stringify({ value: "x".repeat(2 * 1024 * 1024) }), 413],
    ] as const) {
      const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      expect(response.status).toBe(status);
      expect(await response.text()).not.toContain("private-marker");
    }
  });
  test("every classified protected route rejects an unauthenticated direct request", async () => {
    let tested = 0;
    for (const route of routes.filter(
      (entry) => entry.access === "authenticated",
    )) {
      const path = route.path.replace(/:[^/]+/g, "security-probe");
      const response = await fetch(`${baseUrl}${path}`, {
        method: route.method,
        redirect: "manual",
      });
      if (
        response.status !==
        (route.path.startsWith("/api/super-admin/auth/") &&
        route.method !== "GET"
          ? 403
          : 401)
      )
        throw new Error(
          `${route.method} ${route.path} returned ${response.status}; expected 401`,
        );
      tested++;
      for (const method of route.implicitMethods) {
        const response = await fetch(`${baseUrl}${path}`, {
          method,
          redirect: "manual",
        });
        if (response.status !== 401)
          throw new Error(`${method} ${route.path} bypassed authentication`);
      }
    }
    expect(tested).toBeGreaterThan(100);
  }, 30_000);

  test("webhook has its own limit before the general API limiter", async () => {
    const url = `${baseUrl}/api/webhooks/razorpay`;
    for (let attempt = 0; attempt < 120; attempt++) {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": `203.0.113.${attempt % 200}, 198.51.100.42`,
        },
        body: "{}",
      });
      expect(response.status).toBe(400);
    }
    const blocked = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.201, 198.51.100.42",
      },
      body: "{}",
    });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBe("60");
    const otherPath = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    expect(otherPath.status).not.toBe(429);
  }, 30_000);

  test("malformed JSON cannot bypass the general limiter", async () => {
    for (let attempt = 0; attempt < 301; attempt++) {
      const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": "198.51.100.77",
        },
        body: "{",
      });
      expect(response.status).toBe(attempt < 300 ? 400 : 429);
    }
  }, 30_000);
});
