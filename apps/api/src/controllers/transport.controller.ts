import type { Request, Response } from "express";
import { z } from "zod";
import { TripStatus } from "@prisma/client";
import * as service from "../services/transport.service.js";
import {
  previewTransportDeletion,
  deleteTransportRecord,
  restoreTransportRecord,
  buildDeletionPlan,
} from "../services/transport-deletion.service.js";
import { sendError } from "../utils/api-response.js";
import { saveBusImage } from "../services/bus-assets.service.js";

type Controller = (request: Request, response: Response) => Promise<unknown>;
const id = z.string().min(1);
const operatorPhone = z.string().trim().min(7).max(30)
  .regex(/^[+()\d\s.-]+$/)
  .refine((value) => value.replace(/\D/g, "").length >= 7, "Enter a valid phone number");
const optionalOperatorPhone = z.string().trim().max(30)
  .refine((value) => !value || (/^[+()\d\s.-]+$/.test(value) && value.replace(/\D/g, "").length >= 7), "Enter a valid phone number");
const operatorWebsite = z.string().trim().max(200)
  .refine((value) => !value || /^https?:\/\//i.test(value), "Website must start with http:// or https://");
const deletionResource = z.enum([
  "buses",
  "drivers",
  "routes",
  "stops",
  "trips",
  "operators",
]);
async function deleteViaLegacyRoute(request: Request, resource: z.infer<typeof deletionResource>) {
  const recordId = id.parse(param(request.params.id));
  const plan = await buildDeletionPlan(request.auth!, resource, recordId);
  return deleteTransportRecord(request.auth!, resource, recordId, { version: plan.preview.version, acknowledged: true });
}
export const previewDeletionController: Controller = async (
  request,
  response,
) => {
  try {
    return response.json({
      success: true,
      data: await previewTransportDeletion(
        request.auth!,
        deletionResource.parse(param(request.params.resource)),
        id.parse(param(request.params.id)),
      ),
    });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Invalid deletion request",
      );
    return errors(response, error);
  }
};
export const permanentDeletionController: Controller = async (
  request,
  response,
) => {
  try {
    const confirmation = z
      .object({
        version: z.string().regex(/^[a-f0-9]{64}$/),
        acknowledged: z.literal(true),
      })
      .parse(request.body);
    return response.json({
      success: true,
      data: await deleteTransportRecord(
        request.auth!,
        deletionResource.parse(param(request.params.resource)),
        id.parse(param(request.params.id)),
        confirmation,
      ),
    });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(
        response,
        400,
        "CONFIRMATION_REQUIRED",
        "Review and confirm the deletion before continuing",
      );
    return errors(response, error);
  }
};
export const restoreTransportController: Controller = async (request, response) => {
  try {
    return response.json({ success: true, data: await restoreTransportRecord(
      request.auth!, deletionResource.parse(param(request.params.resource)), id.parse(param(request.params.id)),
    ) });
  } catch (error) {
    if (error instanceof z.ZodError) return sendError(response, 400, "INVALID_REQUEST", "Invalid restore request");
    return errors(response, error);
  }
};
const list = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().optional(),
  status: z.string().optional(),
  visibility: z.enum(["active", "deleted", "all"]).default("active"),
  branchId: z.string().optional(),
  agencyId: z.string().optional(),
  operatorId: z.string().optional(),
  busType: z.string().optional(),
  climate: z.enum(["AC", "NON_AC"]).optional(),
  routeId: z.string().optional(),
  busId: z.string().optional(),
  driverId: z.string().optional(),
  travelDate: z.string().optional(),
  departureAfter: z.string().datetime().optional(),
  type: z.enum(["TRANSPORT", "TOUR"]).optional(),
  employee: z.string().optional(),
});
const agency = z.string().min(1).optional();
const status = z.enum(["ACTIVE", "INACTIVE"]).optional();
function param(value: string | string[] | undefined) {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}
function errors(response: Response, error: unknown) {
  const item = error as { statusCode?: number; code?: string };
  return sendError(
    response,
    item.statusCode ?? 500,
    item.code ?? "INTERNAL_SERVER_ERROR",
    error instanceof Error ? error.message : "Request failed",
  );
}
function validationMessage(error: z.ZodError) {
  const issue = error.issues[0];
  if (!issue) return "Request inputs are invalid";
  const field = issue.path.join(".");
  return field ? `${field}: ${issue.message}` : issue.message;
}
function wrap(fn: (request: Request) => Promise<unknown>): Controller {
  return async (request, response) => {
    try {
      return response.json({ success: true, data: await fn(request) });
    } catch (error) {
      if (error instanceof z.ZodError)
        return sendError(
          response,
          400,
          "INVALID_REQUEST",
          validationMessage(error),
        );
      return errors(response, error);
    }
  };
}
function created(fn: (request: Request) => Promise<unknown>): Controller {
  return async (request, response) => {
    try {
      return response
        .status(201)
        .json({ success: true, data: await fn(request) });
    } catch (error) {
      if (error instanceof z.ZodError)
        return sendError(
          response,
          400,
          "INVALID_REQUEST",
          validationMessage(error),
        );
      return errors(response, error);
    }
  };
}

