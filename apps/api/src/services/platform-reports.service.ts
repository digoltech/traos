import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma.js";

export const reportSections = [
  "bookings",
  "revenue",
  "buses",
  "routes",
  "branches",
  "agents",
  "occupancy",
] as const;
export type ReportSection = (typeof reportSections)[number];
export type ReportFilters = {
  section: ReportSection;
  from: string;
  to: string;
  timezone: string;
  agencyId?: string;
  branchId?: string;
  tripType?: "TRANSPORT" | "TOUR";
  page: number;
  limit: number;
};

type CurrencyTotal = {
  currency: string;
  grossBooked: number;
  payments: number;
  refunds: number;
  netCollections: number;
};
type RawCurrency = {
  currency: string;
  grossBooked: string | number;
  payments: string | number;
  refunds: string | number;
};
type RawRow = {
  id: string;
  name: string;
  agencyName: string | null;
  branchName: string | null;
  status: string;
  bookings: number;
  confirmed: number;
  cancellations: number;
  trips: number;
  sold: number;
  capacity: number;
  currencies: RawCurrency[];
  total: bigint;
};
type RawSummary = {
  bookings: number;
  confirmed: number;
  cancellations: number;
  trips: number;
  sold: number;
  capacity: number;
  active: number;
  inactive: number;
  currencies: RawCurrency[];
};
type RawTrend = {
  day: string;
  currency: string;
  bookings: number;
  payments: string | number;
  refunds: string | number;
  sold: number;
  capacity: number;
};

const entitySql: Record<ReportSection, Prisma.Sql> = {
  bookings: Prisma.sql`SELECT a.id, a.name, a.status::text AS status, a.id AS "agencyId", NULL::text AS "branchId", NULL::text AS "agencyName", NULL::text AS "branchName" FROM "Agency" a`,
  revenue: Prisma.sql`SELECT a.id, a.name, a.status::text AS status, a.id AS "agencyId", NULL::text AS "branchId", NULL::text AS "agencyName", NULL::text AS "branchName" FROM "Agency" a`,
  occupancy: Prisma.sql`SELECT a.id, a.name, a.status::text AS status, a.id AS "agencyId", NULL::text AS "branchId", NULL::text AS "agencyName", NULL::text AS "branchName" FROM "Agency" a`,
  buses: Prisma.sql`SELECT b.id, b."busNumber" || ' · ' || b."registrationNumber" AS name, b.status::text AS status, b."agencyId", b."branchId", a.name AS "agencyName", br.name AS "branchName" FROM "Bus" b JOIN "Agency" a ON a.id = b."agencyId" JOIN "Branch" br ON br.id = b."branchId"`,
  routes: Prisma.sql`SELECT r.id, r.name || ' · ' || r.source || ' → ' || r.destination AS name, r.status::text AS status, r."agencyId", NULL::text AS "branchId", a.name AS "agencyName", NULL::text AS "branchName" FROM "Route" r JOIN "Agency" a ON a.id = r."agencyId"`,
  branches: Prisma.sql`SELECT br.id, br.name, br.status::text AS status, br."agencyId", br.id AS "branchId", a.name AS "agencyName", NULL::text AS "branchName" FROM "Branch" br JOIN "Agency" a ON a.id = br."agencyId"`,
  agents: Prisma.sql`SELECT u.id, u."firstName" || ' ' || u."lastName" AS name, u.status::text AS status, u."agencyId", u."branchId", a.name AS "agencyName", br.name AS "branchName" FROM "User" u JOIN "Agency" a ON a.id = u."agencyId" LEFT JOIN "Branch" br ON br.id = u."branchId" JOIN "Role" role ON role.id = u."roleId" WHERE role.code = 'AGENT'`,
};

