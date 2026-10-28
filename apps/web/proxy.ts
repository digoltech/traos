import { NextResponse, type NextRequest } from "next/server";
import { authDiagnostic } from "./src/lib/auth-diagnostics";

const protectedPaths = [
  "/billing",
  "/platform",
  "/super-admin",
  "/dashboard",
  "/onboaridng",
  "/agencies",
  "/agents",
  "/bookings",
  "/branches",
  "/buses",
  "/drivers",
  "/finance",
  "/profile",
  "/routes",
  "/seat-layout",
  "/settings",
  "/superadmin",
  "/trips",
];

const userHeader = "x-traos-auth-user";

function sessionApiUrl(path: string) {
  // next dev has no /api rewrite; use the same backend as serverApiRequest.
  const apiBaseUrl =
    process.env.API_SERVICE_URL ??
    process.env.API_INTERNAL_URL ??
    "http://127.0.0.1:4105";
  return new URL(path, apiBaseUrl);
}

async function sessionRequest(path: string, cookie: string) {
  const url = sessionApiUrl(path);
  authDiagnostic("session.request", { apiOrigin: url.origin, path });
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Cookie: cookie },
      cache: "no-store",
    });
  } catch {
    authDiagnostic("session.network-error", { apiOrigin: url.origin, path });
    throw new Error("Session API request failed");
  }
  authDiagnostic("session.response", {
    apiOrigin: url.origin,
    path,
    status: response.status,
  });
  if (!response.ok && response.status !== 401 && response.status !== 403)
    console.error("Session validation failed", {
      path,
      status: response.status,
    });
  return response;
}

