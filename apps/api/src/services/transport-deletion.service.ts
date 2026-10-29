import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import type { AuthContext } from "../types/auth.js";
import { isBranchScoped } from "../middleware/tenant-policy.js";
import { isAgencyOwner } from "@traos/shared/team-access";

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
    const operator = await db.operator.findFirst({ where: { id, ...tenant } });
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
    const preview: DeletionPreview = {
      resource,
      id,
      name: operator.name,
      kind: "operator",
      mode: "delete",
      message:
        "Remove this operator and its assignments. Linked buses and their trip, booking, and financial history will be retained.",
      associations: [
        {
          label: "Linked buses",
          count: buses.length,
          effect: "Operator assignment removed; buses retained",
        },
      ],
      warnings: [],
      version: "",
    };
    preview.version = createHash("sha256")
      .update(JSON.stringify({ actor: context.userId, resource, id, operator, buses }))
      .digest("hex");
    return {
      preview,
      root: operator,
      trips: [],
      stops: [],
      operatorBuses: buses,
      customers: [],
    };
  }
  const root =
    resource === "buses"
      ? await db.bus.findFirst({ where: { id, ...tenant, ...branch } })
      : resource === "drivers"
        ? await db.driver.findFirst({ where: { id, ...tenant, ...branch } })
        : resource === "routes"
          ? await db.route.findFirst({ where: { id, ...tenant } })
          : resource === "stops"
            ? await db.stop.findFirst({
                where: { id, route: tenant },
                include: { route: { select: { agencyId: true } } },
              })
            : await db.trip.findFirst({ where: { id, ...tenant, ...branch } });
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
    where: { ...tripWhere, agencyId },
    select: { id: true, tripCode: true, updatedAt: true, status: true },
    orderBy: { id: "asc" },
  });
  const tripIds = trips.map((trip) => trip.id);
  const stops =
    resource === "routes"
      ? await db.stop.findMany({
          where: { routeId: id },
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
  const warnings: string[] = [];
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
  if (
    resource !== "trips" &&
    trips.length &&
    context.role !== "SUPER_ADMIN" &&
    !context.permissions.includes("trip:cancel")
  )
    warnings.push(
      "Deleting linked trips also requires trip cancellation permission.",
    );
  const archived = "status" in root && root.status === "INACTIVE";
  const mode: DeletionPreview["mode"] = warnings.length
    ? resource === "trips" || archived
      ? "blocked"
      : "archive"
    : "delete";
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
        effect: mode === "delete" ? effect : "Retained",
      });
  };
  if (resource !== "trips")
    add("Linked trips", trips.length, "Permanently deleted");
  add("Bookings", bookings, "Retained");
  add("Seat records", seatCount, "Permanently deleted with trips");
  add(
    "Tour reservation records",
    totalTourHolds,
    "Permanently deleted with trips",
  );
  add("Itinerary stops", itineraryCount, "Permanently deleted with trips");
  if (resource !== "stops")
    add("Route stops", stops.length, "Permanently deleted");
  add(
    "Boarding and drop-off points",
    pointCount,
    "Permanently deleted with stops",
  );
  add("Seat layouts", layoutCount, "Permanently deleted");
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
      mode === "delete"
        ? "This permanently removes the record and the related items listed below. This action cannot be undone."
        : mode === "archive"
          ? "Permanent deletion is unavailable because of linked activity. You can archive this record instead. Existing trips, bookings, and linked records will be retained."
          : archived
            ? "This record is already archived. Its linked activity prevents permanent deletion."
            : bookings || bookedSeats
              ? "Trips with booking history cannot be permanently deleted. Use trip cancellation and the booking/refund workflows when travel will not operate. Passenger and financial history will be retained."
              : "Permanent deletion is unavailable while reservations or an in-progress journey remain. No records will be removed.",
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
  return { preview, root, trips, stops, operatorBuses: [], customers };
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
        if (resource === "operators") {
          await db.bus.updateMany({
            where: { id: { in: plan.operatorBuses.map((bus) => bus.id) } },
            data: { operatorId: null, operatorName: null },
          });
          await db.operator.delete({ where: { id } });
        } else if (plan.preview.mode === "archive") {
          if (resource === "buses")
            await db.bus.update({
              where: { id },
              data: { status: "INACTIVE" },
            });
          if (resource === "drivers")
            await db.driver.update({
              where: { id },
              data: { status: "INACTIVE" },
            });
          if (resource === "routes")
            await db.route.update({
              where: { id },
              data: { status: "INACTIVE" },
            });
          if (resource === "stops")
            await db.stop.update({
              where: { id },
              data: { status: "INACTIVE" },
            });
        } else {
          if (tripIds.length) {
            await db.customer.updateMany({
              where: {
                id: { in: plan.customers.map((customer) => customer.id) },
              },
              data: { tripId: null },
            });
            await db.trip.deleteMany({ where: { id: { in: tripIds } } });
          }
          if (resource === "buses") await db.bus.delete({ where: { id } });
          if (resource === "drivers") await db.driver.delete({ where: { id } });
          if (resource === "routes") await db.route.delete({ where: { id } });
          if (resource === "stops") await db.stop.delete({ where: { id } });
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
              action: `${kinds[resource].toUpperCase()}_${plan.preview.mode === "archive" ? "ARCHIVED" : "DELETED"}`,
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
          deleted: plan.preview.mode === "delete",
          archived: plan.preview.mode === "archive",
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