const bookingKey: Record<ReportSection, Prisma.Sql> = {
  bookings: Prisma.sql`b."agencyId"`,
  revenue: Prisma.sql`b."agencyId"`,
  occupancy: Prisma.sql`b."agencyId"`,
  buses: Prisma.sql`t."busId"`,
  routes: Prisma.sql`t."routeId"`,
  branches: Prisma.sql`b."branchId"`,
  agents: Prisma.sql`b."bookedById"`,
};
const tripKey: Record<ReportSection, Prisma.Sql> = {
  bookings: Prisma.sql`t."agencyId"`,
  revenue: Prisma.sql`t."agencyId"`,
  occupancy: Prisma.sql`t."agencyId"`,
  buses: Prisma.sql`t."busId"`,
  routes: Prisma.sql`t."routeId"`,
  branches: Prisma.sql`t."branchId"`,
  agents: Prisma.sql`NULL::text`,
};

export function csvCell(value: unknown) {
  const text = String(value ?? "");
  const safe =
    typeof value === "string" && /^[\s]*[=+@-]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function occupancyPercent(sold: number, capacity: number) {
  return capacity > 0 ? Math.round((sold / capacity) * 10000) / 100 : null;
}

function normalizedCurrencies(input: RawCurrency[] | null): CurrencyTotal[] {
  return (input ?? [])
    .map((item) => {
      const payments = Number(item.payments);
      const refunds = Number(item.refunds);
      return {
        currency: item.currency,
        grossBooked: Number(item.grossBooked),
        payments,
        refunds,
        netCollections: payments - refunds,
      };
    })
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

function bounds(filters: ReportFilters) {
  return {
    start: Prisma.sql`((${filters.from}::date::timestamp AT TIME ZONE ${filters.timezone}) AT TIME ZONE 'UTC')`,
    end: Prisma.sql`(((${filters.to}::date + INTERVAL '1 day') AT TIME ZONE ${filters.timezone}) AT TIME ZONE 'UTC')`,
  };
}

function entityScope(filters: ReportFilters) {
  const conditions = [Prisma.sql`TRUE`];
  if (filters.agencyId)
    conditions.push(Prisma.sql`e."agencyId" = ${filters.agencyId}`);
  if (filters.branchId) {
    if (["bookings", "revenue", "occupancy"].includes(filters.section))
      conditions.push(
        Prisma.sql`EXISTS (SELECT 1 FROM "Branch" scoped WHERE scoped.id = ${filters.branchId} AND scoped."agencyId" = e.id)`,
      );
    else if (filters.section === "routes")
      conditions.push(
        Prisma.sql`EXISTS (SELECT 1 FROM "Trip" scoped WHERE scoped."routeId" = e.id AND scoped."branchId" = ${filters.branchId})`,
      );
    else conditions.push(Prisma.sql`e."branchId" = ${filters.branchId}`);
  }
  return Prisma.join(conditions, " AND ");
}

function factScope(filters: ReportFilters, alias: "b" | "t") {
  const conditions = [Prisma.sql`TRUE`];
  if (filters.agencyId)
    conditions.push(
      alias === "b"
        ? Prisma.sql`b."agencyId" = ${filters.agencyId}`
        : Prisma.sql`t."agencyId" = ${filters.agencyId}`,
    );
  if (filters.branchId)
    conditions.push(
      alias === "b"
        ? Prisma.sql`b."branchId" = ${filters.branchId}`
        : Prisma.sql`t."branchId" = ${filters.branchId}`,
    );
  if (filters.tripType)
    conditions.push(Prisma.sql`t.type = ${filters.tripType}::"TripType"`);
  return Prisma.join(conditions, " AND ");
}

function facts(filters: ReportFilters) {
  const { start, end } = bounds(filters);
  const key = bookingKey[filters.section];
  const scope = factScope(filters, "b");
  return Prisma.sql`
    SELECT ${key} AS "entityId", b.currency, b."createdAt" AS "eventAt", 1::int AS bookings,
      (CASE WHEN b.status = 'CONFIRMED' THEN 1 ELSE 0 END)::int AS confirmed,
      (CASE WHEN b.status = 'CANCELLED' THEN 1 ELSE 0 END)::int AS cancellations,
      (CASE WHEN b.status = 'CONFIRMED' THEN b."totalAmount" ELSE 0 END)::numeric AS "grossBooked",
      0::numeric AS payments, 0::numeric AS refunds
    FROM "Booking" b JOIN "Trip" t ON t.id = b."tripId"
    WHERE ${scope} AND b."createdAt" >= ${start} AND b."createdAt" < ${end}
    UNION ALL
    SELECT ${key}, b.currency, p."receivedAt", 0, 0, 0, 0, p.amount, 0
    FROM "PaymentRecord" p JOIN "Booking" b ON b.id = p."bookingId" JOIN "Trip" t ON t.id = b."tripId"
    WHERE ${scope} AND p."receivedAt" >= ${start} AND p."receivedAt" < ${end}
    UNION ALL
    SELECT ${key}, b.currency, r."refundedAt", 0, 0, 0, 0, 0, r.amount
    FROM "RefundRecord" r JOIN "Booking" b ON b.id = r."bookingId" JOIN "Trip" t ON t.id = b."tripId"
    WHERE ${scope} AND r."refundedAt" >= ${start} AND r."refundedAt" < ${end}`;
}

function tripFacts(filters: ReportFilters) {
  return Prisma.sql`
    WITH filtered_trips AS (
      SELECT t.*, bus."totalSeats" AS "busTotalSeats", layout."disabledSeats"
      FROM "Trip" t LEFT JOIN "Bus" bus ON bus.id = t."busId"
        LEFT JOIN "BusSeatLayout" layout ON layout."busId" = bus.id
      WHERE ${factScope(filters, "t")} AND t.status <> 'CANCELLED'
        AND t."travelDate" >= (${filters.from}::date) AND t."travelDate" <= (${filters.to}::date)
    ), transport_sold AS (
      SELECT s."tripId", COUNT(*)::int AS sold
      FROM "TripSeat" s JOIN "Booking" b ON b.id = s."bookingId"
        JOIN filtered_trips t ON t.id = s."tripId" AND t.type <> 'TOUR'
      WHERE s.status = 'BOOKED' AND b.status = 'CONFIRMED'
      GROUP BY s."tripId"
    ), tour_sold AS (
      SELECT b."tripId", COUNT(*)::int AS sold
      FROM "BookingPassenger" bp JOIN "Booking" b ON b.id = bp."bookingId"
        JOIN filtered_trips t ON t.id = b."tripId" AND t.type = 'TOUR'
      WHERE b.status = 'CONFIRMED'
      GROUP BY b."tripId"
    )
    SELECT ${tripKey[filters.section]} AS "entityId", t."travelDate" AS "eventAt", 1::int AS trips,
      (CASE WHEN t.type = 'TOUR' THEN COALESCE(tour_sold.sold, 0)
        ELSE COALESCE(transport_sold.sold, 0) END)::int AS sold,
      (CASE WHEN t.type = 'TOUR' THEN COALESCE(t.capacity, 0)
        ELSE GREATEST(0, COALESCE(t."busTotalSeats", 0) - COALESCE(cardinality(t."disabledSeats"), 0)) END)::int AS capacity
    FROM filtered_trips t LEFT JOIN transport_sold ON transport_sold."tripId" = t.id
      LEFT JOIN tour_sold ON tour_sold."tripId" = t.id`;
}

export async function validateReportScope(filters: ReportFilters) {
  if (
    filters.agencyId &&
    !(await prisma.agency.findUnique({
      where: { id: filters.agencyId },
      select: { id: true },
    }))
  )
    throw Object.assign(new Error("Agency not found"), {
      statusCode: 404,
      code: "NOT_FOUND",
    });
  if (filters.branchId) {
    const branch = await prisma.branch.findUnique({
      where: { id: filters.branchId },
      select: { agencyId: true },
    });
    if (!branch || (filters.agencyId && branch.agencyId !== filters.agencyId))
      throw Object.assign(
        new Error("Branch does not belong to the selected agency"),
        { statusCode: 400, code: "INVALID_SCOPE" },
      );
  }
}

function entityRows(rows: RawRow[]) {
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    agencyName: row.agencyName,
    branchName: row.branchName,
    status: row.status,
    bookings: row.bookings,
    confirmed: row.confirmed,
    cancellations: row.cancellations,
    trips: row.trips,
    sold: row.sold,
    capacity: row.capacity,
    occupancyPercent: occupancyPercent(row.sold, row.capacity),
    currencies: normalizedCurrencies(row.currencies),
  }));
}