async function resolveProxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const legacyRoot = ["/platform", "/superadmin", "/dashboard/superadmin"].find(
    (root) => path === root || path.startsWith(root + "/"),
  );
  if (legacyRoot || path === "/super-admin/dashboard/account") {
    const suffix = legacyRoot ? path.slice(legacyRoot.length) : "/account";
    const destination =
      "/super-admin/dashboard" + (suffix === "/account" ? "/settings" : suffix);
    return NextResponse.redirect(
      new URL(destination + request.nextUrl.search, request.url),
      308,
    );
  }
  const adminPath = path === "/super-admin" || path.startsWith("/super-admin/");
  if (adminPath) {
    const token = request.cookies.get("traos_admin_session")?.value;
    let user: Record<string, unknown> | undefined;
    if (token) {
      try {
        const response = await sessionRequest(
          "/api/super-admin/auth/me",
          `traos_admin_session=${token}`,
        );
        if (response.ok)
          user = ((await response.json()) as { data?: Record<string, unknown> })
            .data;
      } catch {
        console.error(
          "Admin session validation could not reach or read the API",
        );
      }
    }
    const authPath = path.startsWith("/super-admin/auth/");
    if (user?.role === "SUPER_ADMIN") {
      if (!authPath && path.startsWith("/super-admin/dashboard")) {
        const requestHeaders = new Headers(request.headers);
        requestHeaders.set(userHeader, JSON.stringify(user));
        requestHeaders.set("x-traos-auth-realm", "ADMIN");
        return NextResponse.next({ request: { headers: requestHeaders } });
      }
      if (!authPath || path.endsWith("/login"))
        return NextResponse.redirect(
          new URL("/super-admin/dashboard", request.url),
        );
    }
    if (authPath) {
      const requestHeaders = new Headers(request.headers);
      requestHeaders.delete(userHeader);
      requestHeaders.delete("x-traos-auth-realm");
      return NextResponse.next({ request: { headers: requestHeaders } });
    }
    const login = new URL("/super-admin/auth/login", request.url);
    if (path.startsWith("/super-admin/dashboard"))
      login.searchParams.set("from", path + request.nextUrl.search);
    return NextResponse.redirect(login);
  }
  if (
    !protectedPaths.some(
      (path) =>
        request.nextUrl.pathname === path ||
        request.nextUrl.pathname.startsWith(`${path}/`),
    )
  )
    return NextResponse.next();
  const token = request.cookies.get("traos_session")?.value;
  let authenticated = false;
  if (token) {
    try {
      const response = await sessionRequest(
        "/api/auth/me",
        `traos_session=${token}`,
      );
      if (response.ok) {
        const payload = (await response.json()) as {
          data?: {
            onboardingCompleted?: boolean;
            emailVerified?: boolean;
            role?: string;
          } & Record<string, unknown>;
        };
        authenticated = true;
        if (payload.data?.emailVerified !== true)
          return NextResponse.redirect(
            new URL("/auth/verify-email", request.url),
          );
        const recoveryPage = [
          "/billing",
          "/dashboard/billing/setup",
          "/dashboard/billing",
          "/dashboard/home",
          "/profile",
          "/settings",
          "/dashboard/settings",
          "/dashboard/notifications",
        ].includes(request.nextUrl.pathname.replace(/\/$/, ""));
        const billingRestricted = ["SETUP_REQUIRED", "RESTRICTED"].includes(
          String(payload.data?.billingAccess),
        );
        const isOnboarding =
          request.nextUrl.pathname.replace(/\/$/, "") === "/onboaridng";
        const ownerNeedsSetup =
          payload.data?.role === "AGENCY_ADMIN" &&
          payload.data?.onboardingCompleted === false;
        if (
          ownerNeedsSetup &&
          !isOnboarding &&
          (!recoveryPage ||
            [
              "/billing",
              "/dashboard/home",
              "/dashboard/billing",
              "/dashboard/billing/setup",
            ].includes(request.nextUrl.pathname.replace(/\/$/, "")))
        )
          return NextResponse.redirect(new URL("/onboaridng/", request.url));
        if (
          payload.data?.role !== "SUPER_ADMIN" &&
          billingRestricted &&
          !recoveryPage &&
          !(ownerNeedsSetup && isOnboarding)
        )
          return NextResponse.redirect(new URL("/dashboard/home", request.url));
        const onboardingDone = payload.data?.onboardingCompleted === true;
        const isPlatformPath =
          request.nextUrl.pathname === "/platform" ||
          request.nextUrl.pathname.startsWith("/platform/");
        const isPlatformAdmin = payload.data?.role === "SUPER_ADMIN";
        if (isPlatformPath && !isPlatformAdmin)
          return NextResponse.redirect(new URL("/dashboard/home", request.url));
        if (
          !isPlatformPath &&
          isPlatformAdmin &&
          request.nextUrl.pathname.replace(/\/$/, "") !== "/onboaridng"
        )
          return NextResponse.redirect(new URL("/platform", request.url));
        if (
          request.nextUrl.pathname.replace(/\/$/, "") === "/onboaridng" &&
          onboardingDone
        )
          return NextResponse.redirect(new URL("/dashboard/home", request.url));
        if (
          request.nextUrl.pathname.replace(/\/$/, "") !== "/onboaridng" &&
          !onboardingDone &&
          !recoveryPage
        )
          return NextResponse.redirect(new URL("/onboaridng/", request.url));
        if (payload.data) {
          const requestHeaders = new Headers(request.headers);
          requestHeaders.set("x-traos-auth-realm", "CUSTOMER");
          requestHeaders.set(userHeader, JSON.stringify(payload.data));
          return NextResponse.next({ request: { headers: requestHeaders } });
        }
      }
    } catch {
      console.error(
        "Customer session validation could not reach or read the API",
      );
      authenticated = false;
    }
  }
  if (!authenticated) {
    const loginUrl = new URL("/auth/login", request.url);
    loginUrl.searchParams.set("from", request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
}

export async function proxy(request: NextRequest) {
  authDiagnostic("proxy.request", {
    path: request.nextUrl.pathname,
    hasCustomerCookie: Boolean(request.cookies.get("traos_session")?.value),
    hasAdminCookie: Boolean(request.cookies.get("traos_admin_session")?.value),
  });
  const response = await resolveProxy(request);
  const location = response.headers.get("location");
  const next = response.headers.get("x-middleware-next") === "1";
  authDiagnostic("proxy.result", {
    path: request.nextUrl.pathname,
    status: response.status,
    next,
    forwardsUser: response.headers.has(`x-middleware-request-${userHeader}`),
    redirectPath: location ? new URL(location, request.url).pathname : null,
  });
  if (process.env.AUTH_DEBUG === "1")
    response.headers.set("X-Traos-Auth-Proxy", next ? "next" : "redirect");
  if (
    protectedPaths.some(
      (path) =>
        request.nextUrl.pathname === path ||
        request.nextUrl.pathname.startsWith(`${path}/`),
    )
  ) {
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    if (
      [
        "/super-admin",
        "/platform",
        "/superadmin",
        "/dashboard/superadmin",
      ].some(
        (root) =>
          request.nextUrl.pathname === root ||
          request.nextUrl.pathname.startsWith(root + "/"),
      )
    )
      response.headers.set(
        "X-Robots-Tag",
        "noindex, nofollow, noarchive, nosnippet",
      );
  }
  return response;
}

export const config = {
  matcher: [
    "/billing/:path*",
    "/platform/:path*",
    "/super-admin/:path*",
    "/dashboard/:path*",
    "/onboaridng/:path*",
    "/agencies/:path*",
    "/agents/:path*",
    "/bookings/:path*",
    "/branches/:path*",
    "/buses/:path*",
    "/drivers/:path*",
    "/finance/:path*",
    "/profile/:path*",
    "/routes/:path*",
    "/seat-layout/:path*",
    "/settings/:path*",
    "/superadmin/:path*",
    "/trips/:path*",
  ],
};
