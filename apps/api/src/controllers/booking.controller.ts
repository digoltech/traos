import type { Request, Response } from "express";
import { z } from "zod";
import * as service from "../services/booking.service.js";
import * as tours from "../services/tour-booking.service.js";
import {
  listCustomers,
  createCustomer,
  getCustomer,
  updateCustomer,
  deleteCustomer,
  getCustomerBookings,
  getCustomerStats,
} from "../services/customer.service.js";
import { sendError } from "../utils/api-response.js";

async function run(
  response: Response,
  action: () => Promise<unknown>,
  status = 200,
) {
  try {
    return response
      .status(status)
      .json({ success: true, data: await action() });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Request inputs are invalid",
      );
    const item = error as { statusCode?: number; code?: string };
    return sendError(
      response,
      item.statusCode ?? 500,
      item.code ?? "INTERNAL_SERVER_ERROR",
      error instanceof Error ? error.message : "Request failed",
    );
  }
}
const id = z.string().min(1);
export const addCustomer = (r: Request, s: Response) =>
  run(s, () => createCustomer(r.auth!, r.body), 201);
export const customer = (r: Request, s: Response) =>
  run(s, () => getCustomer(r.auth!, id.parse(r.params.id)));
export const editCustomer = (r: Request, s: Response) =>
  run(s, () => updateCustomer(r.auth!, id.parse(r.params.id), r.body));
export const removeCustomer = (r: Request, s: Response) =>
  run(s, () => deleteCustomer(r.auth!, id.parse(r.params.id)));
export const customerBookings = (r: Request, s: Response) =>
  run(s, () => getCustomerBookings(r.auth!, id.parse(r.params.id), z.object({
    page: z.coerce.number().int().positive().default(1), limit: z.coerce.number().int().min(1).max(50).default(20),
    search: z.string().optional(), status: z.enum(["CONFIRMED", "CANCELLED"]).optional(),
    type: z.enum(["TRANSPORT", "TOUR"]).optional(), date: z.iso.date().optional(),
  }).parse(r.query)));
export const customerStats = (r: Request, s: Response) =>
  run(s, () => getCustomerStats(r.auth!, id.parse(r.params.id)));
export const customers = (r: Request, s: Response) =>
  run(s, () =>
    listCustomers(
      r.auth!,
      z
        .object({
          search: z.string().optional(),
          sortBy: z
            .enum([
              "name",
              "phone",
              "email",
              "bookings",
              "latest",
              "leadSource",
            ])
            .optional(),
          sortDirection: z.enum(["asc", "desc"]).optional(),
          page: z.coerce.number().int().positive().optional(),
          limit: z.coerce.number().int().positive().optional(),
          branch: z.string().optional(),
          employee: z.string().optional(),
        })
        .parse(r.query),
    ),
  );
export const searchTrips = (r: Request, s: Response) =>
  run(s, () =>
    service.searchTrips(
      r.auth!,
      z
        .object({
          source: z.string().optional(),
          destination: z.string().optional(),
          date: z.iso.date().optional(),
          type: z.enum(["TRANSPORT", "TOUR"]).optional(),
        })
        .parse(r.query),
    ),
  );
export const availability = (r: Request, s: Response) =>
  run(s, () => service.tripAvailability(r.auth!, id.parse(r.params.tripId)));
export const tourAvailability = (r: Request, s: Response) =>
  run(s, () => tours.availability(r.auth!, id.parse(r.params.tripId)));
export const tourHold = (r: Request, s: Response) =>
  run(
    s,
    () =>
      tours.hold(
        r.auth!,
        z
          .object({
            tripId: id,
            quantity: z.number().int().positive(),
            holdToken: z.string().uuid().optional(),
          })
          .parse(r.body),
      ),
    201,
  );
export const releaseTourHold = (r: Request, s: Response) =>
  run(s, () => tours.release(r.auth!, id.parse(r.params.token)));
export const hold = (r: Request, s: Response) =>
  run(
    s,
    () =>
      service.holdSeats(
        r.auth!,
        z
          .object({
            tripId: id,
            seats: z.array(z.string().min(1)).min(1),
            holdToken: z.string().uuid().optional(),
          })
          .parse(r.body),
      ),
    201,
  );
export const release = (r: Request, s: Response) =>
  run(s, () => service.releaseHold(r.auth!, id.parse(r.params.token)));
const passengerInputSchema = z.object({
  seatName: z.string().min(1),
  firstName: z.string().trim().max(100).optional().default("Passenger"),
  lastName: z.string().trim().max(100).optional().default("Guest"),
  age: z.number().int().min(0).max(120).optional().default(28),
  gender: z.enum(["Female", "Male", "Other"]).optional().default("Other"),
  phone: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine((value) => {
      if (!value) return true;
      const digits = value.replace(/\D/g, "");
      return digits.length >= 7 && digits.length <= 15;
    }, "Enter a valid phone number"),
  email: z.string().email().optional().or(z.literal("")),
  documentType: z.string().optional(),
  documentReference: z.string().optional(),
});

