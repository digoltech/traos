import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import type { Server } from "node:http";
import { discoverSecurityRoutes } from "../src/security/route-inventory.js";

// This suite writes fixtures. It deliberately refuses hosted/shared databases.
const connection = process.env.SECURITY_TEST_DATABASE_URL;
if (!connection)
  throw new Error(
    "SECURITY_TEST_DATABASE_URL must point to a disposable local PostgreSQL database",
  );
const parsed = new URL(connection);
if (
  !["127.0.0.1", "localhost"].includes(parsed.hostname) ||
  parsed.pathname !== "/travelos_security"
)
  throw new Error(
    "Security fixtures require a local database named travelos_security",
  );
process.env.DATABASE_URL = connection;
process.env.DOTENV_CONFIG_PATH = ".security-tests-no-env";
process.env.JWT_SECRET =
  "disposable-security-tests-secret-at-least-32-characters";
process.env.WEB_URL = "http://localhost:3000";
process.env.NODE_ENV = "test";
for (const name of [
  "RELOOP_API_KEY",
  "RAZORPAY_KEY_ID",
  "RAZORPAY_KEY_SECRET",
  "RAZORPAY_WEBHOOK_SECRET",
  "SMS_PROVIDER_URL",
  "SMS_PROVIDER_TOKEN",
  "WHATSAPP_PROVIDER_URL",
  "WHATSAPP_PROVIDER_TOKEN",
])
  delete process.env[name];

const { prisma } = await import("../src/config/prisma.js");
const { createSession, findUserById, toAuthContext, revokeSession } =
  await import("../src/services/auth.service.js");
const prefix = `security-${crypto.randomUUID()}`;
let server: Server;
let origin: string;
type Actor = { id: string; token: string };
type Fixture = {
  agencyId: string;
  branchId: string;
  busId: string;
  routeId: string;
  tripId: string;
  pnr: string;
  bookingId: string;
  owner: Actor;
  employee: Actor;
  branchAdmin: Actor;
  custom: Actor;
  documentId: string;
};
const fixtures: Fixture[] = [];
let platform: Actor;

async function actor(
  roleId: string,
  agencyId?: string,
  branchId?: string,
): Promise<Actor> {
  const user = await prisma.user.create({
    data: {
      email: `${crypto.randomUUID()}@security.invalid`,
      passwordHash: "not-a-login-password",
      firstName: "Synthetic",
      lastName: "Tester",
      roleId,
      agencyId,
      branchId,
      emailVerifiedAt: new Date(),
      onboardingCompleted: true,
    },
  });
  return {
    id: user.id,
    token: await createSession(
      toAuthContext((await findUserById(user.id))!),
      !agencyId,
    ),
  };
}

