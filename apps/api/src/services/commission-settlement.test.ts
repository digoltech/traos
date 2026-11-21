import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { AuthContext } from "../types/auth.js";

const state = {
  existing: false,
  earned: 10,
  payouts: [] as Record<string, unknown>[],
  ledger: [] as Record<string, unknown>[],
  audits: [] as Record<string, unknown>[],
  commissionUpdates: [] as Record<string, unknown>[],
};
const booking = () => ({ id: "booking-1", pnr: "PNR-1", agencyId: "agency-1", branchId: "branch-1", bookedById: "employee-1", createdAt: new Date("2026-11-10T12:00:00Z"), status: "CONFIRMED", totalAmount: 100, taxAmount: 0, cancellation: null, commission: { amount: state.earned, reversedAmount: 0 }, commissionSettlements: [], refunds: [], payments: [] });
const tx = {
  $queryRaw: async () => [],
  settlement: {
    findUnique: async () => state.existing ? { id: "settlement-1", agencyId: "agency-1", branchId: "branch-1", partyId: "employee-1", recordedById: "admin-1", amount: 5, method: "BANK_TRANSFER", reference: null, commissionMode: "AMOUNT", commissionValue: 10, periodTimezone: "Asia/Kolkata", periodFrom: new Date("2026-11-01T00:00:00+05:30"), periodTo: new Date("2026-12-01T00:00:00+05:30") } : null,
    create: async ({ data }: { data: Record<string, unknown> }) => ({ id: "settlement-1", ...data }),
  },
  user: { findFirst: async () => ({ id: "employee-1" }) },
  booking: { findMany: async () => [booking()], update: async () => ({}) },
  financeLedger: {
    aggregate: async () => ({ _sum: { amount: state.earned } }),
    groupBy: async () => [{ branchId: "branch-1", _sum: { amount: state.earned } }],
    createMany: async ({ data }: { data: Record<string, unknown>[] }) => { state.ledger.push(...data); },
  },
  agentCommission: { upsert: async ({ data }: { data: Record<string, unknown> }) => { state.commissionUpdates.push(data); } },
  commissionSettlementBooking: { create: async ({ data }: { data: Record<string, unknown> }) => { state.payouts.push(data); } },
  auditLog: { create: async ({ data }: { data: Record<string, unknown> }) => { state.audits.push(data); } },
};
mock.module("../config/prisma.js", () => ({ prisma: { $transaction: async (action: (client: typeof tx) => Promise<unknown>) => action(tx) } }));
const { settle } = await import("./commission.service.js");

const context: AuthContext = { userId: "admin-1", email: "", firstName: "", lastName: "", role: "AGENCY_ADMIN", roleScope: "AGENCY", agencyId: "agency-1", branchId: "branch-1", permissions: ["finance:settlement"] };
const input = { branchId: "branch-1", agentId: "employee-1", from: "2026-11-01", to: "2026-11-30", timezone: "Asia/Kolkata", mode: "AMOUNT" as const, value: 10, payoutAmount: 5, method: "BANK_TRANSFER" as const, idempotencyKey: "request-1" };

beforeEach(() => { state.existing = false; state.earned = 10; state.payouts = []; state.ledger = []; state.audits = []; state.commissionUpdates = []; });

describe("commission settlement transaction", () => {
  test("records a partial payout, booking allocation, branch ledger voucher and audit event", async () => {
    const result = await settle(context, input);
    expect(result.id).toBe("settlement-1");
    expect(state.payouts).toHaveLength(1);
    expect(state.payouts[0]).toMatchObject({ settlementId: "settlement-1", bookingId: "booking-1", paidAmount: 5 });
    expect(state.ledger).toContainEqual(expect.objectContaining({ type: "SETTLEMENT", settlementId: "settlement-1", branchId: "branch-1", amount: -5 }));
    expect(state.audits).toContainEqual(expect.objectContaining({ action: "COMMISSION_SETTLEMENT_POSTED", entityId: "settlement-1", branchId: "branch-1" }));
  });

  test("retries with the same key without writing another payout", async () => {
    state.existing = true;
    await settle(context, input);
    expect(state.payouts).toHaveLength(0);
    expect(state.ledger).toHaveLength(0);
    expect(state.audits).toHaveLength(0);
  });

  test("adjusts earned commission and operator payable in the same transaction", async () => {
    await settle(context, { ...input, value: 12 });
    expect(state.commissionUpdates).toHaveLength(1);
    expect(state.ledger).toContainEqual(expect.objectContaining({ type: "COMMISSION_ADJUSTMENT", settlementId: "settlement-1", amount: 2 }));
    expect(state.ledger).toContainEqual(expect.objectContaining({ type: "OPERATOR_PAYABLE", settlementId: "settlement-1", amount: -2 }));
    expect(state.audits[0]?.details).toMatchObject({ target: 12, adjustment: 2, payout: 5 });
  });

  test("rejects overpayment and employee settlement without creating records", async () => {
    await expect(settle(context, { ...input, payoutAmount: 50 })).rejects.toMatchObject({ code: "SETTLEMENT_LIMIT" });
    await expect(settle({ ...context, role: "AGENT", userId: "employee-1" }, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(state.payouts).toHaveLength(0);
    expect(state.ledger).toHaveLength(0);
    expect(state.audits).toHaveLength(0);
  });

  test("logs a zero-value commission adjustment without a payout voucher", async () => {
    await settle(context, { ...input, value: 12, payoutAmount: 0 });
    expect(state.payouts[0]).toMatchObject({ paidAmount: 0 });
    expect(state.ledger.some((entry) => entry.type === "SETTLEMENT")).toBe(false);
    expect(state.ledger.some((entry) => entry.type === "COMMISSION_ADJUSTMENT")).toBe(true);
    expect(state.audits).toHaveLength(1);
  });
});
