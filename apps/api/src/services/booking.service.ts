import { isTransactionConflict } from "../utils/database-conflict.js";
import { Prisma, type DiscountType } from "@prisma/client";
import { randomBytes, randomUUID } from "node:crypto";
import { prisma } from "../config/prisma.js";
import { appCache } from "../utils/in-memory-cache.js";
import { actorAndBranchNames } from "./record-attribution.service.js";
import type { AuthContext } from "../types/auth.js";
import {
  canAccessTenant,
  isBranchScoped,
} from "../middleware/tenant-policy.js";
import {
  calculateCommission,
  calculateTax,
  money,
} from "./finance-calculations.js";
import { queueNotificationEvent } from "./notification-events.js";
import { City, State } from "country-state-city";

type Err = Error & { statusCode?: number; code?: string };
function fail(statusCode: number, code: string, message: string): never {
  const error = new Error(message) as Err;
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}
function assertAccess(
  context: AuthContext,
  agencyId: string,
  branchId: string,
) {
  if (!canAccessTenant(context, agencyId, branchId))
    fail(403, "FORBIDDEN", "You do not have access to this trip");
}
function assertTripAccess(context: AuthContext, trip: { agencyId: string; branchId: string; branchIds: string[] }) {
  if (!canAccessTenant(context, trip.agencyId))
    fail(403, "FORBIDDEN", "You do not have access to this trip");
  const assigned = context.branchIds?.length ? context.branchIds : context.branchId ? [context.branchId] : [];
  if (isBranchScoped(context) && !assigned.some((id) => trip.branchId === id || trip.branchIds.includes(id)))
    fail(403, "FORBIDDEN", "You do not have access to this trip");
}
function seatName(index: number, columns: number) {
  return `${String.fromCharCode(65 + Math.floor(index / columns))}${(index % columns) + 1}`;
}
async function loadTrip(context: AuthContext, tripId: string) {
  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: {
      route: {
        include: {
          stops: {
            where: { status: "ACTIVE", deletedAt: null, points: { some: { status: "ACTIVE" } } },
            include: { points: { where: { status: "ACTIVE" } } },
            orderBy: { sequence: "asc" },
          },
        },
      },
      bus: { include: { seatLayout: true } },
      prices: { orderBy: { sequence: "asc" } },
      branch: true,
      agency: true,
    },
  });
  if (!trip || trip.deletedAt || trip.route.deletedAt || trip.branch.deletedAt || trip.agency.deletedAt || trip.bus?.deletedAt)
    fail(404, "NOT_FOUND", "Trip not found");
  assertTripAccess(context, trip);
  if (
    trip.status !== "SCHEDULED" ||
    (trip.type === "TRANSPORT" &&
      (trip.departureTime
        ? trip.departureTime <= new Date()
        : trip.travelDate < new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`))) ||
    (trip.type === "TOUR" &&
      trip.travelDate <
        new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`)) ||
    (trip.type === "TRANSPORT" && trip.bus?.status !== "ACTIVE") ||
    trip.branch.status !== "ACTIVE" ||
    trip.agency.status !== "ACTIVE"
  )
    fail(
      409,
      "TRIP_UNAVAILABLE",
      "This trip is no longer available for booking",
    );
  return trip;
}
function seatsFor(bus: {
  totalSeats: number;
  seatLayout: {
    columns: number;
    rows: number;
    disabledSeats: string[];
    seatDetails?: Prisma.JsonValue;
    mapData?: Prisma.JsonValue;
  } | null;
}) {
  const columns = bus.seatLayout?.columns ?? 4;
  const names = Array.from({ length: bus.totalSeats }, (_, i) =>
    seatName(i, columns),
  );
  return {
    allNames: names,
    names: names.filter(
      (name) => !bus.seatLayout?.disabledSeats.includes(name),
    ),
    columns,
    mapData: bus.seatLayout?.mapData ?? {},
    rows: bus.seatLayout?.rows ?? Math.ceil(bus.totalSeats / columns),
    seatDetails:
      bus.seatLayout?.seatDetails &&
      typeof bus.seatLayout.seatDetails === "object" &&
      !Array.isArray(bus.seatLayout.seatDetails)
        ? (bus.seatLayout.seatDetails as Record<
            string,
            { type?: string; restriction?: string }
          >)
        : {},
  };
}
async function ensureInventory(
  tx: Prisma.TransactionClient,
  tripId: string,
  names: string[],
) {
  await tx.tripSeat.createMany({
    data: names.map((seatName) => ({ tripId, seatName })),
    skipDuplicates: true,
  });
}

const normalizeLocation = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
const stateIndex = new Map<string, string>();
const cityStateIndex = new Map<string, Set<string>>();
const stateAliases: Record<string, string[]> = {
  Odisha: ["Orissa"],
  Uttarakhand: ["Uttaranchal"],
  Puducherry: ["Pondicherry"],
  Delhi: ["NCT of Delhi", "National Capital Territory of Delhi"],
};
for (const state of State.getStatesOfCountry("IN")) {
  for (const term of [
    state.name,
    state.isoCode,
    ...(stateAliases[state.name] ?? []),
  ])
    stateIndex.set(normalizeLocation(term), state.name);
  for (const city of City.getCitiesOfState("IN", state.isoCode)) {
    const key = normalizeLocation(city.name);
    const states = cityStateIndex.get(key) ?? new Set<string>();
    states.add(state.name);
    cityStateIndex.set(key, states);
  }
}
function locationMatcher(value?: string) {
  const normalized = value ? normalizeLocation(value.trim()) : "";
  return { normalized, stateName: stateIndex.get(normalized) };
}

