import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import type { AuthContext } from "../types/auth.js";
import { isBranchScoped } from "../middleware/tenant-policy.js";
import { notifyAgencyActivity } from "./activity-notifications.service.js";

export const customerInput = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().max(80).default(""),
  phone: z
    .string()
    .trim()
    .regex(/^[+0-9() .-]{7,25}$/)
    .refine((value) => value.replace(/\D/g, "").length >= 7),
  email: z.union([z.email(), z.literal("")]).optional(),
  leadSource: z.enum([
    "WEBSITE",
    "REFERRAL",
    "WALK_IN",
    "PHONE",
    "SOCIAL_MEDIA",
    "OTHER",
  ]),
  leadDetails: z.string().trim().max(250).optional(),
  address: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(2000).optional(),
  tripId: z.string().trim().min(1).optional(),
});
function fail(statusCode: number, message: string): never {
  throw Object.assign(new Error(message), {
    statusCode,
    code: statusCode === 409 ? "CONFLICT" : "INVALID_REQUEST",
  });
}
export async function createCustomer(context: AuthContext, body: unknown) {
  const input = customerInput.parse(body);
  if (!context.agencyId || (isBranchScoped(context) && !context.branchId))
    fail(403, "An agency and valid branch scope are required to add customers");
  let branchId = context.branchId;
  if (input.tripId) {
    if (!context.permissions.includes("trip:read"))
      fail(403, "You do not have permission to link a trip");
    const trip = await prisma.trip.findFirst({
      where: {
        id: input.tripId,
        deletedAt: null,
        agencyId: context.agencyId,
        ...(isBranchScoped(context)
          ? { OR: [{ branchId: context.branchId! }, { branchIds: { has: context.branchId! } }] }
          : {}),
      },
      select: { branchId: true },
    });
    if (!trip)
      fail(404, "The selected trip is not available in your workspace");
    branchId = isBranchScoped(context) ? context.branchId! : trip.branchId;
  }
  try {
    const customer = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.create({
        data: {
          ...input,
          email: input.email || null,
          tripId: input.tripId || null,
          agencyId: context.agencyId!,
          branchId,
        },
      });
      await tx.auditLog.create({
        data: {
          agencyId: context.agencyId!,
          branchId,
          actorId: context.userId,
          action: "CUSTOMER_CREATED",
          entityType: "Customer",
          entityId: customer.id,
        },
      });
      return customer;
    });
    await notifyAgencyActivity({
      agencyId: context.agencyId!,
      branchId,
      entityType: "customer",
      entityId: customer.id,
      label: `${customer.firstName} ${customer.lastName}`.trim(),
      path: `/dashboard/customers/${customer.id}`,
    });
    return customer;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      fail(
        409,
        "A customer with this name and phone number already exists in your agency",
      );
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    )
      fail(
        409,
        "The selected trip or branch is no longer available. Refresh and try again.",
      );
    throw error;
  }
}

