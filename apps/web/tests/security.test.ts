import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { createRequire } from "node:module";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";
import { approvedPrivacyNotice } from "../src/lib/legal";
import { clearPrivateBrowserData } from "../src/lib/private-browser-data";
import { GET as cities } from "../app/api/india-cities/route";

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});
const user = {
  id: "synthetic",
  role: "AGENCY_ADMIN",
  emailVerified: true,
  onboardingCompleted: true,
  billingAccess: "ACTIVE",
};
function backend(data: unknown, status = 200) {
  const mock = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      async () =>
        new Response(JSON.stringify({ success: status === 200, data }), {
          status,
        }),
      { preconnect: globalThis.fetch.preconnect },
    ),
  );
  cleanups.push(() => mock.mockRestore());
  return mock;
}
function request(path: string, token?: string) {
  return new NextRequest(`https://staging.invalid${path}`, {
    headers: {
      "x-traos-auth-user": JSON.stringify({
        role: "SUPER_ADMIN",
        id: "forged",
      }),
      ...(token ? { Cookie: `traos_session=${token}` } : {}),
    },
  });
}

describe("frontend security boundary", () => {
  test("dashboard validates the login cookie against the API service, not the web origin", async () => {
    const previousService = process.env.API_SERVICE_URL;
    const previousInternal = process.env.API_INTERNAL_URL;
    cleanups.push(() => {
      if (previousService === undefined) delete process.env.API_SERVICE_URL;
      else process.env.API_SERVICE_URL = previousService;
      if (previousInternal === undefined) delete process.env.API_INTERNAL_URL;
      else process.env.API_INTERNAL_URL = previousInternal;
    });
    const mock = backend(user);
    const deployment = createRequire(import.meta.url)(
      "../../../ecosystem.config.js",
    );
    const web = deployment.apps.find(
      (app: { name: string }) => app.name === "travos-web",
    );
    const api = deployment.apps.find(
      (app: { name: string }) => app.name === "travos-api",
    );
    expect(new URL(web.env.API_INTERNAL_URL).port).toBe(String(api.env.PORT));
    for (const [service, internal, expected] of [
      [undefined, undefined, "http://127.0.0.1:4000"],
      [undefined, web.env.API_INTERNAL_URL, `http://127.0.0.1:${api.env.PORT}`],
      [
        undefined,
        "http://internal.invalid:4000",
        "http://internal.invalid:4000",
      ],
      [
        "https://api.invalid",
        "http://internal.invalid:4000",
        "https://api.invalid",
      ],
    ]) {
      if (service === undefined) delete process.env.API_SERVICE_URL;
      else process.env.API_SERVICE_URL = service;
      if (internal === undefined) delete process.env.API_INTERNAL_URL;
      else process.env.API_INTERNAL_URL = internal;
      mock.mockClear();
      const response = await proxy(request("/dashboard/home", "login-session"));
      expect(response.headers.get("location")).toBeNull();
      expect(String(mock.mock.calls[0]?.[0])).toBe(`${expected}/api/auth/me`);
      expect(mock.mock.calls[0]?.[1]).toMatchObject({
        headers: { Cookie: "traos_session=login-session" },
        cache: "no-store",
      });
    }
  });

  test("a verified branch admin reaches the dashboard and diagnostics omit session and user data", async () => {
    const previousDebug = process.env.AUTH_DEBUG;
    process.env.AUTH_DEBUG = "1";
    const info = spyOn(console, "info").mockImplementation(() => undefined);
    cleanups.push(() => {
      if (previousDebug === undefined) delete process.env.AUTH_DEBUG;
      else process.env.AUTH_DEBUG = previousDebug;
      info.mockRestore();
    });
    backend({ ...user, role: "BRANCH_ADMIN" });
    const response = await proxy(
      request("/dashboard/home", "private-test-token"),
    );
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("X-Traos-Auth-Proxy")).toBe("next");
    expect(info).toHaveBeenCalledWith("[auth-debug]", "proxy.request", {
      path: "/dashboard/home",
      hasCustomerCookie: true,
      hasAdminCookie: false,
    });
    expect(info).toHaveBeenCalledWith(
      "[auth-debug]",
      "session.response",
      expect.objectContaining({ status: 200, path: "/api/auth/me" }),
    );
    expect(info).toHaveBeenCalledWith(
      "[auth-debug]",
      "proxy.result",
      expect.objectContaining({ next: true, forwardsUser: true }),
    );
    const logs = JSON.stringify(info.mock.calls);
    expect(logs).not.toContain("private-test-token");
    expect(logs).not.toContain("synthetic");
    expect(logs).not.toContain("BRANCH_ADMIN");
  });

  test("diagnostics identify a rejected internal session and are disabled by default", async () => {
    const previousDebug = process.env.AUTH_DEBUG;
    const info = spyOn(console, "info").mockImplementation(() => undefined);
    cleanups.push(() => {
      if (previousDebug === undefined) delete process.env.AUTH_DEBUG;
      else process.env.AUTH_DEBUG = previousDebug;
      info.mockRestore();
    });
    backend(null, 401);
    delete process.env.AUTH_DEBUG;
    const quiet = await proxy(request("/dashboard/home", "private-test-token"));
    expect(info).not.toHaveBeenCalled();
    expect(quiet.headers.get("X-Traos-Auth-Proxy")).toBeNull();
    process.env.AUTH_DEBUG = "1";
    const response = await proxy(
      request("/dashboard/home", "private-test-token"),
    );
    expect(response.headers.get("X-Traos-Auth-Proxy")).toBe("redirect");
    expect(info).toHaveBeenCalledWith(
      "[auth-debug]",
      "session.response",
      expect.objectContaining({ status: 401 }),
    );
    expect(info).toHaveBeenCalledWith(
      "[auth-debug]",
      "proxy.result",
      expect.objectContaining({
        redirectPath: "/auth/login",
        forwardsUser: false,
      }),
    );
    expect(JSON.stringify(info.mock.calls)).not.toContain("private-test-token");
  });

  test("new verified owners finish setup before checkout without redirect loops", async () => {
    backend({
      ...user,
      onboardingCompleted: false,
      billingAccess: "SETUP_REQUIRED",
    });
    for (const path of ["/billing", "/dashboard/home", "/bookings"]) {
      const response = await proxy(request(path, "synthetic-session"));
      expect(response.headers.get("location")).toContain("/onboaridng/");
    }
    const response = await proxy(request("/onboaridng/", "synthetic-session"));
    expect(response.headers.get("location")).toBeNull();
    expect(
      response.headers.get("x-middleware-request-x-traos-auth-user"),
    ).toContain('"onboardingCompleted":false');
  });

  test("completed setup can preview dashboard and open billing while operations remain gated", async () => {
    backend({ ...user, billingAccess: "SETUP_REQUIRED" });
    for (const path of ["/onboaridng/", "/bookings"]) {
      const response = await proxy(request(path, "synthetic-session"));
      expect(response.headers.get("location")).toContain("/dashboard/home");
    }
    expect(
      (await proxy(request("/billing", "synthetic-session"))).headers.get(
        "location",
      ),
    ).toBeNull();
    for (const path of ["/dashboard/home", "/dashboard/billing/setup"]) {
      const response = await proxy(request(path, "synthetic-session"));
      expect(response.headers.get("location")).toBeNull();
      expect(
        response.headers.get("x-middleware-request-x-traos-auth-user"),
      ).toContain("SETUP_REQUIRED");
    }
  });

  test("unverified owners cannot skip verification to setup or billing", async () => {
    backend({
      ...user,
      emailVerified: false,
      onboardingCompleted: false,
      billingAccess: "SETUP_REQUIRED",
    });
    for (const path of ["/onboaridng/", "/billing"]) {
      expect(
        (await proxy(request(path, "synthetic-session"))).headers.get(
          "location",
        ),
      ).toContain("/auth/verify-email");
    }
  });

  test("preview, trial and legacy accounts can enter their workspace", async () => {
    for (const billingAccess of ["PREVIEW", "TRIAL", "LEGACY"]) {
      const mock = backend({ ...user, billingAccess });
      expect(
        (
          await proxy(request("/dashboard/home", "synthetic-session"))
        ).headers.get("location"),
      ).toBeNull();
      mock.mockRestore();
    }
  });

  test("public city lookup exposes only bounded city results with a public cache policy", async () => {
    const response = await cities(
      new Request("https://staging.invalid/api/india-cities?q=Delhi"),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { cities: string[] };
    expect(body.cities.length).toBeLessThanOrEqual(80);
    expect(body.cities.every((city) => typeof city === "string")).toBe(true);
    expect(response.headers.get("cache-control")).toContain("public");
  });
  test("forged identity headers cannot open protected routes without a session", async () => {
    const fetch = backend(user);
    for (const path of [
      "/dashboard/home",
      "/bookings",
      "/finance",
      "/profile",
    ]) {
      const response = await proxy(request(path));
      expect(response.headers.get("location")).toContain("/auth/login");
      expect(response.headers.get("cache-control")).toContain("no-store");
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  test("a validated session replaces the client-supplied identity", async () => {
    backend(user);
    const response = await proxy(
      request("/dashboard/home", "synthetic-session"),
    );
    const forwarded = response.headers.get(
      "x-middleware-request-x-traos-auth-user",
    );
    expect(forwarded).toBe(JSON.stringify(user));
    expect(forwarded).not.toContain("forged");
  });

  test("revoked sessions, unverified emails, platform pages, and billing restrictions fail closed", async () => {
    for (const [data, status, path, destination] of [
      [null, 401, "/dashboard/home", "/auth/login"],
      [
        { ...user, emailVerified: false },
        200,
        "/dashboard/home",
        "/auth/verify-email",
      ],
      [user, 200, "/platform/agencies", "/super-admin/dashboard/agencies"],
      [
        { ...user, billingAccess: "RESTRICTED" },
        200,
        "/bookings",
        "/dashboard/home",
      ],
    ] as const) {
      const mock = backend(data, status);
      const response = await proxy(request(path, "synthetic-session"));
      expect(response.headers.get("location")).toContain(destination);
      mock.mockRestore();
    }
  });

  test("privacy notice requires both approval and complete reviewed details", () => {
    expect(
      approvedPrivacyNotice({ PRIVACY_POLICY_APPROVED: "true" }),
    ).toBeNull();
    const details = {
      PRIVACY_LEGAL_NAME: "Synthetic Ltd",
      PRIVACY_POSTAL_ADDRESS: "Synthetic address",
      PRIVACY_EMAIL: "privacy@example.invalid",
      PRIVACY_RETENTION_SUMMARY: "Reviewed retention terms",
    };
    expect(approvedPrivacyNotice(details)).toBeNull();
    expect(
      approvedPrivacyNotice({ ...details, PRIVACY_POLICY_APPROVED: "true" })
        ?.legalName,
    ).toBe("Synthetic Ltd");
  });

  test("logout cleanup removes private import drafts and retains display preferences", () => {
    const values = new Map([
      ["bulk-preview:user-one", "private staff data"],
      ["bulk-preview:user-two", "private fleet data"],
      ["display-choice", "compact"],
    ]);
    const original = Object.getOwnPropertyDescriptor(
      globalThis,
      "sessionStorage",
    );
    Object.defineProperty(globalThis, "sessionStorage", {
      configurable: true,
      value: {
        get length() {
          return values.size;
        },
        key: (index: number) => [...values.keys()][index],
        removeItem: (key: string) => values.delete(key),
      },
    });
    try {
      clearPrivateBrowserData();
      expect([...values.keys()]).toEqual(["display-choice"]);
    } finally {
      if (original)
        Object.defineProperty(globalThis, "sessionStorage", original);
      else Reflect.deleteProperty(globalThis, "sessionStorage");
    }
  });
});