export async function searchTrips(
  context: AuthContext,
  query: {
    source?: string;
    destination?: string;
    date?: string;
    type?: "TRANSPORT" | "TOUR";
  },
) {
  const date = query.date ? new Date(`${query.date}T00:00:00.000Z`) : null;
  if (date && !Number.isFinite(date.getTime()))
    fail(400, "INVALID_REQUEST", "Travel date is invalid");
  const nextDate = date ? new Date(date) : null;
  nextDate?.setUTCDate(nextDate.getUTCDate() + 1);
  const sourceMatcher = locationMatcher(query.source);
  const destinationMatcher = locationMatcher(query.destination);
  const where: Prisma.TripWhereInput = {
    status: "SCHEDULED",
    OR: [
      {
        type: "TOUR",
        travelDate: {
          gte: new Date(
            `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`,
          ),
        },
      },
      {
        type: "TRANSPORT",
        OR: [
          { departureTime: { gt: new Date() } },
          {
            departureTime: null,
            travelDate: {
              gte: new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`),
            },
          },
        ],
        AND: [
          {
            OR: [
              { bus: { is: null } },
              { bus: { is: { status: "ACTIVE", deletedAt: null } } },
            ],
          },
        ],
      },
    ],
    deletedAt: null,
    branch: { status: "ACTIVE", deletedAt: null },
    agency: { status: "ACTIVE", deletedAt: null },
    ...(date && nextDate ? { travelDate: { gte: date, lt: nextDate } } : {}),
    ...(query.type ? { type: query.type } : {}),
    ...(context.role === "SUPER_ADMIN"
      ? {}
      : {
          agencyId: context.agencyId ?? "__missing__",
          ...(isBranchScoped(context)
            ? {
                AND: [
                  {
                    OR: context.branchIds?.length
                      ? [
                          { branchId: { in: context.branchIds } },
                          { branchIds: { hasSome: context.branchIds } },
                        ]
                      : [
                          { branchId: context.branchId ?? "__missing__" },
                          { branchIds: { has: context.branchId ?? "__missing__" } },
                        ],
                  },
                ],
              }
            : {}),
        }),
    route: { status: "ACTIVE", deletedAt: null },
  };
  const include = {
    route: {
      include: {
        stops: {
          where: { status: "ACTIVE" },
          orderBy: { sequence: "asc" },
          include: { points: { where: { status: "ACTIVE" } } },
        },
      },
    },
    itinerary: { orderBy: { sequence: "asc" } },
    bus: { include: { seatLayout: true } },
    prices: { orderBy: { sequence: "asc" } },
    branch: true,
  } satisfies Prisma.TripInclude;
  const orderBy = [
    { travelDate: "asc" as const },
    { departureTime: "asc" as const },
  ];
  const filterLocations = Boolean(
    sourceMatcher.normalized || destinationMatcher.normalized,
  );
  // Match against a narrow candidate projection, then hydrate only matching
  // trips. This retains the exact city/state normalization and response shape.
  const candidates = filterLocations
    ? await prisma.trip.findMany({
        where,
        select: {
          id: true,
          type: true,
          route: {
            select: {
              source: true,
              destination: true,
              stops: {
                where: { status: "ACTIVE" },
                orderBy: { sequence: "asc" },
                select: {
                  city: true,
                  name: true,
                  sequence: true,
                  points: {
                    where: { status: "ACTIVE" },
                    select: { pointType: true },
                  },
                },
              },
            },
          },
          itinerary: { select: { place: true } },
        },
        orderBy,
      })
    : await prisma.trip.findMany({ where, include, orderBy });
  const matches = (
    value: string | null | undefined,
    needle: ReturnType<typeof locationMatcher>,
  ) => {
    if (!value || !needle.normalized) return false;
    const normalized = normalizeLocation(value.trim());
    if (needle.stateName)
      return cityStateIndex.get(normalized)?.has(needle.stateName) ?? false;
    return normalized.includes(needle.normalized);
  };
  const matchingCandidates = candidates.filter((trip) => {
    if (trip.type === "TOUR")
      return (
        (!sourceMatcher.normalized ||
          matches(trip.route.source, sourceMatcher)) &&
        (!destinationMatcher.normalized ||
          matches(trip.route.destination, destinationMatcher) ||
          trip.itinerary.some((stop) =>
            matches(stop.place, destinationMatcher),
          ))
      );
    const stops = trip.route.stops;
    const sourcePositions = [
      ...(matches(trip.route.source, sourceMatcher) ? [-1] : []),
      ...stops
        .filter(
          (stop) =>
            (matches(stop.city, sourceMatcher) ||
              matches(stop.name, sourceMatcher)) &&
            stop.points.some(
              (point) =>
                point.pointType === "BOARDING" || point.pointType === "BOTH",
            ),
        )
        .map((stop) => stop.sequence),
    ];
    const destinationPositions = [
      ...stops
        .filter(
          (stop) =>
            (matches(stop.city, destinationMatcher) ||
              matches(stop.name, destinationMatcher)) &&
            stop.points.some(
              (point) =>
                point.pointType === "DROP_OFF" || point.pointType === "BOTH",
            ),
        )
        .map((stop) => stop.sequence),
      ...(matches(trip.route.destination, destinationMatcher)
        ? [Number.MAX_SAFE_INTEGER]
        : []),
    ];
    if (!sourceMatcher.normalized && !destinationMatcher.normalized)
      return true;
    if (!sourceMatcher.normalized) return destinationPositions.length > 0;
    if (!destinationMatcher.normalized) return sourcePositions.length > 0;
    return sourcePositions.some((source) =>
      destinationPositions.some((destination) => source < destination),
    );
  });
  if (!matchingCandidates.length) return [];
  const availableTrips = filterLocations
    ? await prisma.trip.findMany({
        where: {
          ...where,
          id: { in: matchingCandidates.map((trip) => trip.id) },
        },
        include,
        orderBy,
      })
    : (matchingCandidates as Awaited<
        ReturnType<
          typeof prisma.trip.findMany<{
            where: typeof where;
            include: typeof include;
            orderBy: typeof orderBy;
          }>
        >
      >);
  if (!availableTrips.length) return [];
  // Two aggregate queries for the result set, rather than two queries per trip.
  const tripIds = availableTrips.map((trip) => trip.id);
  const tourTripIds = availableTrips
    .filter((trip) => trip.type === "TOUR")
    .map((trip) => trip.id);
  const [booked, held, tourBookings, tourHeld] = await Promise.all([
    prisma.tripSeat.groupBy({
      by: ["tripId"],
      where: { tripId: { in: tripIds }, status: "BOOKED" },
      _count: { _all: true },
    }),
    prisma.tripSeat.groupBy({
      by: ["tripId"],
      where: {
        tripId: { in: tripIds },
        status: "HELD",
        holdExpiresAt: { gt: new Date() },
      },
      _count: { _all: true },
    }),
    tourTripIds.length
      ? prisma.booking.findMany({
          where: { tripId: { in: tourTripIds }, status: "CONFIRMED" },
          select: { tripId: true, _count: { select: { passengers: true } } },
        })
      : Promise.resolve([]),
    tourTripIds.length
      ? prisma.tourHold.findMany({
          where: { tripId: { in: tourTripIds }, expiresAt: { gt: new Date() } },
          select: { tripId: true, quantity: true },
        })
      : Promise.resolve([]),
  ]);
  const tourCounts = new Map<string, number>();
  for (const booking of tourBookings)
    tourCounts.set(
      booking.tripId,
      (tourCounts.get(booking.tripId) ?? 0) + booking._count.passengers,
    );
  const tourHoldCounts = new Map<string, number>();
  for (const hold of tourHeld)
    tourHoldCounts.set(
      hold.tripId,
      (tourHoldCounts.get(hold.tripId) ?? 0) + hold.quantity,
    );
  const bookedCounts = new Map(
    booked.map((row) => [row.tripId, row._count._all]),
  );
  const heldCounts = new Map(held.map((row) => [row.tripId, row._count._all]));
  const available = availableTrips.map((trip) => ({
    ...trip,
    availableSeats:
      trip.type === "TOUR" && trip.capacity == null
        ? null
        : trip.type === "TRANSPORT" && !trip.bus
          ? null
        : Math.max(
            0,
            trip.type === "TOUR"
              ? (trip.capacity ?? 0) -
                  (tourCounts.get(trip.id) ?? 0) -
                  (tourHoldCounts.get(trip.id) ?? 0)
              : seatsFor(trip.bus!).names.length -
                  (bookedCounts.get(trip.id) ?? 0) -
                  (heldCounts.get(trip.id) ?? 0),
          ),
  }));
  return available;
}

export async function tripAvailability(context: AuthContext, tripId: string) {
  const trip = await loadTrip(context, tripId);
  if (trip.type === "TOUR" || !trip.bus)
    fail(400, "INVALID_REQUEST", "Tour packages do not have bus seats");
  const { names, allNames, rows, columns, seatDetails, mapData } = seatsFor(trip.bus);
  const now = new Date();
  await prisma.tripSeat.updateMany({
    where: { tripId, status: "HELD", holdExpiresAt: { lte: now } },
    data: {
      status: "AVAILABLE",
      holdToken: null,
      heldById: null,
      holdExpiresAt: null,
    },
  });
  await prisma.$transaction((tx) => ensureInventory(tx, tripId, names));
  const inventory = await prisma.tripSeat.findMany({
    where: { tripId, seatName: { in: names } },
    select: { seatName: true, status: true, holdExpiresAt: true },
  });
  const settings = await prisma.financeSettings.findUnique({
    where: { agencyId: trip.agencyId },
  });
  const inventoryByName = new Map(
    inventory.map((seat) => [seat.seatName, seat]),
  );
  return {
    trip,
    rows,
    columns,
    mapData,
    mapSeats: allNames.map((name) => {
      const item = inventoryByName.get(name);
      return { name, type: seatDetails[name]?.type ?? "SINGLE", restriction: seatDetails[name]?.restriction ?? "ALL", status: names.includes(name) ? item?.status ?? "AVAILABLE" : "UNAVAILABLE", holdExpiresAt: item?.holdExpiresAt ?? null };
    }),
    seats: names.map((name) => {
      const item = inventoryByName.get(name);
      return {
        name,
        type: seatDetails[name]?.type ?? "SINGLE",
        restriction: seatDetails[name]?.restriction ?? "ALL",
        status: item?.status ?? "AVAILABLE",
        holdExpiresAt: item?.holdExpiresAt ?? null,
      };
    }),
    pricing: {
      taxRate: Number(settings?.gstRate ?? 0),
      gstAfterDiscount: settings?.gstAfterDiscount !== false,
    },
    discountCap: {
      type: trip.agency.maxDiscountType,
      value: Number(trip.agency.maxDiscountValue),
      enabled: trip.agency.discountEnabled,
    },
  };
}

export async function saveSeatLayout(
  context: AuthContext,
  busId: string,
  input: {
    rows: number;
    columns: number;
    disabledSeats: string[];
    mapData?: { leftSeats?: number; berths?: ("LOWER" | "UPPER")[]; items?: { id: string; type: string; deck: "LOWER" | "UPPER"; row: number; side: "LEFT" | "AISLE" | "RIGHT" }[] };
    seatDetails?: Record<string, { type: string; restriction: string }>;
  },
) {
  const bus = await prisma.bus.findUnique({ where: { id: busId } });
  if (!bus) fail(404, "NOT_FOUND", "Bus not found");
  assertAccess(context, bus.agencyId, bus.branchId);
  const currentLayout = await prisma.busSeatLayout.findUnique({ where: { busId } });
  if (currentLayout && currentLayout.columns !== input.columns) {
    const occupied = await prisma.tripSeat.count({ where: { trip: { busId }, status: { in: ["HELD", "BOOKED"] } } });
    if (occupied) fail(409, "LAYOUT_IN_USE", "Cannot change positions per row while this bus has held or booked seats.");
  }
  const validNames = Array.from({ length: bus.totalSeats }, (_, i) =>
    seatName(i, input.columns),
  );
  if (input.disabledSeats.length && await prisma.tripSeat.count({ where: { trip: { busId }, seatName: { in: input.disabledSeats }, status: { in: ["HELD", "BOOKED"] } } })) fail(409, "LAYOUT_IN_USE", "Cannot disable a held or booked seat.");
  if (input.disabledSeats.some((name) => !validNames.includes(name)))
    fail(
      400,
      "INVALID_REQUEST",
      "Disabled seats must belong to this bus layout",
    );
  return prisma.busSeatLayout.upsert({
    where: { busId },
    create: { busId, ...input },
    update: input,
  });
}

export async function getSeatLayout(context: AuthContext, busId: string) {
  const bus = await prisma.bus.findUnique({
    where: { id: busId },
    include: { seatLayout: true },
  });
  if (!bus) fail(404, "NOT_FOUND", "Bus not found");
  assertAccess(context, bus.agencyId, bus.branchId);
  return (
    bus.seatLayout ?? {
      rows: Math.ceil(bus.totalSeats / 4),
      columns: 4,
      disabledSeats: [],
      seatDetails: {},
    }
  );
}

export async function getDiscountCap(context: AuthContext) {
  if (!context.agencyId) fail(400, "INVALID_REQUEST", "Select an agency first");
  const agency = await prisma.agency.findUnique({
    where: { id: context.agencyId },
    select: { maxDiscountType: true, maxDiscountValue: true, discountEnabled: true },
  });
  if (!agency) fail(404, "NOT_FOUND", "Agency not found");
  return {
    type: agency.maxDiscountType,
    value: Number(agency.maxDiscountValue),
    enabled: agency.discountEnabled,
  };
}

export async function updateDiscountCap(
  context: AuthContext,
  input: { type: DiscountType; value: number; enabled: boolean },
) {
  if (!context.agencyId) fail(400, "INVALID_REQUEST", "Select an agency first");
  if (context.role !== "AGENCY_ADMIN")
    fail(
      403,
      "FORBIDDEN",
      "Only agency administrators can change the discount cap",
    );
  const agency = await prisma.agency.update({
    where: { id: context.agencyId },
    data: { maxDiscountType: input.type, maxDiscountValue: input.value, discountEnabled: input.enabled },
    select: { maxDiscountType: true, maxDiscountValue: true, discountEnabled: true },
  });
  return {
    type: agency.maxDiscountType,
    value: Number(agency.maxDiscountValue),
    enabled: agency.discountEnabled,
  };
}

export async function holdSeats(
  context: AuthContext,
  input: { tripId: string; seats: string[]; holdToken?: string },
) {
  if (!input.seats.length || new Set(input.seats).size !== input.seats.length)
    fail(400, "INVALID_REQUEST", "Select one or more unique seats");
  const trip = await loadTrip(context, input.tripId);
  if (trip.type === "TOUR" || !trip.bus)
    fail(400, "INVALID_REQUEST", "Tour packages use place holds");
  const { names } = seatsFor(trip.bus);
  if (input.seats.some((name) => !names.includes(name)))
    fail(400, "INVALID_REQUEST", "One or more seats are not part of this trip");
  const holdToken = input.holdToken ?? randomUUID();
  const expiresAt = new Date(Date.now() + 10 * 60_000);
  try {
    await prisma.$transaction(
      async (tx) => {
        await ensureInventory(tx, trip.id, names);
        await tx.$queryRaw`SELECT id FROM "TripSeat" WHERE "tripId" = ${trip.id} AND "seatName" IN (${Prisma.join(input.seats)}) FOR UPDATE`;
        const rows = await tx.tripSeat.findMany({
          where: { tripId: trip.id, seatName: { in: input.seats } },
        });
        if (
          rows.some(
            (seat) =>
              seat.status === "BOOKED" ||
              (seat.status === "HELD" &&
                seat.holdExpiresAt &&
                seat.holdExpiresAt > new Date() &&
                seat.holdToken !== holdToken),
          )
        )
          fail(
            409,
            "SEAT_UNAVAILABLE",
            "One or more selected seats are no longer available",
          );
        await tx.tripSeat.updateMany({
          where: { tripId: trip.id, seatName: { in: input.seats } },
          data: {
            status: "HELD",
            holdToken,
            heldById: context.userId,
            holdExpiresAt: expiresAt,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    if ((error as Err).statusCode || (error as Err).code === "SEAT_UNAVAILABLE")
      throw error;
    if (isTransactionConflict(error))
      fail(
        409,
        "SEAT_UNAVAILABLE",
        "Seats changed while you were selecting them. Refresh availability and try again.",
      );
    throw error;
  }
  return { holdToken, expiresAt };
}

export async function releaseHold(context: AuthContext, token: string) {
  await prisma.tripSeat.updateMany({
    where: { holdToken: token, heldById: context.userId, status: "HELD" },
    data: {
      status: "AVAILABLE",
      holdToken: null,
      heldById: null,
      holdExpiresAt: null,
    },
  });
  return { released: true };
}

export async function confirmBooking(
  context: AuthContext,
  input: {
    tripId: string;
    holdToken: string;
    idempotencyKey: string;
    boardingStopId: string;
    dropOffStopId: string;
    discountType?: DiscountType;
    discountValue?: number;
    applyGst?: boolean;
    initialPayment?: {
      mode: "FULL" | "PARTIAL";
      amount?: number;
      method: "CASH" | "BANK_TRANSFER" | "CARD" | "UPI" | "OTHER";
      reference?: string;
    };
    passengers: {
      seatName: string;
      firstName: string;
      lastName: string;
      age: number;
      gender: string;
      phone: string;
      email?: string;
      documentType?: string;
      documentReference?: string;
    }[];
  },
) {
  const existing = await prisma.booking.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: {
      trip: { include: { route: true, bus: true } },
      passengers: true,
      boardingStop: true,
      dropOffStop: true,
    },
  });
  if (existing) {
    assertAccess(context, existing.agencyId, existing.branchId);
    return existing;
  }
  const trip = await loadTrip(context, input.tripId);
  if (trip.type === "TOUR" || !trip.bus)
    fail(400, "INVALID_REQUEST", "Use tour package booking for this journey");
  const bookingBranchId = isBranchScoped(context) && context.branchId && (trip.branchId === context.branchId || trip.branchIds.includes(context.branchId)) ? context.branchId : trip.branchId;
  if (
    !input.passengers.length ||
    new Set(input.passengers.map((p) => p.seatName)).size !==
      input.passengers.length
  )
    fail(400, "INVALID_REQUEST", "Each selected seat needs one passenger");

  const leadPhone = input.passengers[0]?.phone?.replace(/[ ()-]/g, "") || "";
  if (!leadPhone || !/^\+?\d{7,15}$/.test(leadPhone)) {
    fail(
      400,
      "INVALID_REQUEST",
      "Enter valid required details for every passenger",
    );
  }

  const normalizedPassengers = input.passengers.map((passenger, index) => {
    const fn = passenger.firstName?.trim();
    const ln = passenger.lastName?.trim();
    const ph = passenger.phone ? passenger.phone.replace(/[ ()-]/g, "") : "";

    if (index === 0 && (!fn || !ln)) {
      fail(
        400,
        "INVALID_REQUEST",
        "Enter valid required details for every passenger",
      );
    }
    if (
      passenger.firstName !== undefined &&
      passenger.firstName !== null &&
      passenger.firstName.length > 0 &&
      !fn
    ) {
      fail(
        400,
        "INVALID_REQUEST",
        "Enter valid required details for every passenger",
      );
    }
    if (
      passenger.lastName !== undefined &&
      passenger.lastName !== null &&
      passenger.lastName.length > 0 &&
      !ln
    ) {
      fail(
        400,
        "INVALID_REQUEST",
        "Enter valid required details for every passenger",
      );
    }
    if (
      passenger.age !== undefined &&
      (!Number.isInteger(passenger.age) ||
        passenger.age < 0 ||
        passenger.age > 120)
    ) {
      fail(
        400,
        "INVALID_REQUEST",
        "Enter valid required details for every passenger",
      );
    }
    if (
      passenger.gender !== undefined &&
      !["Female", "Male", "Other"].includes(passenger.gender)
    ) {
      fail(
        400,
        "INVALID_REQUEST",
        "Enter valid required details for every passenger",
      );
    }
    if (ph && !/^\+?\d{7,15}$/.test(ph)) {
      fail(
        400,
        "INVALID_REQUEST",
        "Enter valid required details for every passenger",
      );
    }

    return {
      ...passenger,
      firstName:
        fn || (index === 0 ? "Passenger 1" : `Passenger ${passenger.seatName}`),
      lastName:
        ln ||
        (index === 0
          ? "Guest"
          : input.passengers[0]?.lastName?.trim() || "Guest"),
      age:
        Number.isInteger(passenger.age) && passenger.age >= 0
          ? passenger.age
          : 28,
      gender: passenger.gender || "Other",
      phone: ph || leadPhone,
    };
  });

  const layout = seatsFor(trip.bus);
  if (
    normalizedPassengers.some((passenger) => {
      const restriction = layout.seatDetails[passenger.seatName]?.restriction;
      return (
        (restriction === "FEMALE" && passenger.gender !== "Female") ||
        (restriction === "MALE" && passenger.gender !== "Male") ||
        (restriction === "SENIOR" && passenger.age < 60)
      );
    })
  )
    fail(
      400,
      "INVALID_REQUEST",
      "Passenger details must match seat eligibility",
    );
  const routeStops = trip.route.stops;
  const boarding = routeStops.find(
    (stop) =>
      stop.id === input.boardingStopId &&
      stop.points.some(
        (point) => point.pointType === "BOARDING" || point.pointType === "BOTH",
      ),
  );
  const dropoff = routeStops.find(
    (stop) =>
      stop.id === input.dropOffStopId &&
      stop.points.some(
        (point) => point.pointType === "DROP_OFF" || point.pointType === "BOTH",
      ),
  );
  if (!boarding || !dropoff || boarding.sequence >= dropoff.sequence)
    fail(
      400,
      "INVALID_REQUEST",
      "Choose valid boarding and drop-off points in route order",
    );
  const expectedSeats = input.passengers.map((p) => p.seatName).sort();
  const transportPrices = (trip.prices ?? []).filter((price) => price.kind === "PRICE" && price.busType && price.seatType);
  const seatFare = (seatName: string) => {
    if (!transportPrices.length) return Number(trip.fare);
    const seat = layout.seatDetails[seatName];
    const type = (seat?.type ?? "SINGLE").toUpperCase();
    const seatType = type.includes("SLEEPER") ? "SLEEPER" : "SEATER";
    const berthType = type.includes("UPPER") ? "UPPER" : type.includes("LOWER") ? "LOWER" : null;
    const matches = transportPrices.filter((price) => price.busType === trip.bus!.climate && price.seatType === seatType);
    const category = matches.find((price) => price.berthType === berthType) ?? matches.find((price) => !price.berthType) ?? transportPrices.find((price) => price.isDefault);
    return Number(category?.amount ?? trip.fare);
  };
  const baseFare = money(expectedSeats.reduce((sum, seatName) => sum + seatFare(seatName), 0));
  const configuredDiscountAmount = money((trip.prices ?? []).filter((price) => price.kind === "DISCOUNT").reduce((sum, price) => {
    const applicablePassengers = price.audience === "COUPLE"
      ? normalizedPassengers.length === 2 ? [normalizedPassengers[0]] : []
      : price.audience === "CHILD" ? normalizedPassengers.filter((passenger) => passenger.age <= 12)
      : price.audience === "CUSTOM" ? normalizedPassengers : [];
    return sum + applicablePassengers.reduce((subtotal, passenger) => {
      const unitFare = seatFare(passenger.seatName);
      return subtotal + (price.amountType === "PERCENTAGE" ? unitFare * Number(price.amount) / 100 : Number(price.amount));
    }, 0);
  }, 0));
  if (configuredDiscountAmount > baseFare)
    fail(400, "INVALID_TRIP_DISCOUNT", "Configured trip discounts exceed the booking fare");
  const manualDiscountBase = Math.max(0, baseFare - configuredDiscountAmount);
  const discountType = input.discountType;
  const discountValue = input.discountValue ?? 0;
  if (
    discountValue < 0 ||
    (discountType === "PERCENTAGE" && discountValue > 100)
  )
    fail(400, "INVALID_DISCOUNT", "Discount value is invalid");
  const cap = Number(trip.agency.maxDiscountValue);
  if (
    discountType &&
    (!trip.agency.discountEnabled || discountType !== trip.agency.maxDiscountType || discountValue > cap)
  )
    fail(
      400,
      "DISCOUNT_CAP_EXCEEDED",
      `Discount must use ${trip.agency.maxDiscountType.toLowerCase()} and stay within the agency limit`,
    );
  const discountAmount =
    discountType === "PERCENTAGE"
      ? Math.round(manualDiscountBase * discountValue) / 100
      : discountType === "FIXED"
        ? discountValue
        : 0;
  if (discountAmount > manualDiscountBase)
    fail(400, "INVALID_DISCOUNT", "Discount cannot exceed the fare");
  const totalDiscountAmount = money(configuredDiscountAmount + discountAmount);
  const financeSettings = await prisma.financeSettings.findUnique({
    where: { agencyId: trip.agencyId },
  });
  const taxRate = input.applyGst === false ? 0 : Number(financeSettings?.gstRate ?? 0);
  const taxAmount = calculateTax(
    baseFare,
    totalDiscountAmount,
    taxRate,
    financeSettings?.gstAfterDiscount !== false,
  );
  const commissionType = financeSettings?.commissionType ?? "PERCENTAGE";
  const commissionRate = Number(financeSettings?.commissionValue ?? 0);
  const commissionAmount = calculateCommission(
    baseFare,
    totalDiscountAmount,
    expectedSeats.length,
    commissionType,
    commissionRate,
  );
  const totalAmount = money(baseFare - totalDiscountAmount + taxAmount);
  const paymentAmount =
    input.initialPayment?.mode === "FULL"
      ? totalAmount
      : (input.initialPayment?.amount ?? 0);
  if (input.initialPayment) {
    if (
      context.role !== "SUPER_ADMIN" &&
      !context.permissions.includes("finance:payment")
    )
      fail(403, "FORBIDDEN", "You cannot record booking payments");
    if (
      !Number.isFinite(paymentAmount) ||
      paymentAmount <= 0 ||
      paymentAmount > totalAmount
    )
      fail(
        400,
        "INVALID_REQUEST",
        "Payment must be positive and cannot exceed the booking total",
      );
  }
  const pnr = `A1${randomBytes(5).toString("hex").toUpperCase()}`;
  const now = new Date();
  try {
    const created = await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "TripSeat" WHERE "tripId" = ${trip.id} AND "seatName" IN (${Prisma.join(expectedSeats)}) FOR UPDATE`;
        const seats = await tx.tripSeat.findMany({
          where: { tripId: trip.id, seatName: { in: expectedSeats } },
        });
        if (
          seats.length !== expectedSeats.length ||
          seats.some(
            (seat) =>
              seat.status !== "HELD" ||
              seat.holdToken !== input.holdToken ||
              seat.heldById !== context.userId ||
              !seat.holdExpiresAt ||
              seat.holdExpiresAt <= now,
          )
        )
          fail(
            409,
            "HOLD_EXPIRED",
            "Your seat hold has expired. Select the seats again.",
          );
        const holdSeatCount = await tx.tripSeat.count({
          where: {
            tripId: trip.id,
            holdToken: input.holdToken,
            status: "HELD",
            heldById: context.userId,
          },
        });
        if (holdSeatCount !== expectedSeats.length)
          fail(
            409,
            "HOLD_CHANGED",
            "The held seats changed. Refresh availability and select again.",
          );
        const booking = await tx.booking.create({
          data: {
            pnr,
            idempotencyKey: input.idempotencyKey,
            holdToken: input.holdToken,
            agencyId: trip.agencyId,
            branchId: bookingBranchId,
            tripId: trip.id,
            bookedById: context.userId,
            boardingStopId: boarding.id,
            dropOffStopId: dropoff.id,
            baseFare,
            discountType,
            discountValue,
            discountAmount: totalDiscountAmount,
            totalAmount,
            taxRate,
            taxAmount,
            commissionType,
            commissionRate,
            commissionAmount,
            passengers: {
              create: normalizedPassengers.map((passenger) => ({
                ...passenger,
                firstName: passenger.firstName.trim(),
                lastName: passenger.lastName.trim(),
                phone: passenger.phone.replace(/[ ()-]/g, ""),
                email: passenger.email || null,
                documentType: passenger.documentType || null,
                documentReference: passenger.documentReference || null,
              })),
            },
          },
          include: {
            passengers: true,
            trip: { include: { route: true, bus: true } },
            boardingStop: true,
            dropOffStop: true,
          },
        });
        if (input.initialPayment) {
          await tx.paymentRecord.create({
            data: {
              bookingId: booking.id,
              agencyId: trip.agencyId,
              recordedById: context.userId,
              amount: paymentAmount,
              method: input.initialPayment.method,
              reference: input.initialPayment.reference || null,
            },
          });
          await tx.financeLedger.create({
            data: {
              agencyId: trip.agencyId,
              branchId: bookingBranchId,
              bookingId: booking.id,
              type: "PAYMENT",
              amount: paymentAmount,
              description: `Payment received for booking ${booking.pnr}`,
            },
          });
          await tx.auditLog.create({
            data: {
              agencyId: trip.agencyId,
              branchId: bookingBranchId,
              actorId: context.userId,
              action: "PAYMENT_RECORDED",
              entityType: "Booking",
              entityId: booking.id,
              details: {
                amount: paymentAmount,
                method: input.initialPayment.method,
              },
            },
          });
        }
        await tx.agentCommission.create({
          data: {
            bookingId: booking.id,
            agencyId: trip.agencyId,
            agentId: context.userId,
            amount: commissionAmount,
          },
        });
        await tx.financeLedger.create({
          data: {
            branchId: bookingBranchId,
            agencyId: trip.agencyId,
            bookingId: booking.id,
            type: "COMMISSION",
            party: "AGENT",
            partyId: context.userId,
            amount: commissionAmount,
            description: `Commission earned for booking ${booking.pnr}`,
          },
        });
        await tx.financeLedger.create({
          data: {
            agencyId: trip.agencyId,
            bookingId: booking.id,
            type: "OPERATOR_PAYABLE",
            branchId: bookingBranchId,
            party: "OPERATOR",
            partyId: trip.agencyId,
            amount: Math.max(0, totalAmount - taxAmount - commissionAmount),
            description: `Operator payable accrued for booking ${booking.pnr}`,
          },
        });
        await tx.auditLog.create({
          data: {
            agencyId: trip.agencyId,
            branchId: bookingBranchId,
            actorId: context.userId,
            action: "BOOKING_CONFIRMED",
            entityType: "Booking",
            entityId: booking.id,
            details: { pnr: booking.pnr },
          },
        });
        await tx.tripSeat.updateMany({
          where: {
            tripId: trip.id,
            seatName: { in: expectedSeats },
            holdToken: input.holdToken,
          },
          data: {
            status: "BOOKED",
            bookingId: booking.id,
            holdExpiresAt: null,
          },
        });
        await queueNotificationEvent(tx, `booking-confirmed:${booking.id}`, {
          type: "BOOKING_CONFIRMED",
          agencyId: trip.agencyId,
          bookingId: booking.id,
        });
        return booking;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    return created;
  } catch (error) {
    if ((error as Err).statusCode) throw error;
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const retried = await prisma.booking.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: {
          passengers: true,
          trip: { include: { route: true, bus: true } },
          boardingStop: true,
          dropOffStop: true,
        },
      });
      if (retried) return retried;
    }
    if (isTransactionConflict(error))
      fail(
        409,
        "BOOKING_CONFLICT",
        "Booking could not be completed. Refresh seat availability and try again.",
      );
    throw error;
  }
}

export async function getBookingByPnr(context: AuthContext, pnr: string) {
  const booking = await prisma.booking.findUnique({
    where: { pnr: pnr.toUpperCase() },
    include: {
      agency: {
        select: {
          name: true,
          email: true,
          phone: true,
          address: true,
          city: true,
          state: true,
          logoUrl: true,
          brandColor: true,
        },
      },
      payments: { select: { id: true, amount: true, method: true, reference: true, receivedAt: true, recordedById: true }, orderBy: { receivedAt: "asc" } },
      refunds: { select: { id: true, amount: true, method: true, reference: true, refundedAt: true, recordedById: true }, orderBy: { refundedAt: "asc" } },
      passengers: true,
      trip: {
        include: {
          route: true,
          prices: { orderBy: { sequence: "asc" } },
          bus: { include: { seatLayout: true } },
          branch: true,
          itinerary: { orderBy: { sequence: "asc" } },
        },
      },
      boardingStop: true,
      dropOffStop: true,
      cancellationRequest: true,
      cancellation: true,
    },
  });
  if (!booking) fail(404, "NOT_FOUND", "Booking not found");
  assertAccess(context, booking.agencyId, booking.branchId);
  const actorIds = [booking.bookedById, booking.cancellation?.cancelledById, booking.cancellationRequest?.requestedBy, booking.cancellationRequest?.reviewedBy,
    ...(booking.payments ?? []).map((payment) => payment.recordedById), ...(booking.refunds ?? []).map((refund) => refund.recordedById)].filter((id): id is string => Boolean(id));
  const names = await actorAndBranchNames(actorIds, [booking.branchId]);
  return {
    ...booking,
    branchName: names.branches.get(booking.branchId) ?? booking.branchId,
    bookedByName: names.actors.get(booking.bookedById) ?? null,
    cancelledByName: booking.cancellation ? names.actors.get(booking.cancellation.cancelledById) ?? null : null,
    requestedByName: booking.cancellationRequest ? names.actors.get(booking.cancellationRequest.requestedBy) ?? null : null,
    reviewedByName: booking.cancellationRequest?.reviewedBy ? names.actors.get(booking.cancellationRequest.reviewedBy) ?? null : null,
    payments: (booking.payments ?? []).map((payment) => ({ ...payment, recordedByName: names.actors.get(payment.recordedById) ?? null })),
    refunds: (booking.refunds ?? []).map((refund) => ({ ...refund, recordedByName: names.actors.get(refund.recordedById) ?? null })),
  };
}

export async function listBookings(
  context: AuthContext,
  query: {
    page: number;
    limit: number;
    pnr?: string;
    search?: string;
    tripCode?: string;
    tripId?: string;
    date?: string;
    status?: "CONFIRMED" | "CANCELLED" | "PAST" | "DELAYED";
    type?: "TRANSPORT" | "TOUR";
    sortBy?: "createdAt" | "pnr" | "totalAmount" | "status" | "travelDate";
    sortOrder?: "asc" | "desc";
    branchId?: string;
    employee?: string;
  },
) {
  const page = Math.max(1, query.page);
  const limit = Math.min(100, Math.max(1, query.limit));
  let travelDate: { gte: Date; lt: Date } | { lt: Date } | undefined;
  if (query.date) {
    const start = new Date(`${query.date}T00:00:00.000Z`);
    if (!Number.isFinite(start.getTime()))
      fail(400, "INVALID_REQUEST", "Travel date is invalid");
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);
    travelDate = { gte: start, lt: end };
  } else if (query.status === "PAST") {
    travelDate = { lt: new Date() };
  }

  const tripWhere: Prisma.TripWhereInput = {
    ...(query.tripCode
      ? { tripCode: { contains: query.tripCode.trim(), mode: "insensitive" } }
      : {}),
    ...(travelDate ? { travelDate } : {}),
    ...(query.type ? { type: query.type } : {}),
    ...(query.status === "DELAYED"
      ? {
          status: "SCHEDULED",
          OR: [
            { departureTime: { lt: new Date() } },
            { departureTime: null, travelDate: { lt: new Date() } },
          ],
        }
      : {}),
  };

  const where: Prisma.BookingWhereInput = {
    ...(query.tripId ? { tripId: query.tripId } : {}),
    ...(query.status === "CONFIRMED" || query.status === "DELAYED"
      ? { status: "CONFIRMED" }
      : query.status === "CANCELLED"
      ? { status: "CANCELLED" }
      : {}),
    ...(context.role === "SUPER_ADMIN"
      ? {}
      : {
          agencyId: context.agencyId ?? "__missing__",
          ...(isBranchScoped(context)
            ? { branchId: context.branchId ?? "__missing__" }
            : {}),
        }),
    ...(query.search
      ? {
          OR: [
            { pnr: { contains: query.search, mode: "insensitive" as const } },
            {
              passengers: {
                some: {
                  AND: query.search.trim().split(/\s+/).map((part) => ({
                    OR: [
                      { firstName: { contains: part, mode: "insensitive" as const } },
                      { lastName: { contains: part, mode: "insensitive" as const } },
                    ],
                  })),
                },
              },
            },
            {
              passengers: {
                some: {
                  email: {
                    contains: query.search,
                    mode: "insensitive" as const,
                  },
                },
              },
            },
            {
              passengers: {
                some: {
                  phone: {
                    contains: query.search.replace(/\D/g, "").slice(-10) || query.search,
                    mode: "insensitive" as const,
                  },
                },
              },
            },
          ],
        }
      : {}),
    ...(query.pnr
      ? { pnr: { contains: query.pnr.trim(), mode: "insensitive" } }
      : {}),
    ...(Object.keys(tripWhere).length > 0 ? { trip: tripWhere } : {}),
  };
  if (query.branchId?.trim() && !isBranchScoped(context)) {
    const bTerm = query.branchId.trim();
    const matchedBranches = await (prisma.branch?.findMany ? prisma.branch.findMany({
      where: {
        ...(context.role === "SUPER_ADMIN" ? {} : { agencyId: context.agencyId ?? "__missing__" }),
        OR: [{ id: bTerm }, { name: { equals: bTerm, mode: "insensitive" } }],
      },
      select: { id: true },
    }) : []);
    const bIds = matchedBranches.map((b) => b.id);
    where.branchId = bIds.length ? { in: bIds } : bTerm;
  }
  if (query.employee?.trim()) {
    const empTerm = query.employee.trim();
    const matchedUsers = await (prisma.user?.findMany ? prisma.user.findMany({
      where: {
        ...(context.role === "SUPER_ADMIN" ? {} : { agencyId: context.agencyId ?? "__missing__" }),
        OR: [
          { firstName: { contains: empTerm, mode: "insensitive" } },
          { lastName: { contains: empTerm, mode: "insensitive" } },
          { id: empTerm },
        ],
      },
      select: { id: true },
    }) : []);
    where.bookedById = { in: matchedUsers.map((u) => u.id) };
  }
  const order = query.sortOrder ?? "desc";
  const orderBy: Prisma.BookingOrderByWithRelationInput =
    query.sortBy === "travelDate"
      ? { trip: { travelDate: order } }
      : { [query.sortBy ?? "createdAt"]: order };
  const [total, data] = await Promise.all([
    prisma.booking.count({ where }),
    prisma.booking.findMany({
      where,
      include: {
        passengers: true,
        trip: {
          include: {
            route: true,
            bus: true,
            branch: true,
          },
        },
        boardingStop: true,
        dropOffStop: true,
        cancellationRequest: true,
      },
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
  const passengerPhones = [
    ...new Set(
      data.flatMap((booking) =>
        booking.passengers.map((passenger) => passenger.phone).filter(Boolean),
      ),
    ),
  ];
  const agencyIds = [...new Set(data.map((booking) => booking.agencyId))];
  const customerMatches = passengerPhones.length
    ? await prisma.customer.findMany({
        where: { agencyId: { in: agencyIds }, phone: { in: passengerPhones } },
        select: {
          id: true,
          agencyId: true,
          firstName: true,
          lastName: true,
          phone: true,
        },
      })
    : [];
  const customerKey = (
    agencyId: string,
    phone: string,
    firstName: string,
    lastName: string,
  ) =>
    JSON.stringify([
      agencyId,
      phone.replace(/[ ()-]/g, ""),
      firstName.trim().toLocaleLowerCase(),
      lastName.trim().toLocaleLowerCase(),
    ]);
  const customersByIdentity = new Map(
    customerMatches.map((customer) => [
      customerKey(
        customer.agencyId,
        customer.phone,
        customer.firstName,
        customer.lastName,
      ),
      customer.id,
    ]),
  );
  const branchIds = [...new Set(data.map((booking) => booking.branchId))];
  const uncachedBranchIds = branchIds.filter((id) => !appCache.get<string>(`branch:${id}`));
  const [agents, freshBranches] = await Promise.all([
    data.length && prisma.user?.findMany ? prisma.user.findMany({ where: { id: { in: [...new Set(data.map((booking) => booking.bookedById))] } }, select: { id: true, firstName: true, lastName: true } }) : [],
    uncachedBranchIds.length && prisma.branch?.findMany ? prisma.branch.findMany({ where: { id: { in: uncachedBranchIds } }, select: { id: true, name: true } }) : [],
  ]);
  for (const b of freshBranches) {
    appCache.set(`branch:${b.id}`, b.name, 120);
  }
  const agentNames = new Map(agents.map((agent) => [agent.id, `${agent.firstName} ${agent.lastName}`.trim()]));
  const bookingBranchNames = new Map(branchIds.map((id) => [id, appCache.get<string>(`branch:${id}`) ?? id]));
  const dataWithCustomerIds = data.map((booking) => ({
    ...booking,
    addedBy: agentNames.get(booking.bookedById) ?? null,
    branchNames: [bookingBranchNames.get(booking.branchId) ?? booking.branchId],
    passengers: booking.passengers.map((passenger) => {
      return {
        ...passenger,
        customerId:
          customersByIdentity.get(
            customerKey(
              booking.agencyId,
              passenger.phone,
              passenger.firstName,
              passenger.lastName,
            ),
          ) ?? null,
      };
    }),
  }));
  return {
    data: dataWithCustomerIds,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getBookingDashboardSummary(context: AuthContext) {
  const now = new Date();
  const startOfDay = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const endOfDay = new Date(startOfDay);
  endOfDay.setUTCDate(endOfDay.getUTCDate() + 1);
  const scope: Prisma.BookingWhereInput =
    context.role === "SUPER_ADMIN"
      ? {}
      : {
          agencyId: context.agencyId ?? "__missing__",
          ...(isBranchScoped(context)
            ? { branchId: context.branchId ?? "__missing__" }
            : {}),
        };
  const todayWhere: Prisma.BookingWhereInput = {
    ...scope,
    createdAt: { gte: startOfDay, lt: endOfDay },
    status: "CONFIRMED",
  };
  const tripScope: Prisma.TripWhereInput =
    context.role === "SUPER_ADMIN"
      ? {}
      : {
          agencyId: context.agencyId ?? "__missing__",
          ...(isBranchScoped(context)
            ? { branchId: context.branchId ?? "__missing__" }
            : {}),
        };
  const [todayBookings, sales, upcomingTrips, activeBuses] = await Promise.all([
    prisma.booking.count({ where: todayWhere }),
    prisma.booking.aggregate({
      where: todayWhere,
      _sum: { totalAmount: true },
    }),
    prisma.trip.count({
      where: {
        ...tripScope,
        status: "SCHEDULED",
        OR: [
          { departureTime: { gt: now } },
          {
            departureTime: null,
            travelDate: { gte: new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`) },
          },
        ],
        agency: { status: "ACTIVE" },
        branch: { status: "ACTIVE" },
        bus: { status: "ACTIVE" },
      },
    }),
    prisma.bus.count({
      where: {
        ...(context.role === "SUPER_ADMIN"
          ? {}
          : {
              agencyId: context.agencyId ?? "__missing__",
              ...(isBranchScoped(context)
                ? { branchId: context.branchId ?? "__missing__" }
                : {}),
            }),
        status: "ACTIVE",
        agency: { status: "ACTIVE" },
        branch: { status: "ACTIVE" },
      },
    }),
  ]);
  return {
    activeBuses,
    todayBookings,
    todaySales: Number(sales._sum.totalAmount ?? 0),
    upcomingTrips,
  };
}
