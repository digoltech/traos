import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import type { AuthContext } from "../types/auth.js";
import { isBranchScoped } from "../middleware/tenant-policy.js";
import { isAgencyOwner } from "@traos/shared/team-access";
import { deletionData, restoreData } from "./soft-delete.service.js";

export type DeletionResource =
  "buses" | "drivers" | "routes" | "stops" | "trips" | "operators";
type Db = Prisma.TransactionClient;
type TransactionRunner = {
  $transaction<R>(
    action: (db: Db) => Promise<R>,
    options?: { isolationLevel: Prisma.TransactionIsolationLevel },
  ): Promise<R>;
};
type Association = { label: string; count: number; effect: string };
export type DeletionPreview = {
  resource: DeletionResource;
  id: string;
  name: string;
  kind: string;
  mode: "delete" | "archive" | "blocked";
  message: string;
  associations: Association[];
  warnings: string[];
  version: string;
};
const permissions: Record<DeletionResource, string> = {
  buses: "bus:delete",
  drivers: "driver:delete",
  routes: "route:delete",
  stops: "stop:delete",
  trips: "trip:cancel",
  operators: "bus:delete",
};
const kinds: Record<DeletionResource, string> = {
  buses: "bus",
  drivers: "driver",
  routes: "route",
  stops: "stop",
  trips: "trip",
  operators: "operator",
};
function fail(statusCode: number, code: string, message: string): never {
  throw Object.assign(new Error(message), { statusCode, code });
}
function authorize(context: AuthContext, resource: DeletionResource) {
  if (
    context.role !== "SUPER_ADMIN" &&
    !context.permissions.includes(permissions[resource])
  )
    fail(403, "FORBIDDEN", "You do not have permission to delete this record");
  if (
    (resource === "routes" || resource === "stops") &&
    !isAgencyOwner(context.role)
  )
    fail(
      403,
      "FORBIDDEN",
      "Only agency owners can delete shared routes and stops",
    );
  if (resource === "operators" && !isAgencyOwner(context.role))
    fail(403, "FORBIDDEN", "Only agency owners can remove shared operators");
}
export async function buildDeletionPlan(
  context: AuthContext,
  resource: DeletionResource,
  id: string,
  db: Db = prisma,
) {
  authorize(context, resource);
  const tenant =
    context.role === "SUPER_ADMIN"
      ? {}
      : { agencyId: context.agencyId ?? "__missing__" };
  const branch = resource !== "operators" && isBranchScoped(context)
    ? { branchId: context.branchId ?? "__missing__" }
    : {};
  if (resource === "operators") {
    const operator = await db.operator.findFirst({ where: { id, ...tenant, deletedAt: null } });
    if (!operator) fail(404, "NOT_FOUND", "Operator not found in your workspace");
    const buses = await db.bus.findMany({
      where: { ...tenant, ...branch, operatorId: id },
      select: {
        id: true,
        agencyId: true,
        branchId: true,
        busNumber: true,
        updatedAt: true,
      },
      orderBy: { id: "asc" },
    });
    const drivers = await db.driver.findMany({
      where: { ...tenant, operatorId: id },
      select: { id: true, agencyId: true, branchId: true, updatedAt: true },
      orderBy: { id: "asc" },
    });
    const preview: DeletionPreview = {
      resource,
      id,
      name: operator.name,
      kind: "operator",
      mode: "delete",
      message:
        "Remove this operator and its assignments. Linked buses, drivers, and their trip history will be retained.",
      associations: [
        {
          label: "Linked buses",
          count: buses.length,
          effect: "Operator assignment removed; buses retained",
        },
        {
          label: "Linked drivers",
          count: drivers.length,
          effect: "Operator assignment removed; drivers retained",
        },
      ],
      warnings: [],
      version: "",
    };
    preview.version = createHash("sha256")
      .update(JSON.stringify({ actor: context.userId, resource, id, operator, buses, drivers }))
      .digest("hex");
    return {
      preview,
      root: operator,
      trips: [],
      stops: [],
      operatorBuses: buses,
      operatorDrivers: drivers,
      customers: [],
    };
  }
  const root =
    resource === "buses"
      ? await db.bus.findFirst({ where: { id, ...tenant, ...branch, deletedAt: null } })
      : resource === "drivers"
        ? await db.driver.findFirst({ where: { id, ...tenant, ...branch, deletedAt: null } })
        : resource === "routes"
          ? await db.route.findFirst({ where: { id, ...tenant, deletedAt: null } })
          : resource === "stops"
            ? await db.stop.findFirst({
                where: { id, route: tenant, deletedAt: null },
                include: {
                  points: true,
                  route: { select: { agencyId: true, source: true, destination: true, type: true } },
                },
              })
            : await db.trip.findFirst({ where: { id, ...tenant, ...branch, deletedAt: null } });
  if (!root) fail(404, "NOT_FOUND", "Record not found in your workspace");
  const agencyId =
    "agencyId" in root
      ? root.agencyId
      : (root as { route: { agencyId: string } }).route.agencyId;
  const tripWhere: Prisma.TripWhereInput =
    resource === "buses"
      ? { busId: id }
      : resource === "drivers"
        ? { driverId: id }
        : resource === "routes"
          ? { routeId: id }
          : resource === "trips"
            ? { id }
            : { id: "__none__" };
  const trips = await db.trip.findMany({
    where: { ...tripWhere, agencyId, deletedAt: null },
    select: { id: true, tripCode: true, updatedAt: true, status: true },
    orderBy: { id: "asc" },
  });
  const tripIds = trips.map((trip) => trip.id);
  const stops =
    resource === "routes"
      ? await db.stop.findMany({
          where: { routeId: id, deletedAt: null },
          select: { id: true, updatedAt: true },
          orderBy: { id: "asc" },
        })
      : resource === "stops"
        ? [{ id: root.id, updatedAt: root.updatedAt }]
        : [];
  const stopIds = stops.map((stop) => stop.id);
  const now = new Date();
  const [
    bookings,
    confirmedBookings,
    heldSeats,
    tourHolds,
    bookedSeats,
    seatCount,
    itineraryCount,
    customers,
    pointCount,
    layoutCount,
    totalTourHolds,
  ] = await Promise.all([
    db.booking.count({
      where: {
        OR: [
          { tripId: { in: tripIds } },
          { boardingStopId: { in: stopIds } },
          { dropOffStopId: { in: stopIds } },
        ],
      },
    }),
    db.booking.count({ where: { tripId: { in: tripIds }, status: "CONFIRMED" } }),
    db.tripSeat.count({
      where: {
        tripId: { in: tripIds },
        status: "HELD",
        holdExpiresAt: { gt: now },
      },
    }),
    db.tourHold.count({
      where: { tripId: { in: tripIds }, expiresAt: { gt: now } },
    }),
    db.tripSeat.count({ where: { tripId: { in: tripIds }, status: "BOOKED" } }),
    db.tripSeat.count({ where: { tripId: { in: tripIds } } }),
    db.tripItineraryStop.count({ where: { tripId: { in: tripIds } } }),
    db.customer.findMany({
      where: { agencyId, tripId: { in: tripIds } },
      select: { id: true, tripId: true, updatedAt: true },
      orderBy: { id: "asc" },
    }),
    db.boardingPoint.count({ where: { stopId: { in: stopIds } } }),
    resource === "buses"
      ? db.busSeatLayout.count({ where: { busId: id } })
      : Promise.resolve(0),
    db.tourHold.count({ where: { tripId: { in: tripIds } } }),
  ]);
  let isMainEndpoint = false;
  let endpointType = "";
  if (resource === "stops") {
    const stopRecord = root as typeof root & {
      name: string;
      city: string | null;
      routeId: string;
      route: { source: string; destination: string; type: string };
      points?: { pointType: string; status: string }[];
    };
    const activeRouteStops = await db.stop.findMany({
      where: { routeId: stopRecord.routeId, deletedAt: null, status: "ACTIVE" },
      include: { points: true },
      orderBy: { sequence: "asc" },
    });
    const same = (a?: string | null, b?: string | null) =>
      Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());
    const hasPoint = (s: (typeof activeRouteStops)[number], pt: "BOARDING" | "DROP_OFF") =>
      s.points.some((p) => p.status === "ACTIVE" && (p.pointType === pt || p.pointType === "BOTH"));

    const isFirstActive = activeRouteStops.length > 1 && activeRouteStops[0].id === id;
    const isSourceMatch = same(stopRecord.name, stopRecord.route?.source) || same(stopRecord.city, stopRecord.route?.source);
    const isMainBoarding = (isFirstActive || isSourceMatch) && hasPoint(stopRecord as any, "BOARDING");

    const isLastActive = activeRouteStops.length > 1 && activeRouteStops[activeRouteStops.length - 1].id === id;
    const isDestMatch = same(stopRecord.name, stopRecord.route?.destination) || same(stopRecord.city, stopRecord.route?.destination);
    const isMainDropOff = (isLastActive || isDestMatch) && hasPoint(stopRecord as any, "DROP_OFF");

    if (isMainBoarding) {
      isMainEndpoint = true;
      endpointType = "main boarding point";
    } else if (isMainDropOff) {
      isMainEndpoint = true;
      endpointType = "main drop-off point";
    }
  }
  const warnings: string[] = [];
  if (isMainEndpoint) {
    warnings.push(`This stop is the ${endpointType} of the route and cannot be deleted.`);
  }
  if (bookings || bookedSeats)
    warnings.push(
      `${bookings} linked booking(s) and ${bookedSeats} booked seat(s) must be retained with their passenger and financial history.`,
    );
  if (heldSeats || tourHolds)
    warnings.push(
      `${heldSeats} held seat(s) and ${tourHolds} active tour hold(s) are still reserved. Wait until reservations expire or are released.`,
    );
  if (trips.some((trip) => trip.status === "IN_PROGRESS"))
    warnings.push("A linked trip is currently in progress.");
  if (confirmedBookings && trips.some((trip) => trip.status === "SCHEDULED"))
    warnings.push("Cancel or complete confirmed bookings before deleting scheduled trips.");
  if (
    resource !== "trips" &&
    trips.length &&
    context.role !== "SUPER_ADMIN" &&
    !context.permissions.includes("trip:cancel")
  )
    warnings.push(
      "Deleting linked trips also requires trip cancellation permission.",
    );
  const mode: DeletionPreview["mode"] = isMainEndpoint || heldSeats || tourHolds || trips.some((trip) => trip.status === "IN_PROGRESS") ||
    (confirmedBookings && trips.some((trip) => trip.status === "SCHEDULED")) ||
    (resource !== "trips" && trips.length && context.role !== "SUPER_ADMIN" && !context.permissions.includes("trip:cancel"))
    ? "blocked" : "delete";
  const name =
    resource === "buses"
      ? (root as { busNumber: string }).busNumber
      : resource === "drivers"
        ? `${(root as { firstName: string }).firstName} ${(root as { lastName: string }).lastName}`
        : resource === "trips"
          ? (root as { tripCode: string }).tripCode
          : (root as { name: string }).name;
  const associations: Association[] = [];
  const add = (label: string, count: number, effect: string) => {
    if (count)
      associations.push({
        label,
        count,
        effect: mode === "blocked" ? "Retained" : effect,
      });
  };
  if (resource !== "trips")
    add("Linked trips", trips.length, "Soft deleted");
  add("Bookings", bookings, "Retained");
  add("Seat records", seatCount, "Retained with trips");
  add(
    "Tour reservation records",
    totalTourHolds,
    "Retained with trips",
  );
  add("Itinerary stops", itineraryCount, "Retained with trips");
  if (resource !== "stops")
    add("Route stops", stops.length, "Soft deleted");
  add(
    "Boarding and drop-off points",
    pointCount,
    "Retained with stops",
  );
  add("Seat layouts", layoutCount, "Retained with buses");
  add(
    "Customer trip links",
    customers.length,
    "Trip link removed; customer records retained",
  );
  const preview: DeletionPreview = {
    resource,
    id,
    name,
    kind: kinds[resource],
    mode,
    message:
      isMainEndpoint
        ? `The ${endpointType} of the route cannot be deleted.`
        : mode === "delete"
          ? "This moves the record and related items to Deleted. They can be restored for six calendar months."
          : "Deletion is unavailable while reservations or an in-progress journey remain. No records will be removed.",
    associations,
    warnings,
    version: "",
  };
  preview.version = createHash("sha256")
    .update(
      JSON.stringify({
        actor: context.userId,
        resource,
        id,
        root,
        trips,
        stops,
        bookings,
        confirmedBookings,
        heldSeats,
        tourHolds,
        bookedSeats,
        seatCount,
        itineraryCount,
        customers,
        pointCount,
        layoutCount,
        totalTourHolds,
        mode,
      }),
    )
    .digest("hex");
  return { preview, root, trips, stops, operatorBuses: [], operatorDrivers: [], customers };
}

