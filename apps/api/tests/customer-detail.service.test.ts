import { expect, mock, test } from "bun:test";

const created: Record<string, unknown>[] = [];
const audit: Record<string, unknown>[] = [];
let bookingFilter: Record<string, unknown> | undefined;
const booking = {
  agencyId: "agency-a", branchId: "branch-a", bookedById: "staff-a", pnr: "PNR123",
  status: "CONFIRMED", createdAt: new Date("2026-11-01T00:00:00Z"),
  passengers: [{ firstName: "Arbaz", lastName: "Vahora", phone: "+919198", email: null }],
  trip: { route: { source: "Anand", destination: "Goa" } },
};
const db: any = {
  $queryRaw: async () => [],
  customer: {
    findFirst: async ({ where }: any) => created.find((row) => row.phone === where.phone && row.deletedAt) ?? null,
    create: async ({ data }: any) => { const row = { id: "deleted-profile", ...data }; created.push(row); return row; },
  },
  booking: {
    findFirst: async () => booking,
    count: async () => 2,
    findMany: async ({ where }: any) => { bookingFilter = where; return [{ ...booking, id: "booking-a", currency: "INR", totalAmount: 12000,
      trip: { id: "trip-a", tripCode: "TRP-A", type: "TOUR", travelDate: new Date("2026-11-20T00:00:00Z"), route: booking.trip.route } }]; },
  },
  user: { findMany: async () => [{ id: "staff-a", firstName: "Sam", lastName: "Agent" }] },
  branch: { findMany: async () => [{ id: "branch-a", name: "Anand branch" }] },
  auditLog: { create: async ({ data }: any) => { audit.push(data); return data; } },
  $transaction: async (callback: any) => callback(db),
};
mock.module("../src/config/prisma.js", () => ({ prisma: db }));
mock.module("../src/services/activity-notifications.service.js", () => ({ notifyAgencyActivity: async () => {} }));
const { getCustomer, getCustomerBookings, getCustomerStats, deleteCustomer } = await import("../src/services/customer.service.js");
const context: any = { agencyId: "agency-a", branchId: "branch-a", role: "BRANCH_ADMIN", roleScope: "BRANCH", userId: "staff-a", permissions: ["booking:read", "booking:create"] };

test("passenger-only customer detail resolves and soft delete preserves bookings", async () => {
  const id = "+919198:Arbaz:Vahora";
  const customer = await getCustomer(context, encodeURIComponent(id));
  expect(customer.id).toBe(id);
  expect(customer.bookings).toBe(2);
  expect(customer.latestBooking?.pnr).toBe("PNR123");
  const bookings = await getCustomerBookings(context, id, { page: 1, limit: 10, status: "CONFIRMED", type: "TOUR" });
  expect(bookings.data[0]?.branchName).toBe("Anand branch");
  expect(bookingFilter).toMatchObject({ agencyId: "agency-a", branchId: "branch-a", status: "CONFIRMED", trip: { type: "TOUR" } });
  const stats = await getCustomerStats(context, id);
  expect(stats).toMatchObject({ totalBookings: 1, status: { confirmed: 1, cancelled: 0 }, type: { tour: 1, transport: 0 } });
  await deleteCustomer(context, id);
  expect(created[0]).toMatchObject({ firstName: "Arbaz", deletedAt: expect.any(Date) });
  expect(audit[0]).toMatchObject({ action: "CUSTOMER_DELETED", actorId: "staff-a" });
  await expect(getCustomer(context, id)).rejects.toThrow("Customer not found");
});
