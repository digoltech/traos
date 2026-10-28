import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";
import { safeAdminReturn } from "../src/features/platform/admin-client";
import config from "../next.config";
const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});
const admin = {
  id: "synthetic-admin",
  role: "SUPER_ADMIN",
  emailVerified: true,
  onboardingCompleted: true,
};
function request(path: string, cookie?: string) {
  return new NextRequest("http://localhost:3000" + path, {
    headers: {
      ...(cookie ? { cookie } : {}),
      "x-traos-auth-user": JSON.stringify({ role: "SUPER_ADMIN", id: "forged" }),
      "x-traos-auth-realm": "ADMIN",
    },
  });
}
describe("super-admin routing and isolation", () => {
  test("customer cookies and forged headers cannot open admin pages", async () => {
    const fetch = spyOn(globalThis, "fetch");
    for (const path of [
      "/super-admin",
      "/super-admin/login",
      "/super-admin/dashboard",
      "/super-admin/dashboard/agencies",
    ]) {
      const response = await proxy(request(path, "traos_session=customer"));
      expect(response.headers.get("location")).toContain(
        "/super-admin/auth/login",
      );
      expect(response.headers.get("x-robots-tag")).toContain("noindex");
      expect(response.headers.get("cache-control")).toContain("no-store");
    }
    expect(fetch).not.toHaveBeenCalled();
    fetch.mockRestore();
  });
  test("auth screens remove client identity and are private", async () => {
    const response = await proxy(request("/super-admin/auth/login"));
    expect(
      response.headers.get("x-middleware-request-x-traos-auth-user"),
    ).toBeNull();
    expect(
      response.headers.get("x-middleware-request-x-traos-auth-realm"),
    ).toBeNull();
    expect(response.headers.get("x-robots-tag")).toContain("noindex");
  });
  test("only a validated admin session forwards admin identity", async () => {
    const fetch = spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: admin }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const response = await proxy(
      request(
        "/super-admin/dashboard/agencies",
        "traos_admin_session=validated; traos_session=customer",
      ),
    );
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-request-x-traos-auth-realm")).toBe(
      "ADMIN",
    );
    expect(response.headers.get("x-middleware-request-x-traos-auth-user")).toBe(
      JSON.stringify(admin),
    );
    expect(String(fetch.mock.calls[0]?.[0])).toContain(
      "/api/super-admin/auth/me",
    );
  });
  test("revoked sessions and customer identities fail closed and preserve deep links", async () => {
    for (const data of [null, { ...admin, role: "AGENCY_ADMIN" }]) {
      spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(JSON.stringify({ data }), { status: data ? 200 : 401 }),
      );
      const response = await proxy(
        request(
          "/super-admin/dashboard/billing?tab=prices",
          "traos_admin_session=invalid",
        ),
      );
      const location = new URL(response.headers.get("location")!);
      expect(location.pathname).toBe("/super-admin/auth/login");
      expect(location.searchParams.get("from")).toBe(
        "/super-admin/dashboard/billing?tab=prices",
      );
      globalThis.fetch = originalFetch;
    }
  });
  test("authenticated admins skip login and admin API outages never grant access", async () => {
    spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ data: admin }), { status: 200 }),
    );
    expect(
      (
        await proxy(
          request("/super-admin/auth/login", "traos_admin_session=valid"),
        )
      ).headers.get("location"),
    ).toEndWith("/super-admin/dashboard");
    globalThis.fetch = originalFetch;
    spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    expect(
      (
        await proxy(
          request("/super-admin/dashboard", "traos_admin_session=valid"),
        )
      ).headers.get("location"),
    ).toContain("/super-admin/auth/login");
  });
  test("return destinations reject external URLs, traversal, control characters, and customer routes", () => {
    for (const value of [
      null,
      "https://example.invalid/super-admin/dashboard",
      "//example.invalid",
      "/super-admin/dashboard/../../auth/login",
      "/auth/login",
      "/super-admin/dashboard" + String.fromCharCode(10),
      "/super-admin/dashboard\\evil",
    ]) {
      expect(safeAdminReturn(value)).toBe("/super-admin/dashboard");
    }
    expect(safeAdminReturn("/super-admin/dashboard/agencies?id=123")).toBe(
      "/super-admin/dashboard/agencies?id=123",
    );
  });
  test("legacy aliases retain suffixes and private headers cover the new namespace", async () => {
    for (const [source, destination] of [
      ["/platform/agencies?id=123", "/super-admin/dashboard/agencies?id=123"],
      ["/superadmin/billing", "/super-admin/dashboard/billing"],
      ["/dashboard/superadmin/reports", "/super-admin/dashboard/reports"],
      ["/platform/account", "/super-admin/dashboard/settings"],
    ]) {
      const response = await proxy(request(source!));
      expect(response.status).toBe(308);
      expect(response.headers.get("location")).toEndWith(destination!);
      expect(response.headers.get("x-robots-tag")).toContain("noindex");
      expect(response.headers.get("cache-control")).toContain("no-store");
    }
    const headers = await config.headers!();
    expect(
      headers.find((entry) => entry.source === "/super-admin/:path*")?.headers,
    ).toContainEqual({
      key: "X-Robots-Tag",
      value: "noindex, nofollow, noarchive, nosnippet",
    });
  });
});
