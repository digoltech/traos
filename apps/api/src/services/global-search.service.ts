import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import { canManageTeam } from "@traos/shared/team-access";
import { isBranchScoped } from "../middleware/tenant-policy.js";
import type { AuthContext } from "../types/auth.js";
import { listCustomers } from "./customer.service.js";
import { listAgents } from "./management.service.js";

export type GlobalSearchResult = {
  id: string;
  kind: string;
  title: string;
  detail: string;
  href: string;
};

const MAX_PER_KIND = 6;
const MAX_CANDIDATES_PER_KIND = 20;
const MAX_RESULTS = 14;
const contains = (value: string) => ({ contains: value, mode: "insensitive" as const });

function normalizedQuery(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ");
}

function branchScope(context: AuthContext) {
  if (!isBranchScoped(context)) return [];
  const ids = context.branchIds?.length
    ? context.branchIds
    : context.branchId
      ? [context.branchId]
      : ["__missing__"];
  return [{ OR: [{ branchId: { in: ids } }, { branchIds: { hasSome: ids } }] }];
}

function allTokens<T>(tokens: string[], fields: (token: string) => T) {
  return tokens.map(fields);
}

function permission(context: AuthContext, value: string) {
  return context.role === "SUPER_ADMIN" || context.permissions.includes(value);
}

function score(result: GlobalSearchResult, query: string) {
  const normalized = (value: string) => value.normalize("NFKC").trim().toLocaleLowerCase();
  const q = normalized(query);
  const title = normalized(result.title);
  const detail = normalized(result.detail);
  if (title === q || detail === q) return 0;
  if (title.startsWith(q) || detail.startsWith(q)) return 1;
  if ([...title.split(/\s+/), ...detail.split(/[\s·→]+/)].some((part) => part === q)) return 2;
  if (title.includes(q) || detail.includes(q)) return 3;
  return 4;
}

