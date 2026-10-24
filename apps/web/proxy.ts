import { NextResponse, type NextRequest } from "next/server";

const protectedPaths = [
  "/billing",
  "/platform",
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

const userHeader = "x-aone-auth-user";

async function resolveProxy(request: NextRequest) {
  if (
    !protectedPaths.some(
      (path) =>
        request.nextUrl.pathname === path ||
        request.nextUrl.pathname.startsWith(`${path}/`),
    )
  )
    return NextResponse.next();
  const token = request.cookies.get("aone_session")?.value;
  let authenticated = false;
  if (token) {
    try {
      const response = await fetch(
        `${process.env.API_INTERNAL_URL ?? "http://127.0.0.1:4000"}/api/auth/me`,
        { headers: { Cookie: `aone_session=${token}` }, cache: "no-store" },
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
            request.nextUrl.pathname.replace(/\/$/, "") === "/billing")
        )
          return NextResponse.redirect(new URL("/onboaridng/", request.url));
        if (
          payload.data?.role !== "SUPER_ADMIN" &&
          billingRestricted &&
          !recoveryPage &&
          !(ownerNeedsSetup && isOnboarding)
        )
          return NextResponse.redirect(new URL("/billing", request.url));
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
          requestHeaders.set(userHeader, JSON.stringify(payload.data));
          return NextResponse.next({ request: { headers: requestHeaders } });
        }
      }
    } catch {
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
  const response = await resolveProxy(request);
  if (
    protectedPaths.some(
      (path) =>
        request.nextUrl.pathname === path ||
        request.nextUrl.pathname.startsWith(`${path}/`),
    )
  )
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

export const config = {
  matcher: [
    "/billing/:path*",
    "/platform/:path*",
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
