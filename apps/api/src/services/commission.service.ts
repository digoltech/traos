import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import type { AuthContext } from "../types/auth.js";
import { allocate, commissionTarget, dateBoundary, eligibleBase, payoutPlan } from "./commission-calculations.js";
import { commissionScope as scope, type CommissionScope as Scope } from "./commission-access.js";

type Filters = { agencyId?: string; branchId?: string; agentId?: string; from?: string; to?: string; status?: "CONFIRMED" | "CANCELLED"; search?: string; sort?: string; direction?: "asc" | "desc"; page?: number; limit?: number; timezone?: string };
type Input = { agencyId?: string; branchId?: string; agentId: string; from: string; to: string; timezone: string; mode: "PERCENTAGE" | "AMOUNT"; value: number; payoutAmount: number; method: "CASH" | "BANK_TRANSFER" | "CARD" | "UPI" | "OTHER"; reference?: string; idempotencyKey: string };

function fail(statusCode: number, code: string, message: string): never {
  throw Object.assign(new Error(message), { statusCode, code });
}
const cents = (value: number | string | Prisma.Decimal) => Math.round(Number(value) * 100);
const money = (value: number) => value / 100;

function period(from?: string, to?: string, timezone = "Asia/Kolkata") {
  if (from && to && from > to) fail(400, "INVALID_PERIOD", "Start date must not be after end date");
  return { ...(from ? { gte: dateBoundary(from, timezone) } : {}), ...(to ? { lt: dateBoundary(to, timezone, true) } : {}) };
}
function calendarDate(date: Date, timezone: string) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function bookingWhere(s: Scope, f: Filters) {
  return { agencyId: s.agencyId, ...(s.branchId ? { branchId: s.branchId } : s.branchIds ? { branchId: { in: s.branchIds } } : {}), ...(s.agentId ? { bookedById: s.agentId } : {}), ...(f.from || f.to ? { createdAt: period(f.from, f.to, f.timezone) } : {}), ...(f.status ? { status: f.status } : {}), ...(f.search ? { pnr: { contains: f.search, mode: "insensitive" as const } } : {}) };
}

const bookingInclude = { refunds: { select: { amount: true } }, payments: { select: { amount: true } }, cancellation: { select: { feeAmount: true, eligibleRefund: true, cancelledAt: true } }, commission: { select: { amount: true, reversedAmount: true } }, commissionSettlements: { select: { paidAmount: true } } } satisfies Prisma.BookingInclude;

function bookingAmounts(b: { status: string; totalAmount: Prisma.Decimal; taxAmount: Prisma.Decimal; refunds: { amount: Prisma.Decimal }[]; payments: { amount: Prisma.Decimal }[]; cancellation: { feeAmount: Prisma.Decimal } | null; commission: { amount: Prisma.Decimal; reversedAmount: Prisma.Decimal } | null; commissionSettlements: { paidAmount: Prisma.Decimal }[] }) {
  const refunds = b.refunds.reduce((sum, row) => sum + cents(row.amount), 0);
  const collected = b.payments.reduce((sum, row) => sum + cents(row.amount), 0);
  const base = eligibleBase(cents(b.totalAmount), cents(b.taxAmount), refunds, b.status === "CANCELLED", cents(b.cancellation?.feeAmount ?? 0));
  const earned = b.commission ? cents(b.commission.amount) - cents(b.commission.reversedAmount) : 0;
  const paid = b.commissionSettlements.reduce((sum, row) => sum + cents(row.paidAmount), 0);
  return { base, refunds, collected, earned, paid };
}

async function names(rows: { branchId: string; bookedById: string }[]) {
  const [branches, people] = await Promise.all([
    prisma.branch.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.branchId))] } }, select: { id: true, name: true } }),
    prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.bookedById))] } }, select: { id: true, firstName: true, lastName: true } }),
  ]);
  return { branches: new Map(branches.map((b) => [b.id, b.name])), people: new Map(people.map((p) => [p.id, `${p.firstName} ${p.lastName}`.trim()])) };
}