const bookingPayload = z.object({
  tripId: id,
  holdToken: z.string().uuid(),
  idempotencyKey: z.string().uuid(),
  boardingStopId: id,
  dropOffStopId: id,
  discountType: z.enum(["FIXED", "PERCENTAGE"]).optional(),
  discountValue: z.number().min(0).optional(),
  applyGst: z.boolean().optional(),
  initialPayment: z
    .object({
      mode: z.enum(["FULL", "PARTIAL"]),
      amount: z.number().positive().optional(),
      method: z.enum(["CASH", "BANK_TRANSFER", "CARD", "UPI", "OTHER"]),
      reference: z.string().trim().max(200).optional(),
    })
    .optional(),
  passengers: z.array(passengerInputSchema).min(1),
});
const tourBookingPayload = bookingPayload
  .omit({ boardingStopId: true, dropOffStopId: true })
  .extend({
    applyGst: z.boolean().optional().default(false),
    categoryPriceId: id.optional(),
    passengers: passengerInputSchema
      .omit({ seatName: true })
      .extend({ categoryPriceId: id.optional() })
      .array()
      .min(1),
  });
export const confirmTour = (r: Request, s: Response) =>
  run(s, () => tours.confirm(r.auth!, tourBookingPayload.parse(r.body)), 201);
export const confirm = (r: Request, s: Response) =>
  run(
    s,
    () => service.confirmBooking(r.auth!, bookingPayload.parse(r.body)),
    201,
  );
export const byPnr = (r: Request, s: Response) =>
  run(s, () => service.getBookingByPnr(r.auth!, id.parse(r.params.pnr)));
export const list = (r: Request, s: Response) =>
  run(s, () =>
    service.listBookings(
      r.auth!,
      z
        .object({
          page: z.coerce.number().int().min(1).default(1),
          limit: z.coerce.number().int().min(1).max(100).default(20),
          pnr: z.string().optional(),
          search: z.string().trim().max(200).optional(),
          tripCode: z.string().optional(),
          tripId: z.string().min(1).optional(),
          date: z.string().optional(),
          status: z.enum(["CONFIRMED", "CANCELLED", "PAST", "DELAYED"]).optional(),
          type: z.enum(["TRANSPORT", "TOUR"]).optional(),
          sortBy: z
            .enum(["createdAt", "pnr", "totalAmount", "status", "travelDate"])
            .optional(),
          sortOrder: z.enum(["asc", "desc"]).optional(),
          branchId: z.string().optional(),
          employee: z.string().optional(),
        })
        .parse(r.query),
    ),
  );
export const summary = (r: Request, s: Response) =>
  run(s, () => service.getBookingDashboardSummary(r.auth!));
export const getLayout = (r: Request, s: Response) =>
  run(s, () => service.getSeatLayout(r.auth!, id.parse(r.params.id)));
export const saveLayout = (r: Request, s: Response) =>
  run(s, () =>
    service.saveSeatLayout(
      r.auth!,
      id.parse(r.params.id),
      z
        .object({
          rows: z.number().int().min(1).max(26),
          columns: z.number().int().min(1).max(8),
          disabledSeats: z.array(z.string()),
          mapData: z.object({
            leftSeats: z.number().int().min(1).max(7).optional(),
            berths: z.array(z.enum(["LOWER", "UPPER"])).max(2).optional(),
            items: z.array(z.object({ id: z.string().max(100), type: z.string().min(1).max(60), deck: z.enum(["LOWER", "UPPER"]), row: z.number().int().min(1).max(125), side: z.enum(["LEFT", "AISLE", "RIGHT"]) })).max(100).optional(),
          }).optional(),
          seatDetails: z
            .record(
              z.string(),
              z.object({ type: z.string(), restriction: z.string() }),
            )
            .optional(),
        })
        .parse(r.body),
    ),
  );
export const getDiscountCap = (r: Request, s: Response) =>
  run(s, () => service.getDiscountCap(r.auth!));
export const updateDiscountCap = (r: Request, s: Response) =>
  run(s, () =>
    service.updateDiscountCap(
      r.auth!,
      z
        .object({
          type: z.enum(["FIXED", "PERCENTAGE"]),
          value: z.number().min(0).max(100000),
          enabled: z.boolean(),
        })
        .refine((input) => input.type !== "PERCENTAGE" || input.value <= 100, {
          message: "Percentage discount cap cannot exceed 100",
        })
        .refine((input) => !input.enabled || input.value > 0, {
          message: "An enabled discount policy must have a limit above zero",
        })
        .parse(r.body),
    ),
  );