export async function searchWorkspace(context: AuthContext, input: string) {
  const query = normalizedQuery(input);
  const tokens = [...new Set(query.split(/\s+/).filter(Boolean))].slice(0, 8);
  if (query.length < 2 || !tokens.length) return [];

  const agencyScope = context.role === "SUPER_ADMIN"
    ? {}
    : { agencyId: context.agencyId ?? "__missing__" };
  const branchConditions = branchScope(context);
  const digits = query.replace(/\D/g, "");
  const hasPhoneSearch = digits.length >= 7;

  const jobs: Promise<GlobalSearchResult[]>[] = [];

  if (permission(context, "booking:read")) {
    jobs.push((async () => {
      let phoneMatches = hasPhoneSearch
        ? await prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
            SELECT DISTINCT b.id
            FROM "BookingPassenger" p
            JOIN "Booking" b ON b.id = p."bookingId"
            WHERE (p.phone ILIKE ${`%${digits}%`} OR p.phone ILIKE ${`%${query}%`})
              ${context.role === "SUPER_ADMIN" ? Prisma.empty : Prisma.sql`AND b."agencyId" = ${context.agencyId ?? "__missing__"}`}
              ${isBranchScoped(context) ? Prisma.sql`AND b."branchId" = ${context.branchId ?? "__missing__"}` : Prisma.empty}
            ORDER BY b."createdAt" DESC
            LIMIT ${MAX_CANDIDATES_PER_KIND}
          `)
        : [];
      if (hasPhoneSearch && phoneMatches.length === 0 && digits.length >= 7) {
        phoneMatches = await prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
          SELECT DISTINCT b.id
          FROM "BookingPassenger" p
          JOIN "Booking" b ON b.id = p."bookingId"
          WHERE regexp_replace(p.phone, '[^0-9]', '', 'g') LIKE ${`%${digits}%`}
            ${context.role === "SUPER_ADMIN" ? Prisma.empty : Prisma.sql`AND b."agencyId" = ${context.agencyId ?? "__missing__"}`}
            ${isBranchScoped(context) ? Prisma.sql`AND b."branchId" = ${context.branchId ?? "__missing__"}` : Prisma.empty}
          ORDER BY b."createdAt" DESC
          LIMIT ${MAX_CANDIDATES_PER_KIND}
        `);
      }
      const phoneIds = phoneMatches.map((row) => row.id);
      const rows = await prisma.booking.findMany({
        where: {
          ...(context.role === "SUPER_ADMIN" ? {} : {
            agencyId: context.agencyId ?? "__missing__",
            ...(isBranchScoped(context) ? { branchId: context.branchId ?? "__missing__" } : {}),
          }),
          AND: allTokens(tokens, (token) => ({
            OR: [
              { pnr: contains(token) },
              { trip: { is: { tripCode: contains(token) } } },
              { trip: { is: { route: { is: { OR: [
                { name: contains(token) }, { source: contains(token) }, { destination: contains(token) },
              ] } } } } },
              { passengers: { some: { OR: [
                { firstName: contains(token) }, { lastName: contains(token) },
                { email: contains(token) }, { phone: contains(token) },
              ] } } },
              ...(token.replace(/\D/g, "").length >= 7 && phoneIds.length ? [{ id: { in: phoneIds } }] : []),
            ],
          })),
        },
        select: {
          id: true, pnr: true, totalAmount: true,
          trip: { select: { tripCode: true, route: { select: { source: true, destination: true, name: true } } } },
        },
        orderBy: { createdAt: "desc" },
        take: MAX_CANDIDATES_PER_KIND,
      });
      return rows.map((booking) => ({
        id: booking.id,
        kind: "Booking",
        title: booking.pnr,
        detail: `${booking.trip.route.source} → ${booking.trip.route.destination} · ₹${Number(booking.totalAmount).toFixed(2)}`,
        href: `/dashboard/bookings/${encodeURIComponent(booking.pnr)}`,
      }));
    })());

    jobs.push(
      listCustomers(context, { search: query, limit: MAX_CANDIDATES_PER_KIND }).then((page) =>
        page.data.map((customer) => ({
          id: customer.id,
          kind: "Passenger",
          title: `${customer.firstName} ${customer.lastName}`.trim(),
          detail: customer.email || customer.phone || `${customer.bookings} booking${customer.bookings === 1 ? "" : "s"}`,
          href: `/dashboard/customers/${encodeURIComponent(customer.id)}`,
        })),
      ),
    );
  }

  if (permission(context, "trip:read")) {
    jobs.push(
      prisma.trip.findMany({
        where: {
          ...agencyScope,
          deletedAt: null,
          AND: [...branchConditions, ...allTokens(tokens, (token) => ({
            OR: [
              { tripCode: contains(token) },
              { route: { is: { OR: [
                { name: contains(token) }, { code: contains(token) },
                { source: contains(token) }, { destination: contains(token) },
              ] } } },
              { itinerary: { some: { OR: [
                { city: contains(token) }, { place: contains(token) }, { title: contains(token) },
              ] } } },
            ],
          }))],
        },
        select: {
          id: true, tripCode: true, type: true, travelDate: true,
          route: { select: { source: true, destination: true, name: true } },
        },
        orderBy: [{ travelDate: "desc" }, { id: "asc" }],
        take: MAX_CANDIDATES_PER_KIND,
      }).then((rows) => rows.map((trip) => ({
        id: trip.id,
        kind: trip.type === "TOUR" ? "Tour package" : "Normal trip",
        title: trip.tripCode,
        detail: `${trip.route.source} → ${trip.route.destination} · ${trip.travelDate.toISOString().slice(0, 10)}`,
        href: `/dashboard/trips/${trip.id}`,
      }))),
    );
  }

  if (permission(context, "bus:read")) {
    jobs.push(
      prisma.bus.findMany({
        where: {
          ...agencyScope, deletedAt: null,
          AND: [...branchConditions, ...allTokens(tokens, (token) => ({ OR: [
            { busNumber: contains(token) }, { registrationNumber: contains(token) },
            { operatorName: contains(token) },
          ] }))],
        },
        select: { id: true, busNumber: true, registrationNumber: true, operatorName: true },
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        take: MAX_CANDIDATES_PER_KIND,
      }).then((rows) => rows.map((bus) => ({
        id: bus.id, kind: "Bus", title: bus.busNumber,
        detail: `${bus.registrationNumber || "No registration"} · ${bus.operatorName || "No operator"}`,
        href: `/dashboard/buses/${bus.id}`,
      }))),
    );
  }

  if (permission(context, "route:read")) {
    jobs.push(
      prisma.route.findMany({
        where: {
          ...agencyScope, deletedAt: null,
          AND: allTokens(tokens, (token) => ({ OR: [
            { name: contains(token) }, { code: contains(token) },
            { source: contains(token) }, { destination: contains(token) },
            { stops: { some: { deletedAt: null, OR: [ { name: contains(token) }, { city: contains(token) } ] } } },
          ] })),
        },
        select: { id: true, name: true, code: true, source: true, destination: true },
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        take: MAX_CANDIDATES_PER_KIND,
      }).then((rows) => rows.map((route) => ({
        id: route.id, kind: "Route", title: route.name,
        detail: `${route.source} → ${route.destination} · ${route.code}`,
        href: `/dashboard/routes/${route.id}`,
      }))),
    );
  }

  if (permission(context, "stop:read")) {
    jobs.push(
      prisma.stop.findMany({
        where: {
          deletedAt: null, route: { is: { ...agencyScope, deletedAt: null } },
          AND: allTokens(tokens, (token) => ({ OR: [
            { name: contains(token) }, { city: contains(token) },
            { route: { is: { OR: [ { name: contains(token) }, { source: contains(token) }, { destination: contains(token) } ] } } },
          ] })),
        },
        select: { id: true, name: true, city: true, route: { select: { id: true, name: true } } },
        orderBy: [{ route: { name: "asc" } }, { sequence: "asc" }],
        take: MAX_CANDIDATES_PER_KIND,
      }).then((rows) => rows.map((stop) => ({
        id: stop.id, kind: "Stop", title: stop.name,
        detail: `${stop.city || stop.route.name} · Stop`,
        href: `/dashboard/routes/${stop.route.id}`,
      }))),
    );
  }

  if (permission(context, "driver:read")) {
    jobs.push((async () => {
      const scopedBranches = context.branchIds?.length
        ? context.branchIds
        : context.branchId
          ? [context.branchId]
          : ["__missing__"];
      const driverPhoneBranchScope = isBranchScoped(context)
        ? Prisma.sql`AND (d."branchId" IN (${Prisma.join(scopedBranches)}) OR d."branchIds" && ARRAY[${Prisma.join(scopedBranches)}]::text[])`
        : Prisma.empty;
      let phoneMatches = hasPhoneSearch
        ? await prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
            SELECT d.id
            FROM "Driver" d
            WHERE d."deletedAt" IS NULL
              AND (d.phone ILIKE ${`%${digits}%`} OR d.phone ILIKE ${`%${query}%`})
              ${context.role === "SUPER_ADMIN" ? Prisma.empty : Prisma.sql`AND d."agencyId" = ${context.agencyId ?? "__missing__"}`}
              ${driverPhoneBranchScope}
            ORDER BY d."updatedAt" DESC
            LIMIT ${MAX_CANDIDATES_PER_KIND}
          `)
        : [];
      if (hasPhoneSearch && phoneMatches.length === 0 && digits.length >= 7) {
        phoneMatches = await prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
          SELECT d.id
          FROM "Driver" d
          WHERE d."deletedAt" IS NULL
            AND regexp_replace(d.phone, '[^0-9]', '', 'g') LIKE ${`%${digits}%`}
            ${context.role === "SUPER_ADMIN" ? Prisma.empty : Prisma.sql`AND d."agencyId" = ${context.agencyId ?? "__missing__"}`}
            ${driverPhoneBranchScope}
          ORDER BY d."updatedAt" DESC
          LIMIT ${MAX_CANDIDATES_PER_KIND}
        `);
      }
      const phoneIds = phoneMatches.map((row) => row.id);
      const rows = await prisma.driver.findMany({
        where: {
          ...agencyScope, deletedAt: null,
          AND: [...branchConditions, ...allTokens(tokens, (token) => ({ OR: [
            { firstName: contains(token) }, { lastName: contains(token) },
            { phone: contains(token) }, { email: contains(token) }, { licenseNumber: contains(token) },
            ...(token.replace(/\D/g, "").length >= 7 && phoneIds.length ? [{ id: { in: phoneIds } }] : []),
          ] }))],
        },
        select: { id: true, firstName: true, lastName: true, phone: true, licenseNumber: true },
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        take: MAX_CANDIDATES_PER_KIND,
      });
      return rows.map((driver) => ({
        id: driver.id, kind: "Driver", title: `${driver.firstName} ${driver.lastName}`.trim(),
        detail: `${driver.phone} · ${driver.licenseNumber}`,
        href: `/dashboard/drivers/${driver.id}`,
      }));
    })());
  }

  if (permission(context, "agent:read") && canManageTeam(context.role) && context.agencyId) {
    jobs.push(
      listAgents(context, context.agencyId, { search: query, limit: MAX_CANDIDATES_PER_KIND }).then((page) =>
        page.data.map((agent) => ({
          id: agent.id, kind: "Agent", title: `${agent.firstName} ${agent.lastName}`.trim(),
          detail: agent.email || agent.phone || "Agent",
          href: `/dashboard/agents/${agent.id}`,
        })),
      ),
    );
  }

  const groups = await Promise.all(jobs);
  const deduped = new Map<string, GlobalSearchResult>();
  for (const result of groups.flat()) {
    const key = `${result.kind}:${result.id}`;
    if (!deduped.has(key)) deduped.set(key, result);
  }
  const perKind = new Map<string, number>();
  return [...deduped.values()]
    .sort((left, right) => score(left, query) - score(right, query) || left.title.localeCompare(right.title))
    .filter((result) => {
      const count = perKind.get(result.kind) ?? 0;
      if (count >= MAX_PER_KIND) return false;
      perKind.set(result.kind, count + 1);
      return true;
    })
    .slice(0, MAX_RESULTS);
}