export async function report(context: AuthContext, filters: Filters) {
  const s = scope(context, filters);
  const bookings = await prisma.booking.findMany({ where: bookingWhere(s, filters), include: bookingInclude });
  const labels = await names(bookings);
  const rows = bookings.map((b) => {
    const a = bookingAmounts(b);
    return { id: b.id, pnr: b.pnr, branchId: b.branchId, branchName: labels.branches.get(b.branchId) ?? "Branch", agentId: b.bookedById, agentName: labels.people.get(b.bookedById) ?? "Employee", createdAt: b.createdAt, status: b.status, total: Number(b.totalAmount), tax: Number(b.taxAmount), refunds: money(a.refunds), collected: money(a.collected), cancellationFee: Number(b.cancellation?.feeAmount ?? 0), eligibleBase: money(a.base), earned: money(a.earned), paid: money(a.paid), remaining: money(Math.max(0, a.earned - a.paid)) };
  });
  const direction = filters.direction === "asc" ? 1 : -1;
  const key = ({ date: "createdAt", booking: "pnr", branch: "branchName", employee: "agentName" } as Record<string, string>)[filters.sort ?? ""] ?? filters.sort ?? "createdAt";
  rows.sort((a, b) => {
    const av = a[key as keyof typeof a], bv = b[key as keyof typeof b];
    const compared = typeof av === "number" && typeof bv === "number" ? av - bv : String(av ?? "").localeCompare(String(bv ?? ""));
    return direction * (compared || a.id.localeCompare(b.id));
  });
  const totals = rows.reduce((a, r) => ({ bookings: a.bookings + 1, cancellations: a.cancellations + Number(r.status === "CANCELLED"), gross: a.gross + cents(r.total), tax: a.tax + cents(r.tax), refunds: a.refunds + cents(r.refunds), collected: a.collected + cents(r.collected), cancellationFees: a.cancellationFees + cents(r.cancellationFee), eligibleBase: a.eligibleBase + cents(r.eligibleBase), earned: a.earned + cents(r.earned), paid: a.paid + cents(r.paid) }), { bookings: 0, cancellations: 0, gross: 0, tax: 0, refunds: 0, collected: 0, cancellationFees: 0, eligibleBase: 0, earned: 0, paid: 0 });
  const settlementWhere = { agencyId: s.agencyId, party: "AGENT" as const, ...(s.agentId ? { partyId: s.agentId } : {}), ...(filters.from || filters.to ? { settledAt: period(filters.from, filters.to, filters.timezone) } : {}) };
  const visibleBranches = s.branchId ? [s.branchId] : s.branchIds;
  const [balance, overallBalance, received, branchReceived, branchLegacyReceived] = await Promise.all([
    s.agentId ? prisma.financeLedger.aggregate({ where: { agencyId: s.agencyId, party: "AGENT", partyId: s.agentId, ...(visibleBranches ? { branchId: { in: visibleBranches } } : {}) }, _sum: { amount: true } }) : Promise.resolve(null),
    s.agentId && visibleBranches ? prisma.financeLedger.aggregate({ where: { agencyId: s.agencyId, party: "AGENT", partyId: s.agentId }, _sum: { amount: true } }) : Promise.resolve(null),
    visibleBranches ? Promise.resolve(null) : prisma.settlement.aggregate({ where: settlementWhere, _sum: { amount: true } }),
    visibleBranches ? prisma.commissionSettlementBooking.aggregate({ where: { booking: { branchId: { in: visibleBranches } }, settlement: settlementWhere }, _sum: { paidAmount: true } }) : Promise.resolve(null),
    visibleBranches ? prisma.settlement.aggregate({ where: { ...settlementWhere, branchId: { in: visibleBranches }, periodFrom: null }, _sum: { amount: true } }) : Promise.resolve(null),
  ]);
  const page = Math.max(1, filters.page ?? 1), limit = Math.min(100, Math.max(1, filters.limit ?? 20));
  return { rows: rows.slice((page - 1) * limit, page * limit), totals: { ...Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, k === "bookings" || k === "cancellations" ? v : money(v)])), received: Number(received?._sum.amount ?? 0) + Number(branchReceived?._sum.paidAmount ?? 0) + Number(branchLegacyReceived?._sum.amount ?? 0) }, balance: Number(balance?._sum.amount ?? 0), overallBalance: Number(overallBalance?._sum.amount ?? balance?._sum.amount ?? 0), meta: { page, limit, total: rows.length, totalPages: Math.max(1, Math.ceil(rows.length / limit)) } };
}