function loadReportRows(
  filters: ReportFilters,
  entities: Prisma.Sql,
  eventRows: Prisma.Sql,
  trips: Prisma.Sql,
) {
  const offset = (filters.page - 1) * filters.limit;
  const pageSql = Prisma.sql`LIMIT ${filters.limit} OFFSET ${offset}`;
  return prisma.$queryRaw<RawRow[]>(Prisma.sql`
      WITH entities AS (${entities}), page AS (SELECT * FROM entities ORDER BY name, id ${pageSql}),
      events AS (${eventRows}), trip_events AS (${trips}),
      event_agg AS (SELECT "entityId", SUM(bookings)::int AS bookings, SUM(confirmed)::int AS confirmed,
        SUM(cancellations)::int AS cancellations FROM events WHERE "entityId" IN (SELECT id FROM page) GROUP BY "entityId"),
      money AS (SELECT "entityId", jsonb_agg(jsonb_build_object('currency', currency, 'grossBooked', "grossBooked", 'payments', payments, 'refunds', refunds) ORDER BY currency) AS currencies
        FROM (SELECT "entityId", currency, SUM("grossBooked") AS "grossBooked", SUM(payments) AS payments, SUM(refunds) AS refunds
          FROM events WHERE "entityId" IN (SELECT id FROM page) GROUP BY "entityId", currency) m GROUP BY "entityId"),
      trip_agg AS (SELECT "entityId", SUM(trips)::int AS trips, SUM(sold)::int AS sold, SUM(capacity)::int AS capacity
        FROM trip_events WHERE "entityId" IN (SELECT id FROM page) GROUP BY "entityId")
      SELECT p.*, COALESCE(a.bookings, 0)::int AS bookings, COALESCE(a.confirmed, 0)::int AS confirmed,
        COALESCE(a.cancellations, 0)::int AS cancellations, COALESCE(t.trips, 0)::int AS trips,
        COALESCE(t.sold, 0)::int AS sold, COALESCE(t.capacity, 0)::int AS capacity,
        COALESCE(m.currencies, '[]'::jsonb) AS currencies
      FROM page p LEFT JOIN event_agg a ON a."entityId" = p.id LEFT JOIN money m ON m."entityId" = p.id
        LEFT JOIN trip_agg t ON t."entityId" = p.id ORDER BY p.name, p.id`);
}