const busPayload = z.object({
  agencyId: agency,
  branchId: id,
  branchIds: z.array(id).min(1).optional(),
  registrationNumber: z.string().min(2).optional().nullable(),
  busNumber: z.string().min(1),
  operatorName: z.string().optional(),
  operatorId: z.string().min(1).nullable().optional(),
  busType: z.enum(["SEATER", "SLEEPER", "SEATER_SLEEPER"]),
  climate: z.enum(["AC", "NON_AC"]).optional(),
  totalSeats: z.coerce.number().int().min(0).max(1000),
  make: z.string().max(80).optional().nullable(),
  model: z.string().max(80).optional().nullable(),
  year: z.coerce.number().int().min(1950).max(2100).optional().nullable(),
  color: z.string().max(60).optional().nullable(),
  description: z.string().max(2000).optional().nullable(),
  amenities: z.array(z.string().max(60)).max(30).optional(),
  photos: z.array(z.string().url()).max(12).optional(),
});
export const listBusesController = wrap(async (r) => {
  const q = list.parse(r.query);
  return service.listBuses(r.auth!, q);
});
export const listOperatorsController = wrap(async (r) => {
  const q = list.parse(r.query);
  return service.listOperators(r.auth!, q);
});
export const getOperatorController = wrap(async (r) =>
  service.getOperator(r.auth!, id.parse(param(r.params.id))),
);
export const createOperatorController = created(async (r) =>
  service.createOperator(
    r.auth!,
    z.object({
      agencyId: agency,
      name: z.string().trim().min(1).max(160),
      contactPhone: operatorPhone,
      contactPerson: z.string().trim().max(120).optional(),
      alternatePhone: optionalOperatorPhone.optional(),
      email: z.email().optional().or(z.literal("")),
      address: z.string().trim().max(500).optional(),
      gstin: z.string().trim().max(15).optional(),
      pan: z.string().trim().toUpperCase().regex(/^(?:[A-Z]{5}\d{4}[A-Z])?$/).optional(),
      website: operatorWebsite.optional(),
      notes: z.string().trim().max(1000).optional(),
    }).parse(r.body),
  ),
);
export const updateOperatorController = wrap(async (r) =>
  service.updateOperator(
    r.auth!,
    id.parse(param(r.params.id)),
    z.object({
      name: z.string().trim().min(1).max(160),
      contactPhone: operatorPhone,
      contactPerson: z.string().trim().max(120),
      alternatePhone: optionalOperatorPhone,
      email: z.email().or(z.literal("")),
      address: z.string().trim().max(500),
      gstin: z.string().trim().max(15),
      pan: z.string().trim().toUpperCase().regex(/^(?:[A-Z]{5}\d{4}[A-Z])?$/),
      website: operatorWebsite,
      notes: z.string().trim().max(1000),
    }).partial().parse(r.body),
  ),
);
export const getBusController = wrap(async (r) =>
  service.getBus(r.auth!, id.parse(param(r.params.id))),
);
export const createBusController = created(async (r) =>
  service.createBus(r.auth!, busPayload.parse(r.body)),
);
export const uploadBusImageController: Controller = async (request, response) => {
  try {
    const url = await saveBusImage(request.get("content-type") ?? "", request.body);
    return response.status(201).json({ success: true, data: { url } });
  } catch (error) {
    return errors(response, error);
  }
};
export const updateBusController = wrap(async (r) =>
  service.updateBus(
    r.auth!,
    id.parse(param(r.params.id)),
    busPayload
      .partial()
      .omit({ agencyId: true })
      .extend({ status })
      .parse(r.body),
  ),
);
export const deleteBusController = wrap(async (r) =>
  deleteViaLegacyRoute(r, "buses"),
);