export async function preview(context: AuthContext, input: Omit<Input, "payoutAmount" | "method" | "reference" | "idempotencyKey">) {
  if (!["AGENCY_ADMIN", "BRANCH_ADMIN"].includes(context.role) || !context.permissions.includes("finance:settlement")) fail(403, "FORBIDDEN", "Only finance admins can preview settlement");
  const s = scope(context, input);
  const agent = await prisma.user.findFirst({ where: { id: input.agentId, agencyId: s.agencyId, ...(s.branchId ? { OR: [{ branchId: s.branchId }, { branchIds: { has: s.branchId } }] } : {}) }, select: { id: true } });
  if (!agent) fail(404, "NOT_FOUND", "Employee not found in scope");
  const bookings = await prisma.booking.findMany({ where: bookingWhere(s, input), include: bookingInclude, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  const amounts = bookings.map(bookingAmounts);
  const base = amounts.reduce((sum, a) => sum + a.base, 0);
  const target = commissionTarget(base, input.mode, input.value);
  if (input.value < 0 || (input.mode === "PERCENTAGE" && input.value > 100) || target > base) fail(400, "INVALID_COMMISSION", "Commission must be between zero and eligible sales");
  const targets = allocate(target, amounts.map((a) => a.base));
  const current = amounts.reduce((sum, a) => sum + a.earned, 0);
  const paidOnBookings = amounts.reduce((sum, a) => sum + a.paid, 0);
  const [ledger, branchLedger] = await Promise.all([
    prisma.financeLedger.aggregate({ where: { agencyId: s.agencyId, party: "AGENT", partyId: input.agentId }, _sum: { amount: true } }),
    prisma.financeLedger.groupBy({ by: ["branchId"], where: { agencyId: s.agencyId, branchId: { in: [...new Set(bookings.map((b) => b.branchId))] }, party: "AGENT", partyId: input.agentId }, _sum: { amount: true } }),
  ]);
  const balance = cents(ledger._sum.amount ?? 0);
  const branchBalances = new Map(branchLedger.filter((row) => row.branchId).map((row) => [row.branchId!, cents(row._sum.amount ?? 0)]));
  const available = payoutPlan(bookings.map((b, i) => ({ branchId: b.branchId, target: targets[i]!, earned: amounts[i]!.earned, paid: amounts[i]!.paid })), balance, branchBalances).available;
  return { bookingIds: bookings.map((b) => b.id), bookingCount: bookings.length, eligibleBase: money(base), current: money(current), target: money(target), adjustment: money(target - current), alreadyPaid: money(paidOnBookings), ledgerBalance: money(balance), available: money(available), debt: money(Math.max(0, -(balance + target - current))), perBooking: bookings.map((b, i) => ({ id: b.id, pnr: b.pnr, target: money(targets[i]!), current: money(amounts[i]!.earned), paid: money(amounts[i]!.paid) })) };
}

export async function settle(context: AuthContext, input: Input) {
  if (!["AGENCY_ADMIN", "BRANCH_ADMIN"].includes(context.role) || !context.permissions.includes("finance:settlement")) fail(403, "FORBIDDEN", "Only finance admins can settle commission");
  const s = scope(context, input);
  if (!input.from || !input.to || input.from > input.to) fail(400, "INVALID_PERIOD", "Choose a valid date range");
  if (input.payoutAmount < 0 || Math.abs(input.payoutAmount * 100 - Math.round(input.payoutAmount * 100)) > 1e-6) fail(400, "INVALID_PAYOUT", "Enter a non-negative payout in paise");
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Agency" WHERE id = ${s.agencyId} FOR UPDATE`;
    const previous = await tx.settlement.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (previous) {
      if (previous.agencyId !== s.agencyId || previous.branchId !== (s.branchId ?? null) || previous.partyId !== input.agentId || previous.recordedById !== context.userId || cents(previous.amount) !== cents(input.payoutAmount) || previous.method !== input.method || (previous.reference ?? "") !== (input.reference?.trim() ?? "") || previous.commissionMode !== input.mode || previous.periodTimezone !== input.timezone || cents(previous.commissionValue ?? 0) !== cents(input.value) || previous.periodFrom?.getTime() !== dateBoundary(input.from, input.timezone).getTime() || previous.periodTo?.getTime() !== dateBoundary(input.to, input.timezone, true).getTime()) fail(409, "DUPLICATE_REQUEST", "Request key has already been used");
      return previous;
    }
    const agent = await tx.user.findFirst({ where: { id: input.agentId, agencyId: s.agencyId, ...(s.branchId ? { OR: [{ branchId: s.branchId }, { branchIds: { has: s.branchId } }] } : {}) }, select: { id: true } });
    if (!agent) fail(404, "NOT_FOUND", "Employee not found in scope");
    const bookings = await tx.booking.findMany({ where: bookingWhere(s, input), include: bookingInclude, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
    if (!bookings.length) fail(409, "NO_BOOKINGS", "No bookings are in this period");
    await tx.$queryRaw(Prisma.sql`SELECT id FROM "Booking" WHERE id IN (${Prisma.join(bookings.map((b) => b.id))}) ORDER BY id FOR UPDATE`);
    const currentBookings = await tx.booking.findMany({ where: { id: { in: bookings.map((b) => b.id) } }, include: bookingInclude, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
    const a = currentBookings.map(bookingAmounts);
    const base = a.reduce((sum, row) => sum + row.base, 0);
    const target = commissionTarget(base, input.mode, input.value);
    if (input.value < 0 || (input.mode === "PERCENTAGE" && input.value > 100) || target > base) fail(400, "INVALID_COMMISSION", "Commission must be between zero and eligible sales");
    const targets = allocate(target, a.map((row) => row.base));
    const before = a.reduce((sum, row) => sum + row.earned, 0);
    const [ledger, branchLedger] = await Promise.all([
      tx.financeLedger.aggregate({ where: { agencyId: s.agencyId, party: "AGENT", partyId: input.agentId }, _sum: { amount: true } }),
      tx.financeLedger.groupBy({ by: ["branchId"], where: { agencyId: s.agencyId, branchId: { in: [...new Set(currentBookings.map((b) => b.branchId))] }, party: "AGENT", partyId: input.agentId }, _sum: { amount: true } }),
    ]);
    const payout = cents(input.payoutAmount);
    if (payout === 0 && target === before) fail(400, "NO_CHANGE", "There is no commission adjustment or payout to record");
    const branchBalances = new Map(branchLedger.filter((row) => row.branchId).map((row) => [row.branchId!, cents(row._sum.amount ?? 0)]));
    let payouts: number[];
    try {
      payouts = payoutPlan(currentBookings.map((b, i) => ({ branchId: b.branchId, target: targets[i]!, earned: a[i]!.earned, paid: a[i]!.paid })), cents(ledger._sum.amount ?? 0), branchBalances, payout).perBooking;
    } catch { fail(409, "SETTLEMENT_LIMIT", "Payout exceeds the available commission; refresh the preview"); }
    const settlement = await tx.settlement.create({ data: { agencyId: s.agencyId, branchId: s.branchId ?? null, party: "AGENT", partyId: input.agentId, amount: input.payoutAmount, method: input.method, reference: input.reference?.trim() || null, recordedById: context.userId, periodFrom: dateBoundary(input.from, input.timezone), periodTo: dateBoundary(input.to, input.timezone, true), periodTimezone: input.timezone, commissionMode: input.mode, commissionValue: input.value, eligibleBase: money(base), targetCommission: money(target), idempotencyKey: input.idempotencyKey } });
    for (let i = 0; i < currentBookings.length; i++) {
      const b = currentBookings[i]!, old = a[i]!, next = targets[i]!;
      const delta = next - old.earned;
      if (delta) {
        const total = cents(b.totalAmount), fee = cents(b.cancellation?.feeAmount ?? 0);
        const survival = b.status === "CANCELLED" ? (total ? fee / total : 0) : 1;
        const gross = survival ? Math.round(next / survival) : 0;
        const reversed = gross - next;
        await tx.agentCommission.upsert({ where: { bookingId: b.id }, create: { bookingId: b.id, agencyId: s.agencyId, agentId: input.agentId, amount: money(gross), reversedAmount: money(reversed) }, update: { amount: money(gross), reversedAmount: money(reversed) } });
        await tx.booking.update({ where: { id: b.id }, data: { commissionAmount: money(gross) } });
        await tx.financeLedger.createMany({ data: [
          { agencyId: s.agencyId, branchId: b.branchId, bookingId: b.id, settlementId: settlement.id, type: "COMMISSION_ADJUSTMENT", party: "AGENT", partyId: input.agentId, amount: money(delta), description: `Commission adjusted for booking ${b.pnr}` },
          { agencyId: s.agencyId, branchId: b.branchId, bookingId: b.id, settlementId: settlement.id, type: "OPERATOR_PAYABLE", party: "OPERATOR", partyId: s.agencyId, amount: money(-delta), description: `Operator payable adjusted for booking ${b.pnr}` },
        ] });
      }
      await tx.commissionSettlementBooking.create({ data: { settlementId: settlement.id, bookingId: b.id, entitlementBefore: money(old.earned), entitlementAfter: money(next), paidAmount: money(payouts[i]!) } });
    }
    if (payout > 0) {
      const byBranch = new Map<string, number>();
      currentBookings.forEach((b, i) => byBranch.set(b.branchId, (byBranch.get(b.branchId) ?? 0) + payouts[i]!));
      await tx.financeLedger.createMany({ data: [...byBranch].filter(([, amount]) => amount > 0).map(([branchId, amount]) => ({ agencyId: s.agencyId, branchId, settlementId: settlement.id, type: "SETTLEMENT" as const, party: "AGENT" as const, partyId: input.agentId, amount: money(-amount), description: `Commission settlement for ${input.from} to ${input.to}` })) });
    }
    const auditByBranch = new Map<string, { bookingIds: string[]; target: number; before: number; payout: number }>();
    currentBookings.forEach((b, i) => {
      const item = auditByBranch.get(b.branchId) ?? { bookingIds: [], target: 0, before: 0, payout: 0 };
      item.bookingIds.push(b.id);
      item.target += targets[i]!;
      item.before += a[i]!.earned;
      item.payout += payouts[i]!;
      auditByBranch.set(b.branchId, item);
    });
    for (const [branchId, item] of auditByBranch) {
      await tx.auditLog.create({ data: { agencyId: s.agencyId, branchId, actorId: context.userId, action: "COMMISSION_SETTLEMENT_POSTED", entityType: "Settlement", entityId: settlement.id, details: { agentId: input.agentId, from: input.from, to: input.to, target: money(item.target), adjustment: money(item.target - item.before), payout: money(item.payout), bookingIds: item.bookingIds } } });
    }
    if (auditByBranch.size > 1) await tx.auditLog.create({ data: { agencyId: s.agencyId, actorId: context.userId, action: "COMMISSION_SETTLEMENT_POSTED", entityType: "Settlement", entityId: settlement.id, details: { agentId: input.agentId, from: input.from, to: input.to, target: money(target), adjustment: money(target - before), payout: input.payoutAmount, branchCount: auditByBranch.size } } });
    return settlement;
  });
}

export async function history(context: AuthContext, filters: Filters) {
  const s = scope(context, filters);
  const visibleBranches = s.branchId ? [s.branchId] : s.branchIds;
  const where = { agencyId: s.agencyId, party: "AGENT" as const, ...(visibleBranches ? { OR: [{ branchId: { in: visibleBranches } }, { commissionBookings: { some: { booking: { branchId: { in: visibleBranches } } } } }] } : {}), ...(s.agentId ? { partyId: s.agentId } : {}), ...(filters.from || filters.to ? { settledAt: period(filters.from, filters.to, filters.timezone) } : {}) };
  const page = Math.max(1, filters.page ?? 1), limit = Math.min(100, Math.max(1, filters.limit ?? 20));
  const [total, rows] = await Promise.all([prisma.settlement.count({ where }), prisma.settlement.findMany({ where, include: { commissionBookings: { include: { booking: { select: { pnr: true, branchId: true } } } }, ledgerEntries: { select: { id: true, type: true, amount: true, branchId: true, party: true } } }, orderBy: [{ settledAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit })]);
  const [people, auditRows] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: [...new Set(rows.flatMap((r) => [r.partyId, r.recordedById]))] } }, select: { id: true, firstName: true, lastName: true } }),
    prisma.auditLog.findMany({ where: { agencyId: s.agencyId, entityType: "Settlement", entityId: { in: rows.map((r) => r.id) }, action: { in: ["COMMISSION_SETTLEMENT_POSTED", "SETTLEMENT_POSTED"] }, ...(visibleBranches ? { branchId: { in: visibleBranches } } : {}) }, select: { id: true, entityId: true, action: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
  ]);
  const labels = new Map(people.map((p) => [p.id, `${p.firstName} ${p.lastName}`.trim()]));
  const auditBySettlement = new Map(auditRows.filter((row) => row.entityId).map((row) => [row.entityId!, { id: row.id, action: row.action, createdAt: row.createdAt }]));
  return { rows: rows.map((r) => {
    const bookings = r.commissionBookings.filter((b) => !visibleBranches || visibleBranches.includes(b.booking.branchId));
    const mixedBranch = Boolean(visibleBranches && r.commissionBookings.length > bookings.length);
    return { id: r.id, agentId: r.partyId, agentName: labels.get(r.partyId) ?? "Employee", recordedBy: labels.get(r.recordedById) ?? "Admin", settledAt: r.settledAt, amount: visibleBranches && r.periodFrom ? bookings.reduce((sum, b) => sum + Number(b.paidAmount), 0) : Number(r.amount), method: r.method, reference: r.reference, periodFrom: r.periodFrom ? calendarDate(r.periodFrom, r.periodTimezone ?? "Asia/Kolkata") : null, periodTo: r.periodTo ? calendarDate(new Date(r.periodTo.getTime() - 1), r.periodTimezone ?? "Asia/Kolkata") : null, commissionMode: r.commissionMode, commissionValue: r.commissionValue, eligibleBase: mixedBranch ? null : r.eligibleBase, targetCommission: visibleBranches && r.periodFrom ? bookings.reduce((sum, b) => sum + Number(b.entitlementAfter), 0) : r.targetCommission, legacy: !r.periodFrom, mixedBranch, audit: auditBySettlement.get(r.id) ?? null, bookings: bookings.map((b) => ({ id: b.bookingId, pnr: b.booking.pnr, branchId: b.booking.branchId, before: Number(b.entitlementBefore), after: Number(b.entitlementAfter), paid: Number(b.paidAmount) })), ledgerEntries: r.ledgerEntries.filter((entry) => entry.party === "AGENT" && (!visibleBranches || (entry.branchId && visibleBranches.includes(entry.branchId)))).map((entry) => ({ id: entry.id, type: entry.type, amount: Number(entry.amount) })) };
  }), meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}
