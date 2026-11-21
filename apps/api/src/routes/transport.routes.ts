import { Router } from "express";
import express from "express";
import { authenticate, requirePermission } from "../middleware/auth.js";
import {
  createBusController,
  createDriverController,
  createRouteController,
  createStopController,
  createTripController,
  createRecurringTripsController,
  deleteBusController,
  deleteDriverController,
  deleteRouteController,
  deleteStopController,
  deleteTripController,
  getBusController,
  getDriverController,
  getRouteController,
  ensureRouteEndpointStopsController,
  getStopController,
  getTripController,
  getTripSeriesController,
  cancelTripSeriesController,
  deleteTripSeriesController,
  listBusesController,
  listOperatorsController,
  getOperatorController,
  createOperatorController,
  updateOperatorController,
  listDriversController,
  listRoutesController,
  listStopsController,
  listTripsController,
  previewRecurringTripsController,
  updateBusController,
  updateDriverController,
  updateRouteController,
  uploadBusImageController,
  updateStopController,
  reorderStopsController,
  updateTripController,
  upsertPointController,
  previewDeletionController,
  permanentDeletionController,
  restoreTransportController,
  listTripDraftsController,
  saveTripDraftController,
  getTripDraftController,
  updateTripDraftController,
  deleteTripDraftController,
  completeTripDraftController,
  restoreTripDraftController,
} from "../controllers/transport.controller.js";

export const transportRouter = Router();
transportRouter.use(
  ["/buses", "/operators", "/drivers", "/routes", "/stops", "/trips", "/transport"],
  authenticate,
);

// Resource-specific permissions and tenant scope are checked by the deletion service.
transportRouter.get(
  "/transport/:resource/:id/deletion-preview",
  previewDeletionController,
);
transportRouter.post(
  "/transport/:resource/:id/delete",
  permanentDeletionController,
);
transportRouter.post("/transport/:resource/:id/restore", restoreTransportController);

transportRouter.get("/operators", requirePermission("bus:read"), listOperatorsController);
transportRouter.get("/operators/:id", requirePermission("bus:read"), getOperatorController);
transportRouter.post("/operators", requirePermission("bus:create"), createOperatorController);
transportRouter.patch("/operators/:id", requirePermission("bus:update"), updateOperatorController);

transportRouter.get(
  "/buses",
  requirePermission("bus:read"),
  listBusesController,
);
transportRouter.get(
  "/buses/:id",
  requirePermission("bus:read"),
  getBusController,
);
transportRouter.post(
  "/buses/assets",
  requirePermission("bus:create"),
  express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "8mb" }),
  uploadBusImageController,
);
transportRouter.post(
  "/buses",
  requirePermission("bus:create"),
  createBusController,
);
transportRouter.patch(
  "/buses/:id",
  requirePermission("bus:update"),
  updateBusController,
);
transportRouter.delete(
  "/buses/:id",
  requirePermission("bus:delete"),
  deleteBusController,
);

transportRouter.get(
  "/drivers",
  requirePermission("driver:read"),
  listDriversController,
);
transportRouter.get(
  "/drivers/:id",
  requirePermission("driver:read"),
  getDriverController,
);
transportRouter.post(
  "/drivers",
  requirePermission("driver:create"),
  createDriverController,
);
transportRouter.patch(
  "/drivers/:id",
  requirePermission("driver:update"),
  updateDriverController,
);
transportRouter.delete(
  "/drivers/:id",
  requirePermission("driver:delete"),
  deleteDriverController,
);

transportRouter.get(
  "/routes",
  requirePermission("route:read"),
  listRoutesController,
);
transportRouter.get(
  "/routes/:id",
  requirePermission("route:read"),
  getRouteController,
);
transportRouter.post(
  "/routes/:id/ensure-endpoints",
  requirePermission("route:read"),
  ensureRouteEndpointStopsController,
);
transportRouter.post(
  "/routes",
  requirePermission("route:create"),
  createRouteController,
);
transportRouter.patch(
  "/routes/:id",
  requirePermission("route:update"),
  updateRouteController,
);
transportRouter.delete(
  "/routes/:id",
  requirePermission("route:delete"),
  deleteRouteController,
);

transportRouter.get(
  "/routes/:routeId/stops",
  requirePermission("stop:read"),
  listStopsController,
);
transportRouter.post(
  "/routes/:routeId/stops",
  requirePermission("stop:create"),
  createStopController,
);
transportRouter.put(
  "/routes/:routeId/stops/order",
  requirePermission("stop:update"),
  reorderStopsController,
);
transportRouter.get(
  "/stops/:id",
  requirePermission("stop:read"),
  getStopController,
);
transportRouter.patch(
  "/stops/:id",
  requirePermission("stop:update"),
  updateStopController,
);
transportRouter.delete(
  "/stops/:id",
  requirePermission("stop:delete"),
  deleteStopController,
);
transportRouter.put(
  "/stops/:stopId/point",
  requirePermission("boarding_point:update"),
  upsertPointController,
);

transportRouter.get(
  "/trips",
  requirePermission("trip:read"),
  listTripsController,
);
transportRouter.get("/trips/drafts", requirePermission("trip:read"), listTripDraftsController);
transportRouter.post("/trips/drafts", requirePermission("trip:create"), saveTripDraftController);
transportRouter.get("/trips/drafts/:id", requirePermission("trip:read"), getTripDraftController);
transportRouter.put("/trips/drafts/:id", requirePermission("trip:create"), updateTripDraftController);
transportRouter.delete("/trips/drafts/:id", requirePermission("trip:create"), deleteTripDraftController);
transportRouter.post("/trips/drafts/:id/complete", requirePermission("trip:create"), completeTripDraftController);
transportRouter.post("/trips/drafts/:id/restore", requirePermission("trip:create"), restoreTripDraftController);
transportRouter.post(
  "/trips/recurring/preview",
  requirePermission("trip:create"),
  previewRecurringTripsController,
);
transportRouter.post(
  "/trips/recurring",
  requirePermission("trip:create"),
  createRecurringTripsController,
);
transportRouter.get(
  "/trips/:id",
  requirePermission("trip:read"),
  getTripController,
);
transportRouter.get("/trips/:id/series", requirePermission("trip:read"), getTripSeriesController);
transportRouter.post("/trips/:id/series/cancel", requirePermission("trip:cancel"), cancelTripSeriesController);
transportRouter.post("/trips/:id/series/delete", requirePermission("trip:cancel"), deleteTripSeriesController);
transportRouter.post(
  "/trips",
  requirePermission("trip:create"),
  createTripController,
);
transportRouter.patch(
  "/trips/:id",
  requirePermission("trip:update"),
  updateTripController,
);
transportRouter.delete(
  "/trips/:id",
  requirePermission("trip:cancel"),
  deleteTripController,
);
