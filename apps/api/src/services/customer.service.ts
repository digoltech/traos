import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import type { AuthContext } from "../types/auth.js";
import { isBranchScoped } from "../middleware/tenant-policy.js";
import { notifyAgencyActivity } from "./activity-notifications.service.js";
import { actorAndBranchNames } from "./record-attribution.service.js";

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
  profileId: string | null;
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  leadSource: string;
  leadDetails: string | null;
  address: string | null;
  notes: string | null;
  bookings: number;
  branchName: string | null;
  addedBy: string | null;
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
  branch?: string;
  employee?: string;
};
export async function listCustomers(
  context: AuthContext,
  query: CustomerQuery,
  db: Pick<Prisma.TransactionClient, "$queryRaw"> = prisma,
) {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(50, Math.max(1, query.limit ?? 20));

  let targetPassengerScope = Prisma.empty;
  let targetProfileScope = Prisma.empty;

  if (query.id) {
    if (query.id.includes(":")) {
      const parts = query.id.split(":");
      if (parts.length === 3) {
        const [phone, firstName, lastName] = parts;
        targetPassengerScope = Prisma.sql`AND p.phone = ${phone} AND p."firstName" = ${firstName} AND p."lastName" = ${lastName}`;
        targetProfileScope = Prisma.sql`AND c.phone = ${phone} AND c."firstName" = ${firstName} AND c."lastName" = ${lastName}`;
      } else {
        return {
          data: [],
          meta: { page, limit, total: 0, totalPages: 1 },
        };
      }
    } else {
      const profile = await prisma.customer.findFirst({
        where: {
          id: query.id,
          deletedAt: null,
          ...(context.role === "SUPER_ADMIN" ? {} : { agencyId: context.agencyId ?? "__missing__" }),
          ...(isBranchScoped(context) ? { branchId: context.branchId ?? "__missing__" } : {}),
        },
        select: { firstName: true, lastName: true, phone: true },
      });
      if (!profile) {
        return {
          data: [],
          meta: { page, limit, total: 0, totalPages: 1 },
        };
      }
      targetPassengerScope = Prisma.sql`AND p.phone = ${profile.phone} AND p."firstName" = ${profile.firstName} AND p."lastName" = ${profile.lastName}`;
      targetProfileScope = Prisma.sql`AND c.id = ${query.id}`;
    }
  }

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
      (jsonb_agg(jsonb_build_object('pnr', b.pnr, 'status', b.status, 'createdAt', b."createdAt", 'route', r.source || ' → ' || r.destination, 'branchName', booking_branch.name, 'addedBy', NULLIF(trim(booker."firstName" || ' ' || booker."lastName"), '')) ORDER BY b."createdAt" DESC, b.id DESC, p.id DESC))->0 AS "latestBooking"
    FROM "BookingPassenger" p JOIN "Booking" b ON b.id = p."bookingId"
    JOIN "Trip" t ON t.id = b."tripId" JOIN "Route" r ON r.id = t."routeId"
    LEFT JOIN "Branch" booking_branch ON booking_branch.id = b."branchId"
    LEFT JOIN "User" booker ON booker.id = b."bookedById"
    WHERE ${bookingScope} ${targetPassengerScope} GROUP BY b."agencyId", p."firstName", p."lastName", p.phone
  ), profiles AS (
    SELECT c.*, customer_branch.name AS "branchName", creator.name AS "addedBy", CASE WHEN t.id IS NULL THEN NULL ELSE jsonb_build_object('id',t.id,'tripCode',t."tripCode",'route',r.source || ' → ' || r.destination,'travelDate',t."travelDate") END AS trip
    FROM "Customer" c LEFT JOIN "Trip" t ON t.id = c."tripId" LEFT JOIN "Route" r ON r.id = t."routeId"
    LEFT JOIN "Branch" customer_branch ON customer_branch.id = c."branchId"
    LEFT JOIN LATERAL (SELECT NULLIF(trim(u."firstName" || ' ' || u."lastName"), '') AS name FROM "AuditLog" a JOIN "User" u ON u.id = a."actorId" WHERE a."entityType" = 'Customer' AND a.action = 'CUSTOMER_CREATED' AND a."entityId" = c.id ORDER BY a."createdAt" ASC LIMIT 1) creator ON TRUE
    WHERE ${customerScope} AND c."deletedAt" IS NULL ${targetProfileScope}
  ), combined AS (
    SELECT c.id, c.id AS "profileId", c."firstName", c."lastName", c.phone, COALESCE(c.email,p.email) AS email, c."leadSource", c."leadDetails", c.address, c.notes, COALESCE(p.bookings,0)::int AS bookings, p."latestBooking", c.trip, COALESCE(c."branchName", p."latestBooking"->>'branchName') AS "branchName", COALESCE(c."addedBy", p."latestBooking"->>'addedBy') AS "addedBy"
    FROM profiles c LEFT JOIN passengers p ON p."agencyId"=c."agencyId" AND p."firstName"=c."firstName" AND p."lastName"=c."lastName" AND p.phone=c.phone
    UNION ALL
    SELECT p.phone || ':' || p."firstName" || ':' || p."lastName" AS id, NULL AS "profileId", p."firstName", p."lastName", p.phone, p.email, 'BOOKING' AS "leadSource", NULL, NULL, NULL, p.bookings, p."latestBooking", NULL, p."latestBooking"->>'branchName', p."latestBooking"->>'addedBy'
    FROM passengers p WHERE NOT EXISTS(SELECT 1 FROM "Customer" c WHERE c."agencyId"=p."agencyId" AND c."firstName"=p."firstName" AND c."lastName"=p."lastName" AND c.phone=p.phone)
  )`;
  const conditions = [Prisma.sql`TRUE`];
  if (query.id) conditions.push(Prisma.sql`c.id = ${query.id}`);
  if (query.branch?.trim()) {
    const bTerm = `%${query.branch.trim().replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(Prisma.sql`c."branchName" ILIKE ${bTerm}`);
  }
  if (query.employee?.trim()) {
    const eTerm = `%${query.employee.trim().replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(Prisma.sql`c."addedBy" ILIKE ${eTerm}`);
  }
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
        ? Prisma.sql`(c.phone ILIKE ${`%${digits}%`} OR regexp_replace(c.phone, '[^0-9]', '', 'g') LIKE ${`%${digits}%`})`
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
  let normalizedId = id;
  if (id.includes("%")) {
    try { normalizedId = decodeURIComponent(id); } catch { /* Keep the literal ID. */ }
  }
  const result = await listCustomers(context, { id: normalizedId, limit: 1 });
  if (result.data[0]) return result.data[0];
  // Passenger-only customers have a generated list ID, not a Customer row.
  // Resolve that ID from the source bookings when the list projection is stale.
  const parts = normalizedId.split(":");
  if (parts.length !== 3) fail(404, "Customer not found");
  const [phone, firstName, lastName] = parts;
  const tombstone = await prisma.customer.findFirst({ where: { phone, firstName, lastName, deletedAt: { not: null },
    ...(context.role === "SUPER_ADMIN" ? {} : { agencyId: context.agencyId ?? "__missing__" }),
    ...(isBranchScoped(context) ? { branchId: context.branchId ?? "__missing__" } : {}) }, select: { id: true } });
  if (tombstone) fail(404, "Customer not found");
  const where = {
    ...(context.role === "SUPER_ADMIN" ? {} : { agencyId: context.agencyId ?? "__missing__" }),
    ...(isBranchScoped(context) ? { branchId: context.branchId ?? "__missing__" } : {}),
    passengers: { some: { phone, firstName, lastName } },
  };
  const [booking, count] = await Promise.all([
    prisma.booking.findFirst({ where, orderBy: { createdAt: "desc" }, include: { passengers: { where: { phone, firstName, lastName } }, trip: { include: { route: true } } } }),
    prisma.booking.count({ where }),
  ]);
  if (!booking) fail(404, "Customer not found");
  const names = await actorAndBranchNames([booking.bookedById], [booking.branchId]);
  return {
    id: normalizedId, profileId: null, firstName, lastName, phone,
    email: booking.passengers[0]?.email ?? null, leadSource: "BOOKING", leadDetails: null, address: null, notes: null,
    bookings: count, branchName: names.branches.get(booking.branchId) ?? null, addedBy: names.actors.get(booking.bookedById) ?? null,
    latestBooking: { pnr: booking.pnr, status: booking.status, createdAt: booking.createdAt, route: `${booking.trip.route.source} → ${booking.trip.route.destination}` },
    trip: null,
  };
}

function customerRecordScope(context: AuthContext, id: string) {
  return { id, deletedAt: null, agencyId: context.agencyId ?? "__missing__",
    ...(isBranchScoped(context) ? { branchId: context.branchId ?? "__missing__" } : {}) };
}

export async function updateCustomer(context: AuthContext, id: string, body: unknown) {
  const input = customerInput.partial().refine((value) => Object.keys(value).length > 0).parse(body);
  const existing = await prisma.customer.findFirst({ where: customerRecordScope(context, id) });
  if (!existing) {
    const passenger = await getCustomer(context, id);
    if (passenger.profileId) fail(404, "Customer profile not found");
    if ((input.firstName !== undefined && input.firstName !== passenger.firstName) ||
      (input.lastName !== undefined && input.lastName !== passenger.lastName) ||
      (input.phone !== undefined && input.phone !== passenger.phone))
      fail(409, "Name and phone cannot change after bookings exist");
    return createCustomer(context, {
      firstName: input.firstName ?? passenger.firstName, lastName: input.lastName ?? passenger.lastName,
      phone: input.phone ?? passenger.phone, email: input.email ?? passenger.email ?? "",
      leadSource: input.leadSource ?? "OTHER", leadDetails: input.leadDetails ?? "",
      address: input.address ?? "", notes: input.notes ?? "", ...(input.tripId ? { tripId: input.tripId } : {}),
    });
  }
  if ((input.firstName !== undefined && input.firstName !== existing.firstName) ||
    (input.lastName !== undefined && input.lastName !== existing.lastName) ||
    (input.phone !== undefined && input.phone !== existing.phone)) {
    const historicalBookings = await prisma.booking.count({ where: { agencyId: existing.agencyId,
      passengers: { some: { firstName: existing.firstName, lastName: existing.lastName, phone: existing.phone } } } });
    if (historicalBookings) fail(409, "Name and phone cannot change after bookings exist");
  }
  if (input.tripId) {
    if (!context.permissions.includes("trip:read")) fail(403, "You do not have permission to link a trip");
    const trip = await prisma.trip.findFirst({ where: { id: input.tripId, agencyId: existing.agencyId, deletedAt: null,
      ...(isBranchScoped(context) ? { OR: [{ branchId: context.branchId! }, { branchIds: { has: context.branchId! } }] } : {}) }, select: { id: true } });
    if (!trip) fail(404, "The selected trip is not available in your workspace");
  }
  try {
    return await prisma.$transaction(async (tx) => {
      const updated = await tx.customer.update({ where: { id }, data: { ...input, ...(input.email !== undefined ? { email: input.email || null } : {}), ...(input.tripId !== undefined ? { tripId: input.tripId || null } : {}) } });
      await tx.auditLog.create({ data: { agencyId: existing.agencyId, branchId: existing.branchId, actorId: context.userId, action: "CUSTOMER_UPDATED", entityType: "Customer", entityId: id } });
      return updated;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") fail(409, "A customer with this name and phone number already exists");
    throw error;
  }
}

export async function deleteCustomer(context: AuthContext, id: string) {
  const existing = await prisma.customer.findFirst({ where: customerRecordScope(context, id) });
  if (!existing) {
    const passenger = await getCustomer(context, id);
    const source = await prisma.booking.findFirst({ where: { agencyId: context.agencyId ?? "__missing__",
      ...(isBranchScoped(context) ? { branchId: context.branchId ?? "__missing__" } : {}),
      passengers: { some: { firstName: passenger.firstName, lastName: passenger.lastName, phone: passenger.phone } } },
      select: { agencyId: true, branchId: true } });
    if (!source) fail(404, "Customer not found");
    await prisma.$transaction(async (tx) => {
      const deleted = await tx.customer.create({ data: { agencyId: source.agencyId, branchId: source.branchId,
        firstName: passenger.firstName, lastName: passenger.lastName, phone: passenger.phone,
        email: passenger.email, leadSource: "BOOKING", deletedAt: new Date() } });
      await tx.auditLog.create({ data: { agencyId: source.agencyId, branchId: source.branchId, actorId: context.userId,
        action: "CUSTOMER_DELETED", entityType: "Customer", entityId: deleted.id } });
    });
    return { deleted: true };
  }
  await prisma.$transaction(async (tx) => {
    await tx.customer.update({ where: { id }, data: { deletedAt: new Date() } });
    await tx.auditLog.create({ data: { agencyId: existing.agencyId, branchId: existing.branchId, actorId: context.userId, action: "CUSTOMER_DELETED", entityType: "Customer", entityId: id } });
  });
  return { deleted: true };
}

async function customerBookingWhere(context: AuthContext, id: string): Promise<Prisma.BookingWhereInput> {
  const customer = await getCustomer(context, id);
  return {
    ...(context.role === "SUPER_ADMIN" ? {} : { agencyId: context.agencyId ?? "__missing__" }),
    ...(isBranchScoped(context) ? { branchId: context.branchId ?? "__missing__" } : {}),
    passengers: { some: { firstName: customer.firstName, lastName: customer.lastName, phone: customer.phone } },
  };
}

export async function getCustomerBookings(context: AuthContext, id: string, query: {
  page: number; limit: number; search?: string; status?: "CONFIRMED" | "CANCELLED"; type?: "TRANSPORT" | "TOUR"; date?: string;
}) {
  const page = Math.max(1, query.page);
  const limit = Math.min(50, Math.max(1, query.limit));
  const identity = await customerBookingWhere(context, id);
  const search = query.search?.trim();
  const where: Prisma.BookingWhereInput = {
    ...identity,
    ...(query.status ? { status: query.status } : {}),
    ...(query.type || query.date ? { trip: { ...(query.type ? { type: query.type } : {}), ...(query.date ? { travelDate: { gte: new Date(`${query.date}T00:00:00.000Z`), lt: new Date(new Date(`${query.date}T00:00:00.000Z`).getTime() + 86_400_000) } } : {}) } } : {}),
    ...(search ? { OR: [
      { pnr: { contains: search, mode: "insensitive" } },
      { trip: { tripCode: { contains: search, mode: "insensitive" } } },
      { trip: { route: { OR: [{ source: { contains: search, mode: "insensitive" } }, { destination: { contains: search, mode: "insensitive" } }] } } },
      { passengers: { some: { OR: [{ firstName: { contains: search, mode: "insensitive" } }, { lastName: { contains: search, mode: "insensitive" } }] } } },
    ] } : {}),
  };
  const [bookings, total] = await Promise.all([
    prisma.booking.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * limit, take: limit,
      select: { id: true, pnr: true, status: true, currency: true, totalAmount: true, createdAt: true, branchId: true, bookedById: true,
        passengers: { select: { id: true, firstName: true, lastName: true, phone: true, seatName: true } },
        trip: { select: { id: true, tripCode: true, type: true, travelDate: true, route: { select: { source: true, destination: true } } } } } }),
    prisma.booking.count({ where }),
  ]);
  const names = await actorAndBranchNames(bookings.map((row) => row.bookedById), bookings.map((row) => row.branchId));
  return { data: bookings.map((row) => ({ ...row, branchName: names.branches.get(row.branchId) ?? row.branchId, addedBy: names.actors.get(row.bookedById) ?? null })),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

export async function getCustomerStats(context: AuthContext, id: string) {
  const where = await customerBookingWhere(context, id);
  const bookings = await prisma.booking.findMany({ where, select: { status: true, totalAmount: true, createdAt: true, trip: { select: { type: true } } } });
  const months = new Map<string, { month: string; bookings: number; value: number }>();
  const status = { confirmed: 0, cancelled: 0 };
  const type = { transport: 0, tour: 0 };
  let totalValue = 0;
  for (const booking of bookings) {
    const month = booking.createdAt.toISOString().slice(0, 7);
    const bucket = months.get(month) ?? { month, bookings: 0, value: 0 };
    bucket.bookings += 1;
    bucket.value += Number(booking.totalAmount);
    months.set(month, bucket);
    totalValue += Number(booking.totalAmount);
    if (booking.status === "CANCELLED") status.cancelled += 1; else status.confirmed += 1;
    if (booking.trip.type === "TOUR") type.tour += 1; else type.transport += 1;
  }
  return { totalBookings: bookings.length, totalValue, averageValue: bookings.length ? totalValue / bookings.length : 0,
    status, type, monthly: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)) };
}
