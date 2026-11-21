import { expect, mock, test } from "bun:test";

const booking = {
  pnr: "PNR-123",
  branchId: "branch-a",
  totalAmount: 1200,
  currency: "INR",
  status: "CANCELLED",
  createdAt: new Date("2026-11-18T10:00:00Z"),
  bookedById: "booker",
  trip: { id: "trip-a", tripCode: "TRP-01", type: "TRANSPORT", travelDate: new Date("2026-11-20T00:00:00Z"), departureTime: null, route: { name: "Route", source: "Anand", destination: "Goa" } },
  passengers: [{ id: "passenger-a", firstName: "Rahil", lastName: "Vahora", age: 30, gender: "MALE", phone: "1234567890", email: null, seatName: "A1" }],
  cancellationRequest: { reason: "Plans changed", status: "APPROVED", requestedBy: "requester", reviewedBy: "reviewer", reviewNote: "Approved", createdAt: new Date("2026-11-18T11:00:00Z"), reviewedAt: new Date("2026-11-18T12:00:00Z") },
  cancellation: { reason: "Plans changed", feeAmount: 100, eligibleRefund: 1100, cancelledAt: new Date("2026-11-18T12:00:00Z") },
};

mock.module("../src/config/prisma.js", () => ({ prisma: {
  bookingCancellation: { findMany: async () => [{ bookingId: "booking-a", cancelledById: "reviewer", cancelledAt: new Date("2026-11-18T12:00:00Z"), feeAmount: 100, eligibleRefund: 1100, reason: "Plans changed", booking }] },
  refundRecord: { findMany: async () => [{ id: "refund-a", bookingId: "booking-a", recordedById: "refunder", refundedAt: new Date("2026-11-18T12:05:00Z"), amount: 1100, method: "UPI", reference: "REF-01", booking }] },
  user: { findMany: async () => [
    { id: "booker", firstName: "Booking", lastName: "Agent" },
    { id: "requester", firstName: "Request", lastName: "Agent" },
    { id: "reviewer", firstName: "Review", lastName: "Admin" },
    { id: "refunder", firstName: "Refund", lastName: "Admin" },
  ] },
  branch: { findMany: async () => [{ id: "branch-a", name: "Ahmedabad" }] },
} }));

const { getCancellationActivity } = await import("../src/services/finance.service.js");

test("cancellation and refund activity include booking, trip, customer and actor details", async () => {
  const rows = await getCancellationActivity({ role: "AGENCY_ADMIN", agencyId: "agency-a", userId: "reviewer" } as never);
  expect(rows).toHaveLength(2);
  expect(rows.find((row) => row.type === "CANCELLATION")).toMatchObject({
    pnr: "PNR-123", branchName: "Ahmedabad", recordedByName: "Review Admin", requestedByName: "Request Agent", bookedByName: "Booking Agent",
    trip: { tripCode: "TRP-01" }, passengers: [{ firstName: "Rahil" }],
  });
  expect(rows.find((row) => row.type === "REFUND")).toMatchObject({
    recordedByName: "Refund Admin", amount: 1100, method: "UPI", reason: "Plans changed", cancellation: { feeAmount: 100 },
  });
});
