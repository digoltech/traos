import { isTransactionConflict } from "../utils/database-conflict.js";
import { Prisma, type DiscountType } from "@prisma/client";
import { randomBytes, randomUUID } from "node:crypto";
import { prisma } from "../config/prisma.js";
import { canAccessTenant, isBranchScoped } from "../middleware/tenant-policy.js";
import type { AuthContext } from "../types/auth.js";
import {
  calculateCommission,
  calculateTax,
  money,
} from "./finance-calculations.js";
import { queueNotificationEvent } from "./notification-events.js";

type ServiceError = Error & { statusCode?: number; code?: string };
function fail(statusCode: number, code: string, message: string): never {
  const error = new Error(message) as ServiceError;
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}
async function tour(context: AuthContext, tripId: string) {
  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: {
      route: true,
      itinerary: { orderBy: { sequence: "asc" } },
      prices: { orderBy: { sequence: "asc" } },
      agency: true,
      branch: true,
    },
  });
  if (!trip || trip.deletedAt || trip.route.deletedAt || trip.type !== "TOUR") fail(404, "NOT_FOUND", "Tour package not found");
  if (!canAccessTenant(context, trip.agencyId) ||
      (isBranchScoped(context) && !(context.branchIds?.length ? context.branchIds : context.branchId ? [context.branchId] : []).some((id) => trip.branchId === id || trip.branchIds.includes(id))))
    fail(403, "FORBIDDEN", "You cannot access this tour package");
  if (
    trip.status !== "SCHEDULED" ||
    trip.travelDate < new Date(`${new Date().toISOString().slice(0,10)}T00:00:00.000Z`) ||
    trip.branch.status !== "ACTIVE" ||
    trip.branch.deletedAt ||
    trip.agency.status !== "ACTIVE"
    || trip.agency.deletedAt
  )
    fail(409, "TRIP_UNAVAILABLE", "This tour package is not available for booking");
  return trip;
}
async function remaining(
  tx: Prisma.TransactionClient,
  tripId: string,
  capacity: number | null,
  excludeToken?: string,
) {
  if (capacity == null) return null;
  const [booked, held] = await Promise.all([
    tx.bookingPassenger.count({
      where: { booking: { tripId, status: "CONFIRMED" } },
    }),
    tx.tourHold.aggregate({
      where: {
        tripId,
        expiresAt: { gt: new Date() },
        ...(excludeToken ? { token: { not: excludeToken } } : {}),
      },
      _sum: { quantity: true },
    }),
  ]);
  return capacity - booked - (held._sum.quantity ?? 0);
}
export async function availability(context: AuthContext, tripId: string) {
  const trip = await tour(context, tripId);
  const [availablePlaces, settings] = await Promise.all([
    prisma.$transaction((tx) => remaining(tx, tripId, trip.capacity)),
    prisma.financeSettings.findUnique({ where: { agencyId: trip.agencyId } }),
  ]);
  return {
    trip,
    availablePlaces:
      availablePlaces == null ? null : Math.max(0, availablePlaces),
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
export async function hold(
  context: AuthContext,
  input: { tripId: string; quantity: number; holdToken?: string },
) {
  const trip = await tour(context, input.tripId);
  if (!Number.isInteger(input.quantity) || input.quantity < 1)
    fail(400, "INVALID_REQUEST", "Choose at least one traveller");
  const token = input.holdToken ?? randomUUID();
  const expiresAt = new Date(Date.now() + 10 * 60_000);
  try {
    return await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Trip" WHERE id = ${trip.id} FOR UPDATE`;
        const current = await tx.trip.findUnique({
          where: { id: trip.id },
          select: { status: true, travelDate: true, capacity: true },
        });
        if (
          !current ||
          current.status !== "SCHEDULED" ||
          current.travelDate < new Date(`${new Date().toISOString().slice(0,10)}T00:00:00.000Z`)
        )
          fail(409, "TRIP_UNAVAILABLE", "This tour package is no longer available");
        const existing = await tx.tourHold.findUnique({ where: { token } });
        if (
          existing &&
          (existing.tripId !== trip.id || existing.heldById !== context.userId)
        )
          fail(403, "FORBIDDEN", "Hold belongs to another booking");
        if (
          current.capacity != null &&
          (await remaining(tx, trip.id, current.capacity, existing?.token))! <
            input.quantity
        )
          fail(409, "PLACES_UNAVAILABLE", "Not enough tour package places remain");
        await tx.tourHold.upsert({
          where: { token },
          create: {
            tripId: trip.id,
            heldById: context.userId,
            token,
            quantity: input.quantity,
            expiresAt,
          },
          update: { quantity: input.quantity, expiresAt },
        });
        return { holdToken: token, expiresAt };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    if (isTransactionConflict(error))
      fail(
        409,
        "PLACES_UNAVAILABLE",
        "Places changed; refresh availability and try again",
      );
    throw error;
  }
}
export async function release(context: AuthContext, token: string) {
  await prisma.tourHold.deleteMany({
    where: { token, heldById: context.userId },
  });
  return { released: true };
}
export type TourBookingInput = {
  tripId: string;
  holdToken: string;
  idempotencyKey: string;
  categoryPriceId?: string;
  applyGst?: boolean;
  discountType?: DiscountType;
  discountValue?: number;
  initialPayment?: {
    mode: "FULL" | "PARTIAL";
    amount?: number;
    method: "CASH" | "BANK_TRANSFER" | "CARD" | "UPI" | "OTHER";
    reference?: string;
  };
  passengers: {
    firstName: string;
    lastName: string;
    age: number;
    gender: string;
    phone: string;
    email?: string;
    documentType?: string;
    documentReference?: string;
    categoryPriceId?: string;
  }[];
};
export async function confirm(context: AuthContext, input: TourBookingInput) {
  const existing = await prisma.booking.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: {
      passengers: true,
      trip: { include: { route: true, itinerary: true, bus: true } },
      boardingStop: true,
      dropOffStop: true,
    },
  });
  if (existing) {
    if (
      existing.tripId !== input.tripId ||
      !canAccessTenant(context, existing.agencyId, existing.branchId)
    )
      fail(403, "FORBIDDEN", "You cannot access this booking");
    return existing;
  }
  const trip = await tour(context, input.tripId);
  const bookingBranchId = isBranchScoped(context) && context.branchId && (trip.branchId === context.branchId || trip.branchIds.includes(context.branchId)) ? context.branchId : trip.branchId;
  if (!input.passengers.length)
    fail(400, "INVALID_REQUEST", "Add at least one traveller");
  const categories = (trip.prices ?? []).filter((price) => price.kind === "PRICE" && price.busType && price.seatType);
  const passengerCategories = input.passengers.map((passenger) => categories.find((price) => price.id === (passenger.categoryPriceId ?? input.categoryPriceId)) ?? null);
  if (categories.length && passengerCategories.some((category) => !category))
    fail(400, "INVALID_TOUR_CATEGORY", "Choose an available tour package category");
  const passengerFares = passengerCategories.map((category) => Number(category?.amount ?? trip.fare));
  const baseFare = money(passengerFares.reduce((sum, fare) => sum + fare, 0));
  const configuredDiscount = (trip.prices ?? []).filter((price) => price.kind === "DISCOUNT").reduce((sum, price) => {
    const eligibleFares = price.audience === "COUPLE"
      ? input.passengers.length === 2 ? [Math.min(...passengerFares)] : []
      : price.audience === "CHILD" ? passengerFares.filter((_, index) => input.passengers[index].age <= 12)
      : price.audience === "CUSTOM" ? passengerFares : [];
    return sum + eligibleFares.reduce((discount, fare) => discount + (price.amountType === "PERCENTAGE" ? fare * Number(price.amount) / 100 : Number(price.amount)), 0);
  }, 0);
  const tourDiscountAmount = money(configuredDiscount);
  if (tourDiscountAmount > baseFare)
    fail(400, "INVALID_TOUR_DISCOUNT", "Configured discounts exceed the booking fare");
  const discountValue = input.discountValue ?? 0;
  if (
    discountValue < 0 ||
    (input.discountType === "PERCENTAGE" && discountValue > 100)
  )
    fail(400, "INVALID_DISCOUNT", "Discount is invalid");
  if (
    input.discountType &&
    (!trip.agency.discountEnabled ||
      input.discountType !== trip.agency.maxDiscountType ||
      discountValue > Number(trip.agency.maxDiscountValue))
  )
    fail(400, "DISCOUNT_CAP_EXCEEDED", "Discount is disabled or exceeds the agency limit");
  const operatorDiscount =
    input.discountType === "PERCENTAGE"
      ? money(((baseFare - tourDiscountAmount) * discountValue) / 100)
      : input.discountType === "FIXED"
        ? discountValue
        : 0;
  if (operatorDiscount > baseFare - tourDiscountAmount)
    fail(400, "INVALID_DISCOUNT", "Discount exceeds fare");
  const discountAmount = money(tourDiscountAmount + operatorDiscount);
  const settings = await prisma.financeSettings.findUnique({
    where: { agencyId: trip.agencyId },
  });
  const taxRate = input.applyGst ? Number(settings?.gstRate ?? 0) : 0;
  const taxAmount = calculateTax(
    baseFare,
    discountAmount,
    taxRate,
    settings?.gstAfterDiscount !== false,
  );
  const commissionType = settings?.commissionType ?? "PERCENTAGE";
  const commissionRate = Number(settings?.commissionValue ?? 0);
  const commissionAmount = calculateCommission(
    baseFare,
    discountAmount,
    input.passengers.length,
    commissionType,
    commissionRate,
  );
  const totalAmount = money(baseFare - discountAmount + taxAmount);
  const paymentAmount =
    input.initialPayment?.mode === "FULL"
      ? totalAmount
      : (input.initialPayment?.amount ?? 0);
  if (input.initialPayment) {
    if (
      context.role !== "SUPER_ADMIN" &&
      !context.permissions.includes("finance:payment")
    )
      fail(403, "FORBIDDEN", "You cannot record payments");
    if (
      !Number.isFinite(paymentAmount) ||
      paymentAmount <= 0 ||
      paymentAmount > totalAmount
    )
      fail(400, "INVALID_REQUEST", "Payment must be within the booking total");
  }
  try {
    const booking = await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Trip" WHERE id = ${trip.id} FOR UPDATE`;
        const current = await tx.trip.findUnique({
          where: { id: trip.id },
          select: { status: true, travelDate: true, capacity: true },
        });
        if (
          !current ||
          current.status !== "SCHEDULED" ||
          current.travelDate < new Date(`${new Date().toISOString().slice(0,10)}T00:00:00.000Z`)
        )
          fail(409, "TRIP_UNAVAILABLE", "This tour package is no longer available");
        const held = await tx.tourHold.findUnique({
          where: { token: input.holdToken },
        });
        if (
          !held ||
          held.tripId !== trip.id ||
          held.heldById !== context.userId ||
          held.expiresAt <= new Date() ||
          held.quantity !== input.passengers.length
        )
          fail(409, "HOLD_EXPIRED", "Tour package place hold expired or changed");
        if (
          current.capacity != null &&
          (await remaining(tx, trip.id, current.capacity, held.token))! <
            held.quantity
        )
          fail(
            409,
            "PLACES_UNAVAILABLE",
            "Tour places are no longer available",
          );
        const created = await tx.booking.create({
          data: {
            pnr: `A1${randomBytes(5).toString("hex").toUpperCase()}`,
            idempotencyKey: input.idempotencyKey,
            holdToken: input.holdToken,
            agencyId: trip.agencyId,
            branchId: bookingBranchId,
            tripId: trip.id,
            bookedById: context.userId,
            baseFare,
            tourCategoryLabel: passengerCategories.every((category) => category?.id === passengerCategories[0]?.id) ? passengerCategories[0]?.label ?? null : "Mixed categories",
            tourCategoryFare: passengerCategories[0] && passengerCategories.every((category) => category?.id === passengerCategories[0]?.id) ? passengerFares[0] : null,
            tourDiscountAmount,
            discountType: input.discountType,
            discountValue,
            discountAmount,
            totalAmount,
            taxRate,
            taxAmount,
            commissionType,
            commissionRate,
            commissionAmount,
            passengers: {
              create: input.passengers.map((p, index) => ({
                firstName: p.firstName.trim(),
                lastName: p.lastName.trim(),
                age: p.age,
                gender: p.gender,
                phone: p.phone.replace(/[ ()-]/g, ""),
                email: p.email || null,
                documentType: p.documentType || null,
                documentReference: p.documentReference || null,
                tourCategoryLabel: passengerCategories[index]?.label ?? null,
                tourCategoryFare: passengerCategories[index] ? passengerFares[index] : null,
              })),
            },
          },
          include: {
            passengers: true,
            trip: { include: { route: true, itinerary: true, bus: true } },
            boardingStop: true,
            dropOffStop: true,
          },
        });
        await tx.tourHold.delete({ where: { token: held.token } });
        if (input.initialPayment) {
          await tx.paymentRecord.create({
            data: {
              bookingId: created.id,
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
              bookingId: created.id,
              type: "PAYMENT",
              amount: paymentAmount,
              description: `Payment received for booking ${created.pnr}`,
            },
          });
          await tx.auditLog.create({
            data: {
              agencyId: trip.agencyId,
              branchId: bookingBranchId,
              actorId: context.userId,
              action: "PAYMENT_RECORDED",
              entityType: "Booking",
              entityId: created.id,
              details: {
                amount: paymentAmount,
                method: input.initialPayment.method,
              },
            },
          });
        }
        await tx.agentCommission.create({
          data: {
            bookingId: created.id,
            agencyId: trip.agencyId,
            agentId: context.userId,
            amount: commissionAmount,
          },
        });
        await tx.financeLedger.create({
          data: {
            agencyId: trip.agencyId,
            branchId: bookingBranchId,
            bookingId: created.id,
            type: "COMMISSION",
            party: "AGENT",
            partyId: context.userId,
            amount: commissionAmount,
            description: `Commission earned for booking ${created.pnr}`,
          },
        });
        await tx.financeLedger.create({
          data: {
            agencyId: trip.agencyId,
            branchId: bookingBranchId,
            bookingId: created.id,
            type: "OPERATOR_PAYABLE",
            party: "OPERATOR",
            partyId: trip.agencyId,
            amount: Math.max(0, totalAmount - taxAmount - commissionAmount),
            description: `Operator payable accrued for booking ${created.pnr}`,
          },
        });
        await tx.auditLog.create({
          data: {
            agencyId: trip.agencyId,
            branchId: bookingBranchId,
            actorId: context.userId,
            action: "BOOKING_CONFIRMED",
            entityType: "Booking",
            entityId: created.id,
            details: { pnr: created.pnr },
          },
        });
        await queueNotificationEvent(tx, `booking-confirmed:${created.id}`, {
          type: "BOOKING_CONFIRMED",
          agencyId: trip.agencyId,
          bookingId: created.id,
        });
        return created;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    return booking;
  } catch (error) {
    if (isTransactionConflict(error))
      fail(
        409,
        "BOOKING_CONFLICT",
        "Places changed; refresh availability and try again",
      );
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const retried = await prisma.booking.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: {
          passengers: true,
          trip: { include: { route: true, itinerary: true, bus: true } },
          boardingStop: true,
          dropOffStop: true,
        },
      });
      if (retried) {
        if (
          retried.tripId !== input.tripId ||
          !canAccessTenant(context, retried.agencyId, retried.branchId)
        )
          fail(403, "FORBIDDEN", "You cannot access this booking");
        return retried;
      }
    }
    throw error;
  }
}