type CustomerRow = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  leadSource: string;
  leadDetails: string | null;
  address: string | null;
  notes: string | null;
  bookings: number;
  latestBooking: {
    pnr: string;
    status: string;
    createdAt: string;
    route: string;
  } | null;
  trip: {
    id: string;
    tripCode: string;
    route: string;
    travelDate: string;
  } | null;
};
export type CustomerQuery = {
  search?: string;
  page?: number;
  limit?: number;
  id?: string;
  sortBy?: string;
  sortDirection?: "asc" | "desc";
};
export async function listCustomers(
  context: AuthContext,
  query: CustomerQuery,
  db: Pick<Prisma.TransactionClient, "$queryRaw"> = prisma,
) {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(50, Math.max(1, query.limit ?? 20));
  const bookingScope =
    context.role === "SUPER_ADMIN"
      ? Prisma.sql`TRUE`
      : Prisma.sql`b."agencyId" = ${context.agencyId ?? "__missing__"} ${isBranchScoped(context) ? Prisma.sql`AND b."branchId" = ${context.branchId ?? "__missing__"}` : Prisma.empty}`;
  const customerScope =
    context.role === "SUPER_ADMIN"
      ? Prisma.sql`TRUE`
      : Prisma.sql`c."agencyId" = ${context.agencyId ?? "__missing__"} ${isBranchScoped(context) ? Prisma.sql`AND c."branchId" = ${context.branchId ?? "__missing__"}` : Prisma.empty}`;
  const cte = Prisma.sql`WITH passengers AS (
    SELECT b."agencyId", p."firstName", p."lastName", p.phone, COUNT(*)::int AS bookings,
      (array_agg(p.email ORDER BY b."createdAt" DESC, b.id DESC, p.id DESC))[1] AS email,
      (jsonb_agg(jsonb_build_object('pnr', b.pnr, 'status', b.status, 'createdAt', b."createdAt", 'route', r.source || ' → ' || r.destination) ORDER BY b."createdAt" DESC, b.id DESC, p.id DESC))->0 AS "latestBooking"
    FROM "BookingPassenger" p JOIN "Booking" b ON b.id = p."bookingId"
    JOIN "Trip" t ON t.id = b."tripId" JOIN "Route" r ON r.id = t."routeId"
    WHERE ${bookingScope} GROUP BY b."agencyId", p."firstName", p."lastName", p.phone
  ), profiles AS (
    SELECT c.*, CASE WHEN t.id IS NULL THEN NULL ELSE jsonb_build_object('id',t.id,'tripCode',t."tripCode",'route',r.source || ' → ' || r.destination,'travelDate',t."travelDate") END AS trip
    FROM "Customer" c LEFT JOIN "Trip" t ON t.id = c."tripId" LEFT JOIN "Route" r ON r.id = t."routeId" WHERE ${customerScope}
  ), combined AS (
    SELECT c.id, c."firstName", c."lastName", c.phone, COALESCE(c.email,p.email) AS email, c."leadSource", c."leadDetails", c.address, c.notes, COALESCE(p.bookings,0)::int AS bookings, p."latestBooking", c.trip
    FROM profiles c LEFT JOIN passengers p ON p."agencyId"=c."agencyId" AND p."firstName"=c."firstName" AND p."lastName"=c."lastName" AND p.phone=c.phone
    UNION ALL
    SELECT p.phone || ':' || p."firstName" || ':' || p."lastName" AS id, p."firstName", p."lastName", p.phone, p.email, 'BOOKING' AS "leadSource", NULL, NULL, NULL, p.bookings, p."latestBooking", NULL
    FROM passengers p WHERE NOT EXISTS(SELECT 1 FROM profiles c WHERE c."agencyId"=p."agencyId" AND c."firstName"=p."firstName" AND c."lastName"=p."lastName" AND c.phone=p.phone)
  )`;
  const conditions = [Prisma.sql`TRUE`];
  if (query.id) conditions.push(Prisma.sql`c.id = ${query.id}`);
  if (query.search?.trim()) {
    // Header search sends the whole input (for example "Rahil Vohra"), while
    // names are stored in separate columns. Match the combined name and let
    // every query token match any searchable field so partial/reordered input
    // works too. Keep the predicates parameterized and bounded by list limit.
    const tokens = [...new Set(query.search.trim().split(/\s+/).filter(Boolean))].slice(0, 8);
    const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");
    const tokenConditions = tokens.map((token) => {
      const pattern = `%${escapeLike(token)}%`;
      const digits = token.replace(/\D/g, "");
      const phoneMatch = digits.length >= 7
        ? Prisma.sql`regexp_replace(c.phone, '[^0-9]', '', 'g') LIKE ${`%${digits}%`}`
        : Prisma.sql`c.phone ILIKE ${pattern}`;
      return Prisma.sql`(c."firstName" ILIKE ${pattern} OR c."lastName" ILIKE ${pattern} OR (c."firstName" || ' ' || c."lastName") ILIKE ${`%${escapeLike(query.search!.trim())}%`} OR ${phoneMatch} OR c.email ILIKE ${pattern})`;
    });
    conditions.push(Prisma.join(tokenConditions, " AND "));
  }
  const where = Prisma.join(conditions, " AND ");
  const sorting: Record<string, Prisma.Sql> = {
    name: Prisma.sql`lower(c."firstName" || ' ' || c."lastName")`,
    phone: Prisma.sql`c.phone`,
    email: Prisma.sql`c.email`,
    bookings: Prisma.sql`c.bookings`,
    latest: Prisma.sql`c."latestBooking"->>'createdAt'`,
    leadSource: Prisma.sql`c."leadSource"`,
  };
  const order = sorting[query.sortBy ?? "name"] ?? sorting.name;
  const direction =
    query.sortDirection === "desc" ? Prisma.sql`DESC` : Prisma.sql`ASC`;
  const searchOrder = query.search?.trim()
    ? Prisma.sql`CASE
        WHEN lower(c."firstName" || ' ' || c."lastName") = lower(${query.search.trim()})
          OR lower(COALESCE(c.email, '')) = lower(${query.search.trim()}) THEN 0
        WHEN lower(c."firstName" || ' ' || c."lastName") LIKE lower(${`${query.search.trim()}%`}) THEN 1
        ELSE 2
      END`
    : order;
  const rows = await db.$queryRaw<(CustomerRow & { __total: bigint })[]>(
    Prisma.sql`${cte} SELECT c.*, COUNT(*) OVER() AS "__total" FROM combined c WHERE ${where} ORDER BY ${searchOrder} ASC, ${order} ${direction} NULLS LAST, c.id ASC LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
  );
  // An out-of-range page has no row to carry the window count.
  const total = rows.length
    ? Number(rows[0].__total)
    : Number(
        (
          await db.$queryRaw<{ total: bigint }[]>(
            Prisma.sql`${cte} SELECT COUNT(*) AS total FROM combined c WHERE ${where}`,
          )
        )[0]?.total ?? 0,
      );
  const data = rows.map(({ __total, ...customer }) => {
    void __total;
    return customer;
  });
  return {
    data,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
export async function getCustomer(context: AuthContext, id: string) {
  const result = await listCustomers(context, { id, limit: 1 });
  if (!result.data[0]) fail(404, "Customer not found");
  return result.data[0];
}