const driverPayload = z.object({
  agencyId: agency,
  operatorId: z.string().min(1).nullable().optional(),
  branchId: id,
  branchIds: z.array(id).min(1).optional(),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().min(5),
  email: z.string().email().optional().or(z.literal("")),
  licenseNumber: z.string().min(2),
  licenseExpiryDate: z.string().datetime().optional(),
});
export const listDriversController = wrap(async (r) => {
  const q = list.parse(r.query);
  return service.listDrivers(r.auth!, q);
});
export const getDriverController = wrap(async (r) =>
  service.getDriver(r.auth!, id.parse(param(r.params.id))),
);
export const createDriverController = created(async (r) =>
  service.createDriver(r.auth!, driverPayload.parse(r.body)),
);
export const updateDriverController = wrap(async (r) =>
  service.updateDriver(
    r.auth!,
    id.parse(param(r.params.id)),
    driverPayload
      .partial()
      .omit({ agencyId: true })
      .extend({ status })
      .parse(r.body),
  ),
);
export const deleteDriverController = wrap(async (r) =>
  deleteViaLegacyRoute(r, "drivers"),
);

const routePayload = z.object({
  agencyId: agency,
  type: z.enum(["TRANSPORT", "TOUR"]).optional(),
  name: z.string().min(2),
  code: z.string().min(1),
  source: z.string().min(1),
  destination: z.string().default(""),
  description: z.string().optional(),
  stops: z.array(z.object({
    name: z.string().trim().min(1),
    category: z.enum(["STOP", "HOTEL", "REST_STOP"]).default("STOP"),
    pointType: z.enum(["BOARDING", "DROP_OFF", "BOTH"]).optional(),
    timeOffset: z.coerce.number().int().min(0).nullish(),
    city: z.string().trim().min(1),
    estimatedMinutesFromOrigin: z.coerce.number().int().min(0).nullish(),
    estimatedMinutesToDestination: z.coerce.number().int().min(0).nullish(),
  })).max(100).optional(),
});
export const listRoutesController = wrap(async (r) => {
  const q = list.parse(r.query);
  return service.listRoutes(r.auth!, q);
});
export const getRouteController = wrap(async (r) =>
  service.getRoute(r.auth!, id.parse(param(r.params.id))),
);
export const ensureRouteEndpointStopsController = wrap(async (r) =>
  service.ensureRouteEndpointStops(r.auth!, id.parse(param(r.params.id))),
);
export const createRouteController = created(async (r) =>
  service.createRoute(r.auth!, routePayload.parse(r.body)),
);
export const updateRouteController = wrap(async (r) =>
  service.updateRoute(
    r.auth!,
    id.parse(param(r.params.id)),
    routePayload
      .partial()
      .omit({ agencyId: true, stops: true })
      .extend({ status })
      .parse(r.body),
  ),
);
export const deleteRouteController = wrap(async (r) =>
  deleteViaLegacyRoute(r, "routes"),
);