export async function getPlatformReportRows(
  filters: ReportFilters,
  options: { validatedScope?: boolean; knownTotal?: number } = {},
) {
  if (!options.validatedScope) await validateReportScope(filters);
  const entities = Prisma.sql`SELECT * FROM (${entitySql[filters.section]}) e WHERE ${entityScope(filters)}`;
  const [rows, total] = await Promise.all([
    loadReportRows(filters, entities, facts(filters), tripFacts(filters)),
    options.knownTotal ?? getReportEntityCount(filters),
  ]);
  return {
    rows: entityRows(rows),
    meta: { page: filters.page, limit: filters.limit, total },
  };
}

export async function getPlatformReport(filters: ReportFilters) {
  await validateReportScope(filters);
  const entities = Prisma.sql`SELECT * FROM (${entitySql[filters.section]}) e WHERE ${entityScope(filters)}`;
  const eventRows = facts(filters);
  const trips = tripFacts(filters);
  const [rows, overviewRows, total] = await Promise.all([
    loadReportRows(filters, entities, eventRows, trips),
    prisma.$queryRaw<
      Array<{ summary: RawSummary; trend: RawTrend[] }>
    >(Prisma.sql`
      WITH entities AS (${entities}), all_events AS (${eventRows}), all_trips AS (${trips}),
      events AS (SELECT * FROM all_events WHERE "entityId" IN (SELECT id FROM entities)),
      trip_events AS (SELECT * FROM all_trips WHERE "entityId" IN (SELECT id FROM entities)),
      amounts AS (SELECT currency, SUM("grossBooked") AS "grossBooked", SUM(payments) AS payments, SUM(refunds) AS refunds FROM events GROUP BY currency),
      event_days AS (SELECT to_char(("eventAt" AT TIME ZONE 'UTC') AT TIME ZONE ${filters.timezone}, 'YYYY-MM-DD') AS day, currency,
        SUM(bookings)::int AS bookings, SUM(payments) AS payments, SUM(refunds) AS refunds FROM events GROUP BY day, currency),
      trip_days AS (SELECT to_char("eventAt", 'YYYY-MM-DD') AS day, SUM(sold)::int AS sold, SUM(capacity)::int AS capacity FROM trip_events GROUP BY day),
      trends AS (SELECT e.day, e.currency, e.bookings, e.payments, e.refunds, 0::int AS sold, 0::int AS capacity FROM event_days e
        UNION ALL SELECT t.day, '' AS currency, 0, 0, 0, t.sold, t.capacity FROM trip_days t),
      summary AS (SELECT (SELECT COALESCE(SUM(bookings), 0)::int FROM events) AS bookings,
        (SELECT COALESCE(SUM(confirmed), 0)::int FROM events) AS confirmed,
        (SELECT COALESCE(SUM(cancellations), 0)::int FROM events) AS cancellations,
        (SELECT COALESCE(SUM(trips), 0)::int FROM trip_events) AS trips,
        (SELECT COALESCE(SUM(sold), 0)::int FROM trip_events) AS sold,
        (SELECT COALESCE(SUM(capacity), 0)::int FROM trip_events) AS capacity,
        (SELECT COUNT(*)::int FROM entities WHERE status = 'ACTIVE') AS active,
        (SELECT COUNT(*)::int FROM entities WHERE status = 'INACTIVE') AS inactive,
        COALESCE((SELECT jsonb_agg(jsonb_build_object('currency', currency, 'grossBooked', "grossBooked", 'payments', payments, 'refunds', refunds) ORDER BY currency) FROM amounts), '[]'::jsonb) AS currencies)
      SELECT to_jsonb(summary) AS summary,
        COALESCE((SELECT jsonb_agg(to_jsonb(trends) ORDER BY day, currency) FROM trends), '[]'::jsonb) AS trend
      FROM summary`),
    getReportEntityCount(filters),
  ]);
  const summary = overviewRows[0]!.summary;
  const trendRows = overviewRows[0]!.trend;
  return {
    section: filters.section,
    filters: {
      from: filters.from,
      to: filters.to,
      timezone: filters.timezone,
      agencyId: filters.agencyId ?? null,
      branchId: filters.branchId ?? null,
      tripType: filters.tripType ?? null,
    },
    summary: {
      bookings: summary.bookings,
      confirmed: summary.confirmed,
      cancellations: summary.cancellations,
      trips: summary.trips,
      sold: summary.sold,
      capacity: summary.capacity,
      occupancyPercent: occupancyPercent(summary.sold, summary.capacity),
      active: summary.active,
      inactive: summary.inactive,
      currencies: normalizedCurrencies(summary.currencies),
    },
    rows: entityRows(rows),
    trend: trendRows.map((row) => ({
      day: row.day,
      currency: row.currency,
      bookings: row.bookings,
      payments: Number(row.payments),
      refunds: Number(row.refunds),
      netCollections: Number(row.payments) - Number(row.refunds),
      sold: row.sold,
      capacity: row.capacity,
      occupancyPercent: occupancyPercent(row.sold, row.capacity),
    })),
    meta: { page: filters.page, limit: filters.limit, total },
  };
}

export async function getReportEntityCount(filters: ReportFilters) {
  const rows = await prisma.$queryRaw<{ total: bigint }[]>(
    Prisma.sql`SELECT COUNT(*)::bigint AS total FROM (${entitySql[filters.section]}) e WHERE ${entityScope(filters)}`,
  );
  return Number(rows[0]?.total ?? 0);
}

export async function getReportOptions(agencyId?: string) {
  if (agencyId) {
    const branches = await prisma.branch.findMany({
      where: { agencyId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });
    return { agencies: [], branches };
  }
  const agencies = await prisma.agency.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  return { agencies, branches: [] };
}