export async function previewTransportDeletion(
  context: AuthContext,
  resource: DeletionResource,
  id: string,
) {
  return (await buildDeletionPlan(context, resource, id)).preview;
}

export async function deleteTransportRecord(
  context: AuthContext,
  resource: DeletionResource,
  id: string,
  confirmation: { version: string; acknowledged: boolean },
  client: TransactionRunner = prisma,
) {
  if (!confirmation.acknowledged)
    fail(
      400,
      "CONFIRMATION_REQUIRED",
      "Review and confirm the deletion before continuing",
    );
  try {
    return await client.$transaction(
      async (db) => {
        const plan = await buildDeletionPlan(context, resource, id, db);
        if (plan.preview.version !== confirmation.version)
          fail(
            409,
            "DELETION_PLAN_CHANGED",
            "This record or its associations changed. Review the updated confirmation before continuing.",
          );
        if (plan.preview.mode === "blocked")
          fail(409, "DELETION_BLOCKED", plan.preview.message);
        const tripIds = plan.trips.map((trip) => trip.id);
        const deletion = deletionData();
        if (resource === "operators") {
          await db.bus.updateMany({
            where: { id: { in: plan.operatorBuses.map((bus) => bus.id) } },
            data: { operatorId: null, operatorName: null },
          });
          await db.driver.updateMany({
            where: { id: { in: plan.operatorDrivers.map((driver) => driver.id) } },
            data: { operatorId: null },
          });
          await db.operator.update({ where: { id }, data: deletion });
        } else {
          if (tripIds.length) {
            await db.trip.updateMany({ where: { id: { in: tripIds }, deletedAt: null }, data: deletion });
          }
          if (plan.stops.length)
            await db.stop.updateMany({ where: { id: { in: plan.stops.map((stop) => stop.id) }, deletedAt: null }, data: deletion });
          if (resource === "buses") await db.bus.update({ where: { id }, data: deletion });
          if (resource === "drivers") await db.driver.update({ where: { id }, data: deletion });
          if (resource === "routes") await db.route.update({ where: { id }, data: deletion });
        }
        const agencyIds =
          resource === "operators"
            ? [(plan.root as { agencyId: string }).agencyId]
            : [
                "agencyId" in plan.root!
                  ? plan.root.agencyId
                  : (plan.root as { route: { agencyId: string } }).route
                      .agencyId,
              ];
        for (const agencyId of agencyIds)
          await db.auditLog.create({
            data: {
              agencyId,
              actorId: context.userId,
              action: `${kinds[resource].toUpperCase()}_DELETED`,
              entityType:
                kinds[resource][0].toUpperCase() + kinds[resource].slice(1),
              entityId: id,
              details: {
                resource,
                name: plan.preview.name,
                associations: plan.preview.associations,
                relatedTripIds: tripIds,
              },
            },
          });
        return {
          deleted: true,
          archived: false,
          name: plan.preview.name,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      ["P2003", "P2025", "P2034"].includes(error.code)
    )
      fail(
        409,
        "DELETION_PLAN_CHANGED",
        "Linked records changed while you were confirming. Refresh the preview and try again.",
      );
    throw error;
  }
}

export async function restoreTransportRecord(
  context: AuthContext,
  resource: DeletionResource,
  id: string,
) {
  authorize(context, resource);
  const tenant = context.role === "SUPER_ADMIN" ? {} : { agencyId: context.agencyId ?? "__missing__" };
  const branch = resource !== "operators" && isBranchScoped(context)
    ? { branchId: context.branchId ?? "__missing__" } : {};
  return prisma.$transaction(async (db) => {
    const restorable = { deletedAt: { not: null }, purgedAt: null, purgeAt: { gt: new Date() } };
    const root = resource === "buses"
      ? await db.bus.findFirst({ where: { id, ...tenant, ...branch, ...restorable } })
      : resource === "drivers"
        ? await db.driver.findFirst({ where: { id, ...tenant, ...branch, ...restorable } })
        : resource === "routes"
          ? await db.route.findFirst({ where: { id, ...tenant, ...restorable } })
          : resource === "stops"
            ? await db.stop.findFirst({ where: { id, route: tenant, ...restorable } })
            : resource === "trips"
              ? await db.trip.findFirst({ where: { id, ...tenant, ...branch, ...restorable } })
              : await db.operator.findFirst({ where: { id, ...tenant, ...restorable } });
    if (!root) fail(404, "NOT_FOUND", "Deleted record is unavailable or its restore window has expired");
    const group = root.deletionGroupId;
    const agencyId = "agencyId" in root ? root.agencyId :
      (await db.route.findUniqueOrThrow({ where: { id: (root as { routeId: string }).routeId } })).agencyId;
    const agency = await db.agency.findUnique({ where: { id: agencyId }, select: { deletedAt: true, purgedAt: true } });
    if (!agency || agency.deletedAt || agency.purgedAt)
      fail(409, "PARENT_DELETED", "Restore the agency first");
    if (resource === "stops" && (await db.route.findUnique({ where: { id: (root as { routeId: string }).routeId } }))?.deletedAt)
      fail(409, "PARENT_DELETED", "Restore the route first");
    if ((resource === "buses" || resource === "drivers") &&
      (await db.branch.findUnique({ where: { id: (root as { branchId: string }).branchId } }))?.deletedAt)
      fail(409, "PARENT_DELETED", "Restore the branch first");
    if (resource === "trips") {
      const trip = root as { routeId: string; branchId: string; busId: string | null; driverId: string | null };
      const [route, branchRecord, bus, driver] = await Promise.all([
        db.route.findUnique({ where: { id: trip.routeId } }),
        db.branch.findUnique({ where: { id: trip.branchId } }),
        trip.busId ? db.bus.findUnique({ where: { id: trip.busId } }) : null,
        trip.driverId ? db.driver.findUnique({ where: { id: trip.driverId } }) : null,
      ]);
      if (route?.deletedAt || branchRecord?.deletedAt || bus?.deletedAt || driver?.deletedAt)
        fail(409, "PARENT_DELETED", "Restore linked resources first");
    }
    if (group && ["routes", "buses", "drivers"].includes(resource)) {
      const groupedTrips = await db.trip.findMany({ where: { deletionGroupId: group, purgedAt: null,
        ...(resource === "routes" ? { routeId: id } : resource === "buses" ? { busId: id } : { driverId: id }) },
        select: { routeId: true, branchId: true, busId: true, driverId: true } });
      for (const trip of groupedTrips) {
        const [route, branchRecord, bus, driver] = await Promise.all([
          db.route.findUnique({ where: { id: trip.routeId } }),
          db.branch.findUnique({ where: { id: trip.branchId } }),
          trip.busId ? db.bus.findUnique({ where: { id: trip.busId } }) : null,
          trip.driverId ? db.driver.findUnique({ where: { id: trip.driverId } }) : null,
        ]);
        if (!route || !branchRecord || (trip.busId && !bus) || (trip.driverId && !driver) ||
          (route.deletedAt && !(resource === "routes" && route.id === id)) || branchRecord.deletedAt ||
          (bus?.deletedAt && !(resource === "buses" && bus.id === id)) ||
          (driver?.deletedAt && !(resource === "drivers" && driver.id === id)))
          fail(409, "PARENT_DELETED", "Restore linked resources first");
      }
    }
    if (resource === "buses") await db.bus.update({ where: { id }, data: restoreData() });
    if (resource === "drivers") await db.driver.update({ where: { id }, data: restoreData() });
    if (resource === "routes") await db.route.update({ where: { id }, data: restoreData() });
    if (resource === "stops") await db.stop.update({ where: { id }, data: restoreData() });
    if (resource === "trips") await db.trip.update({ where: { id }, data: restoreData() });
    if (resource === "operators") await db.operator.update({ where: { id }, data: restoreData() });
    if (group) {
      if (resource === "routes")
        await db.stop.updateMany({ where: { routeId: id, deletionGroupId: group, purgedAt: null }, data: restoreData() });
      if (["routes", "buses", "drivers"].includes(resource)) {
        const where: Prisma.TripWhereInput = { deletionGroupId: group, purgedAt: null,
          ...(resource === "routes" ? { routeId: id } : resource === "buses" ? { busId: id } : { driverId: id }) };
        await db.trip.updateMany({ where, data: restoreData() });
      }
    }
    await db.auditLog.create({ data: { agencyId, actorId: context.userId,
      action: `${kinds[resource].toUpperCase()}_RESTORED`, entityType: kinds[resource], entityId: id,
      details: { deletionGroupId: group } } });
    return { restored: true };
  });
}