const stopPayload = z.object({
  name: z.string().trim().min(1),
  category: z.enum(["STOP", "HOTEL", "REST_STOP"]).default("STOP"),
  pointType: z.enum(["BOARDING", "DROP_OFF", "BOTH"]).optional(),
  timeOffset: z.coerce.number().int().min(0).nullish(),
  address: z.string().optional(),
  city: z.string().trim().min(1),
  sequence: z.coerce.number().int().min(1).optional(),
  estimatedMinutesFromOrigin: z.coerce.number().int().min(0).nullish(),
  estimatedMinutesToDestination: z.coerce.number().int().min(0).nullish(),
});
export const reorderStopsController = wrap(async (r) =>
  service.reorderStops(
    r.auth!,
    id.parse(param(r.params.routeId)),
    z.object({ stopIds: z.array(id).max(1000) }).parse(r.body).stopIds,
  ),
);
export const listStopsController = wrap(async (r) =>
  service.listStops(r.auth!, id.parse(param(r.params.routeId)), z.enum(["active", "deleted", "all"]).default("active").parse(r.query.visibility)),
);
export const getStopController = wrap(async (r) =>
  service.getStop(r.auth!, id.parse(param(r.params.id))),
);
export const createStopController = created(async (r) =>
  service.createStop(
    r.auth!,
    id.parse(param(r.params.routeId)),
    stopPayload.parse(r.body),
  ),
);
export const updateStopController = wrap(async (r) =>
  service.updateStop(
    r.auth!,
    id.parse(param(r.params.id)),
    stopPayload.partial().omit({ pointType: true, timeOffset: true }).extend({ status }).parse(r.body),
  ),
);
export const deleteStopController = wrap(async (r) =>
  deleteViaLegacyRoute(r, "stops"),
);
const pointPayload = z.object({
  pointType: z.enum(["BOARDING", "DROP_OFF", "BOTH"]),
  timeOffset: z.coerce.number().int().min(0).nullish(),
  status,
});
export const upsertPointController = wrap(async (r) =>
  service.upsertPoint(
    r.auth!,
    id.parse(param(r.params.stopId)),
    pointPayload.parse(r.body),
  ),
);

