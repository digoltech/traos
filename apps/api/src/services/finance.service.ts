import { queueNotificationEvent } from "./notification-events.js";
import { financeBookingSummary } from "./finance-report-summary.js";
import { financeLedgerWhere } from "./finance-ledger-filter.js";
import { Prisma, type BookingStatus } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import { actorAndBranchNames } from "./record-attribution.service.js";
import { calculateCancellation, calculateCancellationSettlement } from "./finance-calculations.js";
import type { AuthContext } from "../types/auth.js";
import {
  canAccessTenant,
  isBranchScoped,
} from "../middleware/tenant-policy.js";

type FinanceMethod = "CASH" | "BANK_TRANSFER" | "CARD" | "UPI" | "OTHER";
type Party = "AGENT" | "OPERATOR";
type ErrorWithStatus = Error & { statusCode?: number; code?: string };
function fail(statusCode: number, code: string, message: string): never {
  const error = new Error(message) as ErrorWithStatus;
  error.statusCode = statusCode;
  error.code = code;
  throw error;
}
function assertAgency(
  context: AuthContext,
  agencyId: string,
  branchId?: string,
) {
  if (!canAccessTenant(context, agencyId, branchId))
    fail(403, "FORBIDDEN", "You do not have access to this finance record");
}
async function loadBooking(context: AuthContext, bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { payments: true, refunds: true, trip: true },
  });
  if (!booking) fail(404, "NOT_FOUND", "Booking not found");
  assertAgency(context, booking.agencyId, booking.branchId);
  return booking;
}
export async function getBookingFinanceByPnr(
  context: AuthContext,
  pnr: string,
) {
  const booking = await prisma.booking.findUnique({
    where: { pnr: pnr.toUpperCase() },
    include: { payments: true, refunds: true, cancellation: true },
  });
  if (!booking) fail(404, "NOT_FOUND", "Booking not found");
  assertAgency(context, booking.agencyId, booking.branchId);
  const selfOnlyCommission = context.role === "AGENT" || (context.roleScope === "BRANCH" && context.role !== "BRANCH_ADMIN" && !context.permissions.includes("agent:read"));
  return selfOnlyCommission && booking.bookedById !== context.userId
    ? { ...booking, commissionAmount: null }
    : booking;
}
type CancellationCharge = { mode: "NONE" | "FIXED"; amount?: number };
function assertValidCharge(charge: CancellationCharge) {
  if (
    charge.mode === "FIXED" &&
    (!Number.isFinite(charge.amount) || (charge.amount ?? 0) < 0)
  )
    fail(400, "INVALID_REQUEST", "Enter a non-negative cancellation charge");
}
export async function getCancellationQuote(
  context: AuthContext,
  bookingId: string,
  charge: CancellationCharge = { mode: "NONE" },
) {
  assertValidCharge(charge);
  const booking = await loadBooking(context, bookingId);
  if (booking.status !== "CONFIRMED")
    fail(409, "BOOKING_CLOSED", "Booking is already cancelled");
  const tiers = await prisma.cancellationTier.findMany({
    where: { agencyId: booking.agencyId },
    orderBy: { hoursBeforeDeparture: "desc" },
  });
  return cancellationQuote(
    booking,
    charge,
    tiers.map((tier) => ({
      hoursBeforeDeparture: Number(tier.hoursBeforeDeparture),
      feePercent: Number(tier.feePercent),
    })),
  );
}
function cancellationQuote(
  booking: Awaited<ReturnType<typeof loadBooking>>,
  charge: CancellationCharge,
  tiers: { hoursBeforeDeparture: number; feePercent: number }[] = [],
) {
  const totalAmount = Number(booking.totalAmount);
  const paidAmount =
    Math.round(
      booking.payments.reduce(
        (sum, payment) => sum + Number(payment.amount),
        0,
      ) * 100,
    ) / 100;
  const scheduledDeparture = booking.trip.departureTime ?? new Date(booking.trip.travelDate.getTime() + 24 * 60 * 60 * 1000);
  const hoursBeforeDeparture = (scheduledDeparture.getTime() - Date.now()) / 3600000;
  const policyCharge = calculateCancellation(
    totalAmount,
    hoursBeforeDeparture,
    tiers,
  );
  const feeAmount = charge.mode === "FIXED"
    ? Math.min(totalAmount, charge.amount ?? 0)
    : policyCharge.feeAmount;
  const eligibleRefund = Math.round(Math.max(0, paidAmount - feeAmount) * 100) / 100;
  const feePercent = totalAmount ? Math.round((feeAmount / totalAmount) * 10000) / 100 : 0;
  return {
    bookingId: booking.id,
    totalAmount,
    paidAmount,
    pendingPayment: Math.max(
      0,
      Math.round((totalAmount - paidAmount) * 100) / 100,
    ),
    hoursBeforeDeparture,
    chargeMode: charge.mode,
    feePercent,
    feeAmount,
    eligibleRefund,
    refundableNow: eligibleRefund,
  };
}
export async function saveSettings(
  context: AuthContext,
  input: {
    agencyId?: string;
    gstRate: number;
    gstAfterDiscount: boolean;
    commissionType: "FIXED" | "PERCENTAGE";
    commissionValue: number;
    tiers: { hoursBeforeDeparture: number; feePercent: number }[];
  },
) {
  if (!["AGENCY_ADMIN", "SUPER_ADMIN"].includes(context.role))
    fail(403, "FORBIDDEN", "Only agency owners can change finance settings");
  if (
    context.role !== "SUPER_ADMIN" &&
    (context.roleScope !== "AGENCY" ||
      !context.permissions.includes("finance:settings"))
  )
    fail(
      403,
      "FORBIDDEN",
      "Only agency administrators can update finance settings",
    );
  const targetAgency =
    context.role === "SUPER_ADMIN"
      ? (input.agencyId ?? "")
      : (context.agencyId ?? "");
  if (!targetAgency)
    fail(
      400,
      "INVALID_REQUEST",
      "Choose an agency before updating finance settings",
    );
  if (
    context.role !== "SUPER_ADMIN" &&
    input.agencyId &&
    input.agencyId !== targetAgency
  )
    fail(403, "FORBIDDEN", "You can only update your agency finance settings");
  if (
    input.gstRate < 0 ||
    input.gstRate > 100 ||
    input.commissionValue < 0 ||
    (input.commissionType === "PERCENTAGE" && input.commissionValue > 100)
  )
    fail(
      400,
      "INVALID_REQUEST",
      "Tax or commission rate is outside the supported range",
    );
  const seen = new Set<number>();
  for (const tier of input.tiers) {
    if (
      tier.hoursBeforeDeparture < 0 ||
      tier.feePercent < 0 ||
      tier.feePercent > 100 ||
      seen.has(tier.hoursBeforeDeparture)
    )
      fail(
        400,
        "INVALID_REQUEST",
        "Cancellation tiers must have unique non-negative hours and fee percentages from 0 to 100",
      );
    seen.add(tier.hoursBeforeDeparture);
  }
  return prisma.$transaction(async (tx) => {
    const settings = await tx.financeSettings.upsert({
      where: { agencyId: targetAgency },
      update: {
        gstRate: input.gstRate,
        gstAfterDiscount: input.gstAfterDiscount,
        commissionType: input.commissionType,
        commissionValue: input.commissionValue,
      },
      create: {
        agencyId: targetAgency,
        gstRate: input.gstRate,
        gstAfterDiscount: input.gstAfterDiscount,
        commissionType: input.commissionType,
        commissionValue: input.commissionValue,
      },
    });
    await tx.cancellationTier.deleteMany({ where: { agencyId: targetAgency } });
    if (input.tiers.length)
      await tx.cancellationTier.createMany({
        data: input.tiers.map((t) => ({
          agencyId: targetAgency,
          hoursBeforeDeparture: t.hoursBeforeDeparture,
          feePercent: t.feePercent,
        })),
      });
    await tx.auditLog.create({
      data: {
        agencyId: targetAgency,
        actorId: context.userId,
        action: "FINANCE_SETTINGS_UPDATED",
        entityType: "FinanceSettings",
        entityId: targetAgency,
      },
    });
    return { ...settings, tiers: input.tiers };
  });
}
export async function getSettings(
  context: AuthContext,
  requestedAgencyId?: string,
) {
  const agencyId =
    context.role === "SUPER_ADMIN" ? requestedAgencyId : context.agencyId;
  if (!agencyId) return { settings: null, tiers: [] };
  assertAgency(context, agencyId);
  const [settings, tiers] = await Promise.all([
    prisma.financeSettings.findUnique({ where: { agencyId } }),
    prisma.cancellationTier.findMany({
      where: { agencyId },
      orderBy: { hoursBeforeDeparture: "desc" },
    }),
  ]);
  return { settings, tiers };
}
export async function recordPayment(
  context: AuthContext,
  bookingId: string,
  input: { amount: number; method: FinanceMethod; reference?: string },
) {
  const booking = await loadBooking(context, bookingId);
  if (booking.status !== "CONFIRMED")
    fail(
      409,
      "BOOKING_CLOSED",
      "Payments cannot be added to a cancelled booking",
    );
  if (!Number.isFinite(input.amount) || input.amount <= 0)
    fail(400, "INVALID_REQUEST", "Payment amount must be positive");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Booking" WHERE id = ${bookingId} FOR UPDATE`;
    const current = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: { payments: true },
    });
    if (current.status !== "CONFIRMED")
      fail(
        409,
        "BOOKING_CLOSED",
        "Payments cannot be added to a cancelled booking",
      );
    const paid = current.payments.reduce((sum, p) => sum + Number(p.amount), 0);
    if (paid + input.amount > Number(current.totalAmount) + 0.001)
      fail(409, "OVERPAYMENT", "Payment exceeds the remaining booking balance");
    const payment = await tx.paymentRecord.create({
      data: {
        bookingId,
        agencyId: booking.agencyId,
        amount: input.amount,
        method: input.method,
        reference: input.reference || null,
        recordedById: context.userId,
      },
    });
    await tx.financeLedger.create({
      data: {
        agencyId: booking.agencyId,
        branchId: booking.branchId,
        bookingId,
        type: "PAYMENT",
        amount: input.amount,
        description: `Payment received for booking ${booking.pnr}`,
      },
    });
    await tx.auditLog.create({
      data: {
        agencyId: booking.agencyId,
        branchId: booking.branchId,
        actorId: context.userId,
        action: "PAYMENT_RECORDED",
        entityType: "Booking",
        entityId: bookingId,
        details: { amount: input.amount, method: input.method },
      },
    });
    return payment;
  });
}
export async function cancelBooking(
  context: AuthContext,
  bookingId: string,
  reason?: string,
  charge: CancellationCharge = { mode: "NONE" },
  review?: { requestId: string; note?: string },
  refundSettlement?: { method: FinanceMethod; reference?: string },
) {
  assertValidCharge(charge);
  const booking = await loadBooking(context, bookingId);
  if (booking.status !== "CONFIRMED")
    fail(409, "BOOKING_CLOSED", "Booking is already cancelled");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Booking" WHERE id = ${bookingId} FOR UPDATE`;
    const current = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: { payments: true, refunds: true, trip: true },
    });
    if (current.status !== "CONFIRMED")
      fail(409, "BOOKING_CLOSED", "Booking has already been cancelled");
    const departure = current.trip.departureTime ?? new Date(current.trip.travelDate.getTime() + 24 * 60 * 60 * 1000);
    if (departure.getTime() <= Date.now())
      fail(409, "DEPARTURE_PASSED", "This booking can no longer be cancelled after departure");
    const tiers = await tx.cancellationTier.findMany({
      where: { agencyId: current.agencyId },
      orderBy: { hoursBeforeDeparture: "desc" },
    });
    const quote = cancellationQuote(
      current,
      charge,
      tiers.map((tier) => ({
        hoursBeforeDeparture: Number(tier.hoursBeforeDeparture),
        feePercent: Number(tier.feePercent),
      })),
    );
    const { feeAmount, eligibleRefund } = quote;
    const { reverseRatio } = calculateCancellationSettlement(
      quote.totalAmount,
      quote.paidAmount,
      feeAmount,
    );
    const updated = await tx.booking.updateMany({
      where: { id: bookingId, status: "CONFIRMED" },
      data: { status: "CANCELLED", cancellationFee: feeAmount },
    });
    if (updated.count !== 1)
      fail(409, "BOOKING_CLOSED", "Booking has already been cancelled");
    await tx.bookingCancellation.create({
      data: {
        bookingId,
        feeAmount,
        eligibleRefund,
        cancelledById: context.userId,
        reason: reason || null,
      },
    });
    if (eligibleRefund > 0) {
      await tx.refundRecord.create({
        data: {
          bookingId,
          agencyId: booking.agencyId,
          amount: eligibleRefund,
          method: refundSettlement?.method ?? "OTHER",
          reference: refundSettlement?.reference?.trim() || (refundSettlement ? null : "AUTO-CANCELLATION-RECORD"),
          recordedById: context.userId,
        },
      });
      await tx.financeLedger.create({
        data: {
          agencyId: booking.agencyId,
          branchId: booking.branchId,
          bookingId,
          type: "REFUND",
          amount: -eligibleRefund,
          description: `Refund recorded for cancelled booking ${booking.pnr}`,
        },
      });
      await tx.auditLog.create({
        data: {
          agencyId: booking.agencyId,
          branchId: booking.branchId,
          actorId: context.userId,
          action: "REFUND_RECORDED",
          entityType: "Booking",
          entityId: bookingId,
          details: {
            amount: eligibleRefund,
            method: refundSettlement?.method ?? "OTHER",
            transferInitiated: false,
          },
        },
      });
    }
    await tx.auditLog.create({
      data: {
        agencyId: booking.agencyId,
        branchId: booking.branchId,
        actorId: context.userId,
        action: "BOOKING_CANCELLED",
        entityType: "Booking",
        entityId: bookingId,
        details: { feeAmount, eligibleRefund },
      },
    });
    await tx.tripSeat.updateMany({
      where: { bookingId, status: "BOOKED" },
      data: {
        bookingId: null,
        status: "AVAILABLE",
        holdToken: null,
        heldById: null,
        holdExpiresAt: null,
      },
    });
    await tx.financeLedger.create({
      data: {
        agencyId: booking.agencyId,
        branchId: booking.branchId,
        bookingId,
        type: "OPERATOR_PAYABLE",
        party: "OPERATOR",
        partyId: booking.agencyId,
        amount:
          -Math.round(
            (Number(booking.totalAmount) -
              Number(booking.taxAmount) -
              Number(booking.commissionAmount)) *
              reverseRatio *
              100,
          ) / 100,
        description: `Operator payable reversed for cancelled booking ${booking.pnr}`,
      },
    });
    const commission = await tx.agentCommission.findUnique({
      where: { bookingId },
    });
    if (commission) {
      const reversedAmount =
        Math.round(Number(commission.amount) * reverseRatio * 100) / 100;
      await tx.agentCommission.update({
        where: { bookingId },
        data: { reversedAmount },
      });
      await tx.financeLedger.create({
        data: {
          agencyId: booking.agencyId,
          branchId: booking.branchId,
          bookingId,
          type: "COMMISSION_REVERSAL",
          party: "AGENT",
          partyId: commission.agentId,
          amount: -reversedAmount,
          description: `Commission reversal for cancelled booking ${booking.pnr}`,
        },
      });
    }
    if (review) {
      const reviewed = await tx.cancellationRequest.updateMany({
        where: { id: review.requestId, bookingId, status: "PENDING" },
        data: {
          status: "APPROVED",
          reviewedBy: context.userId,
          reviewNote: review.note?.trim() || null,
          reviewedAt: new Date(),
        },
      });
      if (reviewed.count !== 1)
        fail(409, "REQUEST_CLOSED", "This request has already been reviewed");
    } else {
      await tx.cancellationRequest.updateMany({
        where: { bookingId, status: "PENDING" },
        data: {
          status: "APPROVED",
          reviewedBy: context.userId,
          reviewedAt: new Date(),
        },
      });
    }
    const noticeRequest = await tx.cancellationRequest.findUnique({
      where: { bookingId },
    });
    await queueNotificationEvent(tx, `booking-cancelled:${bookingId}`, {
      type: "BOOKING_CANCELLED",
      agencyId: booking.agencyId,
      bookingId,
      ...(noticeRequest?.requestedBy
        ? { requesterId: noticeRequest.requestedBy }
        : {}),
    });
    return {
      ...quote,
      refundRecorded: eligibleRefund,
      seatsReleased: true,
    };
  });
}
export async function recordRefund(
  context: AuthContext,
  bookingId: string,
  input: { amount: number; method: FinanceMethod; reference?: string },
) {
  const booking = await loadBooking(context, bookingId);
  if (booking.status !== "CANCELLED")
    fail(
      409,
      "BOOKING_NOT_CANCELLED",
      "Refunds can only be recorded after cancellation",
    );
  if (input.amount <= 0)
    fail(400, "INVALID_REQUEST", "Refund amount must be positive");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Booking" WHERE id = ${bookingId} FOR UPDATE`;
    const current = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: { payments: true, refunds: true, cancellation: true },
    });
    const paid = current.payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const refunded = current.refunds.reduce(
      (sum, r) => sum + Number(r.amount),
      0,
    );
    const cap = Math.max(
      0,
      Math.min(
        paid - Number(current.cancellation?.feeAmount ?? 0),
        Number(current.cancellation?.eligibleRefund ?? 0),
      ),
    );
    if (current.status !== "CANCELLED" || refunded + input.amount > cap + 0.001)
      fail(
        409,
        "REFUND_LIMIT",
        "Refund exceeds the eligible amount paid for this booking",
      );
    const refund = await tx.refundRecord.create({
      data: {
        bookingId,
        agencyId: booking.agencyId,
        amount: input.amount,
        method: input.method,
        reference: input.reference || null,
        recordedById: context.userId,
      },
    });
    await tx.financeLedger.create({
      data: {
        agencyId: booking.agencyId,
        branchId: booking.branchId,
        bookingId,
        type: "REFUND",
        amount: -input.amount,
        description: `Refund recorded for booking ${booking.pnr}`,
      },
    });
    await tx.auditLog.create({
      data: {
        agencyId: booking.agencyId,
        branchId: booking.branchId,
        actorId: context.userId,
        action: "REFUND_RECORDED",
        entityType: "Booking",
        entityId: bookingId,
        details: { amount: input.amount, method: input.method },
      },
    });
    return refund;
  });
}
export async function postSettlement(
  context: AuthContext,
  input: {
    party: Party;
    partyId: string;
    amount: number;
    method: FinanceMethod;
    reference?: string;
  },
) {
  if (!["AGENCY_ADMIN", "BRANCH_ADMIN"].includes(context.role))
    fail(403, "FORBIDDEN", "Only finance admins can post settlements");
  if (!context.agencyId) fail(403, "FORBIDDEN", "Agency context is required");
  if (input.amount <= 0)
    fail(400, "INVALID_REQUEST", "Settlement amount must be positive");
  if (input.party === "AGENT")
    fail(400, "USE_COMMISSION_SETTLEMENT", "Employee payouts must use the booking-linked commission settlement workflow");
  const agencyId = context.agencyId;
  if (input.party === "OPERATOR" && input.partyId !== agencyId)
    fail(
      403,
      "FORBIDDEN",
      "Operator settlements must target the trip-owning agency",
    );
  if (isBranchScoped(context) && !context.branchId)
    fail(403, "FORBIDDEN", "Assign your account to a branch first");
  const branchId = isBranchScoped(context) ? context.branchId : null;
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Agency" WHERE id = ${agencyId} FOR UPDATE`;
    const balance = await tx.financeLedger.aggregate({
      where: {
        agencyId,
        party: input.party,
        partyId: input.partyId,
        ...(branchId ? { branchId } : {}),
      },
      _sum: { amount: true },
    });
    const overallBalance = branchId
      ? await tx.financeLedger.aggregate({
          where: { agencyId, party: input.party, partyId: input.partyId },
          _sum: { amount: true },
        })
      : balance;
    const available = Math.min(
      Number(balance._sum.amount ?? 0),
      Number(overallBalance._sum.amount ?? 0),
    );
    if (input.amount > available + 0.001)
      fail(
        409,
        "SETTLEMENT_LIMIT",
        "Settlement exceeds the available party balance",
      );
    const settlement = await tx.settlement.create({
      data: {
        agencyId,
        branchId,
        ...input,
        reference: input.reference || null,
        recordedById: context.userId,
      },
    });
    await tx.financeLedger.create({
      data: {
        agencyId,
        branchId,
        type: "SETTLEMENT",
        settlementId: settlement.id,
        party: input.party,
        partyId: input.partyId,
        amount: -input.amount,
        description: `${input.party.toLowerCase()} settlement posted`,
      },
    });
    await tx.auditLog.create({
      data: {
        agencyId,
        actorId: context.userId,
        action: "SETTLEMENT_POSTED",
        entityType: "Settlement",
        entityId: settlement.id,
        details: {
          amount: input.amount,
          party: input.party,
          partyId: input.partyId,
        },
      },
    });
    return settlement;
  });
}
export async function listLedger(
  context: AuthContext,
  from?: string,
  to?: string,
  filters: {
    agencyId?: string;
    branchId?: string;
    agentId?: string;
    tripId?: string;
  } = {},
) {
  const entries = await prisma.financeLedger.findMany({
    where: financeLedgerWhere(context, from, to, filters),
    include: {
      booking: { select: { pnr: true, branchId: true, bookedById: true } },
      branch: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });

  const actorIds = entries
    .flatMap((entry) => [
      entry.booking?.bookedById,
      entry.party === "AGENT" ? entry.partyId : null,
    ])
    .filter((id): id is string => Boolean(id));

  const branchIds = entries
    .flatMap((entry) => [entry.branchId, entry.booking?.branchId])
    .filter((id): id is string => Boolean(id));

  const names = await actorAndBranchNames(actorIds, branchIds);

  return entries.map((entry) => {
    const resolvedBranchId = entry.branchId ?? entry.booking?.branchId ?? null;
    const resolvedBranchName =
      entry.branch?.name ??
      (resolvedBranchId ? names.branches.get(resolvedBranchId) : null) ??
      "Main Agency";
    const resolvedEmployeeId =
      entry.booking?.bookedById ??
      (entry.party === "AGENT" ? entry.partyId : null);
    const resolvedEmployeeName = resolvedEmployeeId
      ? names.actors.get(resolvedEmployeeId) ?? "Assigned Staff"
      : "System / Direct";

    return {
      ...entry,
      branchId: resolvedBranchId,
      branchName: resolvedBranchName,
      employeeId: resolvedEmployeeId,
      employeeName: resolvedEmployeeName,
    };
  });
}
export async function getLedgerEntry(context: AuthContext, id: string) {
  const entry = await prisma.financeLedger.findUnique({ where: { id }, include: { booking: { select: { pnr: true, branchId: true, bookedById: true } }, branch: { select: { id: true, name: true } } } });
  if (!entry || (context.role !== "SUPER_ADMIN" && entry.agencyId !== context.agencyId)) fail(404, "NOT_FOUND", "Ledger entry not found");
  const ownCommission = entry.party === "AGENT" && entry.partyId === context.userId;
  const branchId = entry.branchId ?? entry.booking?.branchId ?? null;
  if (isBranchScoped(context) && !ownCommission && (!branchId || !(context.branchIds?.length ? context.branchIds : [context.branchId ?? "__missing__"]).includes(branchId))) fail(404, "NOT_FOUND", "Ledger entry not found");
  const selfOnlyCommission = context.role === "AGENT" || (context.roleScope === "BRANCH" && context.role !== "BRANCH_ADMIN" && !context.permissions.includes("agent:read"));
  if (selfOnlyCommission && ["COMMISSION", "COMMISSION_REVERSAL", "COMMISSION_ADJUSTMENT", "OPERATOR_PAYABLE", "SETTLEMENT"].includes(entry.type) && !ownCommission) fail(404, "NOT_FOUND", "Ledger entry not found");
  const employeeId = entry.booking?.bookedById ?? (entry.party === "AGENT" ? entry.partyId : null);
  const resolved = await actorAndBranchNames(employeeId ? [employeeId] : [], branchId ? [branchId] : []);
  return { ...entry, branchId, branchName: entry.branch?.name ?? (branchId ? resolved.branches.get(branchId) : null) ?? "Main Agency", employeeId, employeeName: employeeId ? resolved.actors.get(employeeId) ?? "Assigned Staff" : "System / Direct" };
}
export async function listFinancePeople(
  context: AuthContext,
  requestedAgencyId?: string,
) {
  const agencyId =
    context.role === "SUPER_ADMIN" ? requestedAgencyId : context.agencyId;
  if (!agencyId) fail(400, "INVALID_REQUEST", "Select an agency first");
  if (
    context.role !== "SUPER_ADMIN" &&
    requestedAgencyId &&
    requestedAgencyId !== agencyId
  )
    fail(403, "FORBIDDEN", "You cannot access another agency");
  return prisma.user.findMany({
    where: {
      agencyId,
      status: "ACTIVE",
      deletedAt: null,
      ...(isBranchScoped(context)
        ? { OR: [{ branchId: { in: context.branchIds?.length ? context.branchIds : [context.branchId ?? "__missing__"] } }, { branchIds: { hasSome: context.branchIds?.length ? context.branchIds : [context.branchId ?? "__missing__"] } }] }
        : {}),
    },
    select: { id: true, firstName: true, lastName: true, branchId: true, branchIds: true },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
  });
}
export async function getCancellationActivity(
  context: AuthContext,
  from?: string,
  to?: string,
  filters: {
    agencyId?: string;
    branchId?: string;
    agentId?: string;
    tripId?: string;
  } = {},
) {
  if (
    isBranchScoped(context) &&
    filters.branchId &&
    filters.branchId !== context.branchId
  )
    fail(403, "FORBIDDEN", "You can only report on your assigned branch");
  const agencyId =
    context.role === "SUPER_ADMIN"
      ? filters.agencyId
      : (context.agencyId ?? "__missing__");
  const branchId = isBranchScoped(context)
    ? (context.branchId ?? "__missing__")
    : filters.branchId;
  const booking = {
    ...(agencyId ? { agencyId } : {}),
    ...(branchId ? { branchId } : {}),
    ...(filters.agentId ? { bookedById: filters.agentId } : {}),
    ...(filters.tripId ? { tripId: filters.tripId } : {}),
  };
  const eventDate = {
    ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
    ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
  };
  const activityBookingSelect = {
    pnr: true,
    branchId: true,
    totalAmount: true,
    currency: true,
    status: true,
    createdAt: true,
    bookedById: true,
    boardingStop: { select: { name: true, city: true } },
    dropOffStop: { select: { name: true, city: true } },
    trip: { select: { id: true, tripCode: true, type: true, travelDate: true, departureTime: true, route: { select: { name: true, source: true, destination: true } } } },
    passengers: { select: { id: true, firstName: true, lastName: true, age: true, gender: true, phone: true, email: true, seatName: true } },
    cancellationRequest: { select: { reason: true, status: true, requestedBy: true, reviewedBy: true, reviewNote: true, createdAt: true, reviewedAt: true } },
    cancellation: { select: { reason: true, feeAmount: true, eligibleRefund: true, cancelledAt: true } },
  } satisfies Prisma.BookingSelect;
  const [cancellations, refunds] = await Promise.all([
    prisma.bookingCancellation.findMany({
      where: { booking, ...(from || to ? { cancelledAt: eventDate } : {}) },
      include: {
        booking: { select: activityBookingSelect },
      },
      orderBy: { cancelledAt: "desc" },
    }),
    prisma.refundRecord.findMany({
      where: { booking, ...(from || to ? { refundedAt: eventDate } : {}) },
      include: {
        booking: { select: activityBookingSelect },
      },
      orderBy: { refundedAt: "desc" },
    }),
  ]);
  const names = await actorAndBranchNames(
    [...cancellations.map((item) => item.cancelledById), ...refunds.map((item) => item.recordedById), ...[...cancellations, ...refunds].flatMap((item) => [item.booking.bookedById, item.booking.cancellationRequest?.requestedBy, item.booking.cancellationRequest?.reviewedBy].filter((id): id is string => Boolean(id)))],
    [...cancellations.map((item) => item.booking.branchId), ...refunds.map((item) => item.booking.branchId)],
  );
  return [
    ...cancellations.map((item) => ({
      id: `cancel-${item.bookingId}`,
      type: "CANCELLATION" as const,
      date: item.cancelledAt,
      bookingId: item.bookingId,
      pnr: item.booking.pnr,
      branchId: item.booking.branchId,
      branchName: names.branches.get(item.booking.branchId) ?? item.booking.branchId,
      recordedByName: names.actors.get(item.cancelledById) ?? null,
      bookedByName: names.actors.get(item.booking.bookedById) ?? null,
      requestedByName: item.booking.cancellationRequest?.requestedBy ? names.actors.get(item.booking.cancellationRequest.requestedBy) ?? null : null,
      reviewedByName: item.booking.cancellationRequest?.reviewedBy ? names.actors.get(item.booking.cancellationRequest.reviewedBy) ?? null : null,
      bookingStatus: item.booking.status,
      bookingCreatedAt: item.booking.createdAt,
      boardingStop: item.booking.boardingStop,
      dropOffStop: item.booking.dropOffStop,
      trip: item.booking.trip,
      passengers: item.booking.passengers,
      request: item.booking.cancellationRequest,
      cancellation: item.booking.cancellation,
      currency: item.booking.currency,
      bookingTotal: item.booking.totalAmount,
      feeAmount: item.feeAmount,
      eligibleRefund: item.eligibleRefund,
      reason: item.reason,
      amount: item.feeAmount,
      method: null,
      reference: null,
    })),
    ...refunds.map((item) => ({
      id: `refund-${item.id}`,
      type: "REFUND" as const,
      date: item.refundedAt,
      bookingId: item.bookingId,
      pnr: item.booking.pnr,
      branchId: item.booking.branchId,
      branchName: names.branches.get(item.booking.branchId) ?? item.booking.branchId,
      recordedByName: names.actors.get(item.recordedById) ?? null,
      bookedByName: names.actors.get(item.booking.bookedById) ?? null,
      requestedByName: item.booking.cancellationRequest?.requestedBy ? names.actors.get(item.booking.cancellationRequest.requestedBy) ?? null : null,
      reviewedByName: item.booking.cancellationRequest?.reviewedBy ? names.actors.get(item.booking.cancellationRequest.reviewedBy) ?? null : null,
      bookingStatus: item.booking.status,
      bookingCreatedAt: item.booking.createdAt,
      boardingStop: item.booking.boardingStop,
      dropOffStop: item.booking.dropOffStop,
      trip: item.booking.trip,
      passengers: item.booking.passengers,
      request: item.booking.cancellationRequest,
      cancellation: item.booking.cancellation,
      currency: item.booking.currency,
      bookingTotal: item.booking.totalAmount,
      feeAmount: null,
      eligibleRefund: null,
      reason: item.booking.cancellation?.reason ?? null,
      amount: item.amount,
      method: item.method,
      reference: item.reference,
    })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime());
}
export async function getReports(
  context: AuthContext,
  from?: string,
  to?: string,
  filters: {
    agencyId?: string;
    branchId?: string;
    agentId?: string;
    tripId?: string;
  } = {},
  options: {
    page?: number;
    limit?: number;
    allBookings?: boolean;
    timezone?: string;
    search?: string;
    status?: BookingStatus;
  } = {},
) {
  const agencyId =
    context.role === "SUPER_ADMIN"
      ? filters.agencyId
      : (context.agencyId ?? "__missing__");
  if (
    isBranchScoped(context) &&
    filters.branchId &&
    filters.branchId !== context.branchId
  )
    fail(403, "FORBIDDEN", "You can only report on your assigned branch");
  const branchId = isBranchScoped(context)
    ? (context.branchId ?? "__missing__")
    : filters.branchId;
  const selfOnlyCommission = context.role === "AGENT" || (context.roleScope === "BRANCH" && context.role !== "BRANCH_ADMIN" && !context.permissions.includes("agent:read"));
  if (selfOnlyCommission && filters.agentId && filters.agentId !== context.userId)
    fail(403, "FORBIDDEN", "Employees can only view their own finance report");
  const agentId = selfOnlyCommission ? context.userId : filters.agentId;
  const scope = {
    ...(agencyId ? { agencyId } : {}),
    ...(branchId ? { branchId } : {}),
    ...(agentId ? { bookedById: agentId } : {}),
    ...(filters.tripId ? { tripId: filters.tripId } : {}),
  };
  const tripScope = {
    ...(agencyId ? { agencyId } : {}),
    ...(branchId ? { branchId } : {}),
    ...(filters.tripId ? { id: filters.tripId } : {}),
  };
  const createdAt = {
    ...(from ? { gte: new Date(from) } : {}),
    ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
  };
  const travelDate = {
    ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
    ...(to ? { lte: new Date(`${to}T00:00:00.000Z`) } : {}),
  };
  const tripPeriod = { ...tripScope, ...(from || to ? { travelDate } : {}) };
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(100, Math.max(1, options.limit ?? 20));
  const bookingWhere = {
    ...scope,
    createdAt,
    ...(options.search
      ? { pnr: { contains: options.search, mode: "insensitive" as const } }
      : {}),
    ...(options.status ? { status: options.status } : {}),
  };
  const [
    bookings,
    payments,
    refunds,
    seats,
    capacityRows,
    ledger,
    commissions,
    summary,
    filteredTotal,
  ] = await Promise.all([
    prisma.booking.findMany({
      where: bookingWhere,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...(options.allBookings ? {} : { skip: (page - 1) * limit, take: limit }),
      select: {
        id: true,
        pnr: true,
        branchId: true,
        bookedById: true,
        status: true,
        totalAmount: true,
        taxAmount: true,
        commissionAmount: true,
        createdAt: true,
        refunds: { select: { amount: true } },
        cancellation: { select: { eligibleRefund: true, feeAmount: true } },
      },
    }),
    prisma.paymentRecord.aggregate({
      where: {
        ...(agencyId ? { agencyId } : {}),
        receivedAt: createdAt,
        booking: scope,
      },
      _sum: { amount: true },
    }),
    prisma.refundRecord.aggregate({
      where: {
        ...(agencyId ? { agencyId } : {}),
        refundedAt: createdAt,
        booking: scope,
      },
      _sum: { amount: true },
    }),
    prisma.tripSeat.count({ where: { status: "BOOKED", trip: tripPeriod } }),
    prisma.$queryRaw<{ capacity: bigint }[]>(Prisma.sql`
        SELECT COALESCE(SUM(GREATEST(0, b."totalSeats" - COALESCE(cardinality(l."disabledSeats"), 0))), 0)::bigint AS capacity
        FROM "Trip" t JOIN "Bus" b ON b.id = t."busId" LEFT JOIN "BusSeatLayout" l ON l."busId" = b.id
        WHERE ${Prisma.join(
          [
            Prisma.sql`TRUE`,
            ...(agencyId ? [Prisma.sql`t."agencyId" = ${agencyId}`] : []),
            ...(branchId ? [Prisma.sql`t."branchId" = ${branchId}`] : []),
            ...(filters.tripId ? [Prisma.sql`t.id = ${filters.tripId}`] : []),
            ...(from
              ? [
                  Prisma.sql`t."travelDate" >= ${new Date(`${from}T00:00:00.000Z`)}`,
                ]
              : []),
            ...(to
              ? [
                  Prisma.sql`t."travelDate" <= ${new Date(`${to}T00:00:00.000Z`)}`,
                ]
              : []),
          ],
          " AND ",
        )}`),
    listLedger(context, from, to, filters),
    prisma.agentCommission.aggregate({
      where: {
        ...(agencyId ? { agencyId } : {}),
        booking: { ...scope, createdAt },
      },
      _sum: { amount: true, reversedAmount: true },
    }),
    financeBookingSummary(scope, from, to, options.timezone),
    options.search || options.status
      ? prisma.booking.count({ where: bookingWhere })
      : Promise.resolve(null),
  ]);
  const sold = seats;
  const capacity = Number(capacityRows[0]?.capacity ?? 0);
  // The branch summary covers the same booking scope when the page has no
  // search or status filter, so a separate COUNT would repeat that scan.
  const summaryBookings = summary.branches.reduce(
    (sum, branch) => sum + branch.count,
    0,
  );
  const total = filteredTotal ?? summaryBookings;

  const bookingActorIds = bookings.map((b) => b.bookedById).filter((id): id is string => Boolean(id));
  const bookingBranchIds = bookings.map((b) => b.branchId).filter((id): id is string => Boolean(id));
  const bookingAttributions = await actorAndBranchNames(bookingActorIds, bookingBranchIds);

  const enrichedBookings = bookings.map((b) => ({
    ...b,
    branchName: bookingAttributions.branches.get(b.branchId) ?? b.branchId,
    bookedByName: (b.bookedById ? bookingAttributions.actors.get(b.bookedById) : null) ?? null,
  }));

  return {
    totals: {
      bookings: summaryBookings,
      revenue: payments._sum.amount ?? 0,
      refunds: refunds._sum.amount ?? 0,
      cancellations: summary.branches.reduce(
        (sum, branch) => sum + branch.cancellations,
        0,
      ),
      commission:
        Number(commissions._sum.amount ?? 0) -
        Number(commissions._sum.reversedAmount ?? 0),
      occupancyPercent: capacity
        ? Math.round((sold / capacity) * 10000) / 100
        : 0,
    },
    bookings: enrichedBookings,
    ledger,
    ...summary,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