async function request(
  who: Actor | null,
  path: string,
  method = "GET",
  body?: unknown,
) {
  return fetch(`${origin}/api${path}`, {
    method,
    redirect: "manual",
    headers: {
      ...(who === platform
        ? {
            Cookie: `aone_admin_session=${who.token}`,
            "X-Auth-Realm": "ADMIN",
            Origin: "http://localhost:3000",
          }
        : who
          ? { Authorization: `Bearer ${who.token}` }
          : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function rejectsForeignKey(write: PromiseLike<unknown>) {
  let failure: unknown;
  try {
    await write;
  } catch (error) {
    failure = error;
  }
  expect(failure).toMatchObject({ code: "P2003" });
}

beforeAll(async () => {
  const roles = new Map<string, string>();
  for (const [code, scope] of [
    ["SUPER_ADMIN", "PLATFORM"],
    ["AGENCY_ADMIN", "AGENCY"],
    ["BRANCH_ADMIN", "BRANCH"],
    ["AGENT", "BRANCH"],
  ] as const) {
    const role = await prisma.role.upsert({
      where: { code },
      update: {},
      create: { code, name: code, scope },
    });
    roles.set(code, role.id);
  }
  platform = await actor(roles.get("SUPER_ADMIN")!);
  for (let index = 0; index < 3; index++) {
    const agency =
      index === 1
        ? await prisma.agency.findUniqueOrThrow({
            where: { id: fixtures[0].agencyId },
          })
        : await prisma.agency.create({
            data: { name: `${prefix}-${index}`, slug: `${prefix}-${index}` },
          });
    const branch = await prisma.branch.create({
      data: { agencyId: agency.id, name: `Branch ${index}`, code: `B${index}` },
    });
    const owner = await actor(roles.get("AGENCY_ADMIN")!, agency.id, branch.id);
    const branchAdmin = await actor(
      roles.get("BRANCH_ADMIN")!,
      agency.id,
      branch.id,
    );
    const employee = await actor(roles.get("AGENT")!, agency.id, branch.id);
    const customRole = await prisma.role.create({
      data: {
        code: `${prefix}-custom-${index}`,
        name: "No access",
        scope: "BRANCH",
        isSystem: false,
        agencyId: agency.id,
      },
    });
    const custom = await actor(customRole.id, agency.id, branch.id);
    const bus = await prisma.bus.create({
      data: {
        agencyId: agency.id,
        branchId: branch.id,
        registrationNumber: `TEST-${index}`,
        busNumber: `BUS-${index}`,
        busType: "SEATER",
        totalSeats: 2,
      },
    });
    await prisma.busSeatLayout.create({
      data: { busId: bus.id, rows: 1, columns: 2 },
    });
    const route = await prisma.route.create({
      data: {
        agencyId: agency.id,
        name: `Synthetic route ${index}`,
        code: `R${index}`,
        source: "Origin",
        destination: "Destination",
      },
    });
    const departure = new Date(Date.now() + 7 * 86400_000);
    const trip = await prisma.trip.create({
      data: {
        agencyId: agency.id,
        branchId: branch.id,
        busId: bus.id,
        routeId: route.id,
        tripCode: `TRIP${index}`,
        travelDate: departure,
        departureTime: departure,
        arrivalTime: new Date(departure.getTime() + 3600_000),
        fare: 100,
      },
    });
    await prisma.tripSeat.createMany({
      data: ["A1", "A2"].map((seatName) => ({ tripId: trip.id, seatName })),
    });
    const pnr = `${prefix}-${index}`.toUpperCase();
    const booking = await prisma.booking.create({
      data: {
        agencyId: agency.id,
        branchId: branch.id,
        tripId: trip.id,
        bookedById: employee.id,
        pnr,
        idempotencyKey: crypto.randomUUID(),
        holdToken: crypto.randomUUID(),
        baseFare: 100,
        totalAmount: 100,
        passengers: {
          create: {
            firstName: `Passenger${index}`,
            lastName: "Synthetic",
            age: 25,
            gender: "Other",
            phone: `900000000${index}`,
            email: `passenger${index}@security.invalid`,
          },
        },
      },
    });
    const document = await prisma.userDocument.create({
      data: {
        userId: employee.id,
        uploadedById: owner.id,
        label: "Synthetic document",
        documentType: "OTHER",
        fileName: "test.png",
        mimeType: "image/png",
        size: 8,
        content: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      },
    });
    fixtures.push({
      agencyId: agency.id,
      branchId: branch.id,
      busId: bus.id,
      routeId: route.id,
      tripId: trip.id,
      pnr,
      bookingId: booking.id,
      owner,
      branchAdmin,
      employee,
      custom,
      documentId: document.id,
    });
  }
  const { app } = await import("../src/app.js");
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Missing test address");
  origin = `http://127.0.0.1:${address.port}`;
}, 30_000);

afterAll(async () => {
  if (server)
    await new Promise<void>((resolve) => server.close(() => resolve()));
  // Fixtures remain only in the disposable database for inspecting failures.
  await prisma.$disconnect();
});

describe("PostgreSQL two-agency authorization", () => {
  test("public database reads and invalid invitations do not require a staff session", async () => {
    expect((await request(null, "/health")).status).toBe(200);
    expect((await request(null, "/billing/plans")).status).toBe(200);
    expect(
      (await request(null, "/auth/invitations/synthetic-invalid-token")).status,
    ).toBe(404);
  });
  test("runtime credentials cannot administer the schema or migration history", async () => {
    const [role] = await prisma.$queryRaw<
      Array<{
        privileged: boolean;
        schemaCreate: boolean;
        migrationWrite: boolean;
      }>
    >`
      SELECT (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls) AS privileged,
        has_schema_privilege(current_user, 'public', 'CREATE') AS "schemaCreate",
        has_table_privilege(current_user, 'public._prisma_migrations', 'INSERT,UPDATE,DELETE') AS "migrationWrite"
      FROM pg_roles WHERE rolname = current_user
    `;
    expect(role).toEqual({
      privileged: false,
      schemaCreate: false,
      migrationWrite: false,
    });
  });
  test("database foreign keys reject cross-tenant and cross-branch assignments", async () => {
    const [own, sibling, foreign] = fixtures;
    for (const branchId of [sibling.branchId, foreign.branchId]) {
      // Even direct Prisma writes cannot move a referenced bus behind the API.
      await rejectsForeignKey(
        prisma.bus.update({ where: { id: own.busId }, data: { branchId } }),
      );
    }
    await rejectsForeignKey(
      prisma.user.update({
        where: { id: own.employee.id },
        data: { branchId: foreign.branchId },
      }),
    );
    await rejectsForeignKey(
      prisma.trip.update({
        where: { id: own.tripId },
        data: { routeId: foreign.routeId },
      }),
    );
    await rejectsForeignKey(
      prisma.trip.update({
        where: { id: own.tripId },
        data: { busId: sibling.busId },
      }),
    );
    await rejectsForeignKey(
      prisma.booking.update({
        where: { id: own.bookingId },
        data: { tripId: foreign.tripId },
      }),
    );
    await rejectsForeignKey(
      prisma.bus.create({
        data: {
          agencyId: own.agencyId,
          branchId: foreign.branchId,
          registrationNumber: "INVALID",
          busNumber: "INVALID",
          busType: "SEATER",
          totalSeats: 2,
        },
      }),
    );
  });
  test("every declared role or permission guard rejects a valid account with no permissions", async () => {
    const guarded = discoverSecurityRoutes().filter((route) =>
      route.middleware.some((guard) =>
        /^require(Role|Permission)\(/.test(guard),
      ),
    );
    expect(guarded.length).toBeGreaterThan(70);
    for (const route of guarded) {
      const path = route.path
        .replace(/^\/api/, "")
        .replace(/:[^/]+/g, "security-probe");
      const response = await request(
        fixtures[0].custom,
        path,
        route.method,
        route.method === "GET" ? undefined : {},
      );
      if (
        response.status !==
        (route.path.startsWith("/api/super-admin/") && route.method !== "GET"
          ? 403
          : /^\/api\/(super-admin|admin|platform)(\/|$)/.test(route.path)
            ? 401
            : 403)
      )
        throw new Error(
          `${route.method} ${route.path}: no-permission account received ${response.status}`,
        );
    }
  }, 30_000);
  test("custom permission changes apply to existing sessions while preserving tenant scope", async () => {
    const [own, sibling, foreign] = fixtures;
    const member = await prisma.user.findUniqueOrThrow({
      where: { id: own.custom.id },
      select: { roleId: true },
    });
    const permission = await prisma.permission.upsert({
      where: { code: "bus:read" },
      update: {},
      create: {
        code: "bus:read",
        description: "Synthetic bus read permission",
      },
    });
    const assignment = { roleId: member.roleId, permissionId: permission.id };
    await prisma.rolePermission.create({ data: assignment });
    try {
      expect((await request(own.custom, `/buses/${own.busId}`)).status).toBe(
        200,
      );
      for (const target of [sibling, foreign])
        expect(
          (await request(own.custom, `/buses/${target.busId}`)).status,
        ).toBe(403);
    } finally {
      await prisma.rolePermission.delete({
        where: { roleId_permissionId: assignment },
      });
    }
    expect((await request(own.custom, `/buses/${own.busId}`)).status).toBe(403);
  });

  test("fleet IDs, related branches, and query filters enforce tenant and branch scope", async () => {
    const [own, sibling, foreign] = fixtures;
    expect((await request(own.employee, `/buses/${own.busId}`)).status).toBe(
      200,
    );
    for (const target of [sibling, foreign]) {
      expect(
        (await request(own.employee, `/buses/${target.busId}`)).status,
      ).toBe(403);
      expect(
        (await request(own.employee, `/buses?branchId=${target.branchId}`))
          .status,
      ).toBe(403);
      expect(
        (
          await request(own.employee, `/buses/${own.busId}`, "PATCH", {
            branchId: target.branchId,
          })
        ).status,
      ).toBe(403);
    }
    expect((await request(own.owner, `/buses/${sibling.busId}`)).status).toBe(
      200,
    );
    expect(
      (
        await request(own.owner, `/buses/${own.busId}`, "PATCH", {
          branchId: sibling.branchId,
        })
      ).status,
    ).toBe(409);
    expect(
      (await request(own.owner, `/buses/${foreign.busId}`, "DELETE")).status,
    ).toBe(403);
    expect(
      (
        await request(own.owner, "/buses", "POST", {
          agencyId: foreign.agencyId,
          branchId: foreign.branchId,
          registrationNumber: "FORGED",
          busNumber: "FORGED",
          busType: "SEATER",
          totalSeats: 2,
        })
      ).status,
    ).toBe(403);
    expect(
      (await prisma.bus.findUniqueOrThrow({ where: { id: own.busId } }))
        .branchId,
    ).toBe(own.branchId);
    expect((await request(own.custom, `/buses/${own.busId}`)).status).toBe(403);
  });

  test("booking, passenger, finance and seat APIs do not reveal foreign or sibling branch records", async () => {
    const [own, sibling, foreign] = fixtures;
    for (const target of [own, sibling, foreign]) {
      for (const path of [
        `/bookings/pnr/${target.pnr}`,
        `/finance/bookings/pnr/${target.pnr}`,
        `/bookings/${target.bookingId}/cancellation-quote`,
        `/bookings/trips/${target.tripId}/seats`,
      ]) {
        const response = await request(own.employee, path);
        if (target === own) expect(response.status).toBe(200);
        else expect([403, 404]).toContain(response.status);
      }
    }
    for (const path of [
      "/bookings",
      "/customers",
      "/finance/ledger",
      "/finance/reports",
    ]) {
      const response = await request(own.employee, path);
      expect(response.status).toBe(200);
      const body = await response.text();
      expect(body).not.toContain(foreign.pnr);
      expect(body).not.toContain("passenger2@security.invalid");
      expect(body).not.toContain("passenger1@security.invalid");
    }
  });

  test("documents deny foreign owners, branch escalation, and mismatched document IDs", async () => {
    const [own, sibling, foreign] = fixtures;
    const allowed = await request(
      own.owner,
      `/agents/${own.employee.id}/documents/${own.documentId}`,
    );
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("cache-control")).toContain("no-store");
    expect(
      (
        await request(
          own.owner,
          `/agents/${foreign.employee.id}/documents/${foreign.documentId}`,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await request(
          own.branchAdmin,
          `/agents/${sibling.employee.id}/documents`,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await request(
          own.owner,
          `/agents/${own.employee.id}/documents/${foreign.documentId}`,
        )
      ).status,
    ).toBe(404);
    expect(
      (await request(own.employee, `/agents/${own.employee.id}/documents`))
        .status,
    ).toBe(403);
  });

  test("unexpected document failures are masked at the HTTP boundary", async () => {
    const documents = await import("../src/services/user-documents.service.js");
    const query = spyOn(documents, "listUserDocuments").mockRejectedValueOnce(
      new Error("private-database-error-marker"),
    );
    const log = spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await request(
        fixtures[0].owner,
        `/agents/${fixtures[0].employee.id}/documents`,
      );
      expect(response.status).toBe(500);
      const body = await response.text();
      expect(body).toContain("INTERNAL_SERVER_ERROR");
      expect(body).not.toContain("private-database-error-marker");
      expect(log).toHaveBeenCalled();
    } finally {
      query.mockRestore();
      log.mockRestore();
    }
  });

  test("bulk exports and role assignment cannot select another agency", async () => {
    const [own, , foreign] = fixtures;
    await prisma.bus.update({
      where: { id: own.busId },
      data: { operatorName: '=HYPERLINK("https://example.invalid")' },
    });
    const allowed = await request(own.owner, "/bulk/buses/export");
    expect(allowed.status).toBe(200);
    const csv = await allowed.text();
    expect(csv).not.toContain("TEST-2");
    expect(csv).toContain("'=HYPERLINK");
    expect(
      (
        await request(
          own.owner,
          `/bulk/buses/export?agencyId=${foreign.agencyId}`,
        )
      ).status,
    ).toBe(403);
    expect((await request(own.employee, "/bulk/buses/export")).status).toBe(
      403,
    );
    expect(
      (await request(own.owner, `/agency/roles?agencyId=${foreign.agencyId}`))
        .status,
    ).toBe(403);
    expect((await request(own.employee, "/admin/billing/plans")).status).toBe(
      401,
    );
  });

  test("privacy exports require verification and foreign agency requests remain hidden", async () => {
    const [own, , foreign] = fixtures;
    const record = await prisma.privacyRequest.create({
      data: {
        agencyId: foreign.agencyId,
        userId: foreign.employee.id,
        type: "ACCESS",
        subjectName: "Synthetic Tester",
      },
    });
    expect(
      (await request(foreign.owner, `/privacy/requests/${record.id}/export`))
        .status,
    ).toBe(403);
    await prisma.privacyRequest.update({
      where: { id: record.id },
      data: { status: "VERIFIED", verifiedAt: new Date() },
    });
    expect(
      (await request(foreign.owner, `/privacy/requests/${record.id}/export`))
        .status,
    ).toBe(200);
    expect(
      (await request(own.owner, `/privacy/requests/${record.id}/export`))
        .status,
    ).toBe(403);
    const list = await request(own.owner, "/privacy/requests");
    expect(await list.text()).not.toContain(record.id);
  });

  test("platform accounts read agency data but cannot mutate fleet", async () => {
    expect(
      (await request(platform, `/buses/${fixtures[2].busId}`)).status,
    ).toBe(200);
    expect(
      (
        await request(platform, `/buses/${fixtures[2].busId}`, "PATCH", {
          busNumber: "MUTATED",
        })
      ).status,
    ).toBe(403);
  });

  test("concurrent seat holds produce one winner and foreign holds write nothing", async () => {
    const [own, , foreign] = fixtures;
    const attempts = await Promise.all(
      [own.employee, own.branchAdmin].map((who) =>
        request(who, "/bookings/holds", "POST", {
          tripId: own.tripId,
          seats: ["A1"],
        }),
      ),
    );
    expect(attempts.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);
    expect(
      (
        await request(own.employee, "/bookings/holds", "POST", {
          tripId: foreign.tripId,
          seats: ["A1"],
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await prisma.tripSeat.findUniqueOrThrow({
          where: {
            tripId_seatName: { tripId: foreign.tripId, seatName: "A1" },
          },
        })
      ).status,
    ).toBe("AVAILABLE");
  });

  test("inactive users and revoked sessions lose access immediately", async () => {
    const [own] = fixtures;
    await prisma.user.update({
      where: { id: own.custom.id },
      data: { status: "INACTIVE" },
    });
    expect((await request(own.custom, "/auth/me")).status).toBe(401);
    await revokeSession(own.branchAdmin.token);
    expect((await request(own.branchAdmin, "/auth/me")).status).toBe(401);
  });
});