const tripPayload = z.object({
  seriesId: z.string().uuid().nullish(),
  agencyId: agency,
  branchId: id,
  branchIds: z.array(id).min(1).optional(),
  routeId: id.optional(),
  newRoute: routePayload
    .omit({ agencyId: true })
    .extend({
      destination: z.string().trim().default(""),
      stops: z.array(z.object({
        name: z.string().trim().min(1).max(160),
        city: z.string().trim().min(1).max(160),
        pointType: z.enum(["BOARDING", "DROP_OFF", "BOTH"]),
      })).max(98).optional(),
    })
    .optional(),
  busId: id.nullish(),
  driverId: id.nullish(),
  type: z.enum(["TRANSPORT", "TOUR"]).default("TRANSPORT"),
  capacity: z.coerce.number().int().positive().nullish(),
  itinerary: z.array(z.object({
    kind: z.string().default("STOP"), city: z.string().trim().nullish(), place: z.string().trim().nullish(),
    title: z.string().trim().nullish(), dayNumber: z.coerce.number().int().positive().nullish(),
    visitDate: z.string().date().nullish(), arrivalTime: z.string().datetime().nullish(),
    departureTime: z.string().datetime().nullish(), overnight: z.string().nullish(), notes: z.string().nullish(),
  })).optional(),
  prices: z.array(z.object({
    kind: z.enum(["PRICE", "DISCOUNT"]), label: z.string().trim().min(1),
    amount: z.coerce.number().min(0), amountType: z.enum(["FIXED", "PERCENTAGE"]).default("FIXED"),
    basis: z.string().default("PERSON"), audience: z.string().nullish(), details: z.string().nullish(),
    busType: z.enum(["AC", "NON_AC"]).nullish(),
    seatType: z.enum(["SLEEPER", "SEATER"]).nullish(),
    berthType: z.enum(["UPPER", "LOWER"]).nullish(),
    isDefault: z.boolean().optional(),
  })).optional(),
  tripCode: z.string().min(1),
  travelDate: z.string().datetime(),
  returnDate: z.string().date().nullish(),
  durationDays: z.coerce.number().int().positive().nullish(),
  departureTime: z.string().datetime().nullish(),
  arrivalTime: z.string().datetime().nullish(),
  fare: z.coerce.number().min(0).optional(),
  status: z.enum(TripStatus).optional(),
});
export const listTripsController = wrap(async (r) => {
  const q = list.parse(r.query);
  return service.listTrips(r.auth!, q);
});
export const getTripController = wrap(async (r) =>
  service.getTrip(r.auth!, id.parse(param(r.params.id))),
);
export const getTripSeriesController = wrap(async (r) => service.tripSeries(r.auth!, id.parse(param(r.params.id))));
export const cancelTripSeriesController = wrap(async (r) => service.cancelTripSeries(r.auth!, id.parse(param(r.params.id)), z.object({ fromDate: z.iso.date() }).parse(r.body).fromDate));
export const createTripController = created(async (r) =>
  service.createTrip(r.auth!, tripPayload.parse(r.body)),
);
const draftPayload = z.object({ agencyId: agency, tripCode: z.string().min(1), data: z.record(z.string(), z.unknown()) });
export const listTripDraftsController = wrap(async (r) => service.listTripDrafts(r.auth!, z.enum(["active", "deleted", "all"]).default("active").parse(r.query.visibility)));
export const saveTripDraftController = created(async (r) => service.saveTripDraft(r.auth!, draftPayload.parse(r.body)));
export const updateTripDraftController = wrap(async (r) => service.saveTripDraft(r.auth!, draftPayload.parse(r.body), id.parse(param(r.params.id))));
export const getTripDraftController = wrap(async (r) => service.getTripDraft(r.auth!, id.parse(param(r.params.id))));
export const deleteTripDraftController = wrap(async (r) => service.deleteTripDraft(r.auth!, id.parse(param(r.params.id))));
export const completeTripDraftController = wrap(async (r) => service.completeTripDraft(r.auth!, id.parse(param(r.params.id)), z.object({ tripId: id }).parse(r.body).tripId));
export const restoreTripDraftController = wrap(async (r) => service.restoreTripDraft(r.auth!, id.parse(param(r.params.id))));
const recurringTripPayload = z.object({
  agencyId: agency,
  branchId: id,
  branchIds: z.array(id).min(1).optional(),
  routeId: id,
  busId: id.nullish(),
  driverId: id.nullish(),
  tripCode: z.string().trim().min(1).max(60),
  startDate: z.iso.date(),
  endDate: z.iso.date().optional(),
  weekdays: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  dates: z.array(z.iso.date()).max(366).optional(),
  departureTime: z.string().datetime(),
  arrivalTime: z.string().datetime().nullish(),
  dayTimings: z
    .array(
      z.object({
        weekday: z.number().int().min(0).max(6),
        departureTime: z.iso.time({ precision: -1 }).optional(),
        arrivalTime: z.iso.time({ precision: -1 }).optional(),
      }),
    )
    .max(7)
    .optional(),
  dateTimings: z
    .array(
      z.object({
        date: z.iso.date(),
        departureTime: z.iso.time({ precision: -1 }).optional(),
        arrivalTime: z.iso.time({ precision: -1 }).optional(),
      }),
    )
    .max(366)
    .optional(),
  fare: z.coerce.number().min(0).optional(),
  prices: z.array(z.object({
    kind: z.enum(["PRICE", "DISCOUNT"]), label: z.string().trim().min(1),
    amount: z.coerce.number().min(0), amountType: z.enum(["FIXED", "PERCENTAGE"]).default("FIXED"),
    basis: z.string().default("PERSON"), audience: z.string().nullish(), details: z.string().nullish(),
    busType: z.enum(["AC", "NON_AC"]).nullish(), seatType: z.enum(["SLEEPER", "SEATER"]).nullish(),
    berthType: z.enum(["UPPER", "LOWER"]).nullish(), isDefault: z.boolean().optional(),
  })).optional(),
});
export const previewRecurringTripsController = wrap(async (r) =>
  service.previewRecurringTrips(r.auth!, recurringTripPayload.parse(r.body)),
);
export const createRecurringTripsController = wrap(async (r) =>
  service.createRecurringTrips(r.auth!, recurringTripPayload.parse(r.body)),
);
export const updateTripController = wrap(async (r) =>
  service.updateTrip(
    r.auth!,
    id.parse(param(r.params.id)),
    tripPayload
      .partial()
      .omit({ agencyId: true, newRoute: true })
      .parse(r.body),
  ),
);
export const deleteTripController = wrap(async (r) =>
  service.deleteTrip(r.auth!, id.parse(param(r.params.id))),
);
export const deleteTripSeriesController = wrap(async (r) =>
  service.deleteTripSeries(
    r.auth!,
    id.parse(param(r.params.id)),
    z.object({ fromDate: z.iso.date() }).parse(r.body).fromDate,
  ),
);
