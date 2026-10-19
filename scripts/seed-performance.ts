import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required");
const target = new URL(connectionString);
if (!(
  ["127.0.0.1", "localhost"].includes(target.hostname) &&
  target.port === "5434" &&
  target.pathname === "/tours_perf"
))
  throw new Error(
    "Performance fixtures may only run against the isolated localhost:5434/tours_perf database",
  );

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});
const tripsPerAgency = 500;
const bookingsPerTrip = 10;
const batchSize = 250;
const now = new Date();
const utcDay = new Date(
  Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
);

function batches<T>(items: T[]) {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += batchSize)
    result.push(items.slice(i, i + batchSize));
  return result;
}

async function main() {
  if (process.env.NODE_ENV === "production")
    throw new Error("Performance fixtures are development only");
  for (const slug of ["agency-a", "agency-b"] as const) {
    const agency = await prisma.agency.findUniqueOrThrow({ where: { slug } });
    const code = slug === "agency-a" ? "A1" : "B1";
    const branch = await prisma.branch.findUniqueOrThrow({
      where: { agencyId_code: { agencyId: agency.id, code } },
    });
    const route = await prisma.route.findFirstOrThrow({
      where: { agencyId: agency.id },
    });
    const bus = await prisma.bus.findFirstOrThrow({
      where: { agencyId: agency.id, branchId: branch.id },
    });
    const driver = await prisma.driver.findFirstOrThrow({
      where: { agencyId: agency.id, branchId: branch.id },
    });
    let user = await prisma.user.findFirst({
      where: {
        agencyId: agency.id,
        branchId: branch.id,
        role: { code: "AGENT" },
      },
    });
    if (!user) {
      const template = await prisma.user.findUniqueOrThrow({
        where: { email: "agent.a1@aone.local" },
      });
      user = await prisma.user.create({
        data: {
          email: `agent.${code.toLowerCase()}@aone.local`,
          passwordHash: template.passwordHash,
          firstName: "Performance",
          lastName: code,
          agencyId: agency.id,
          branchId: branch.id,
          roleId: template.roleId,
          onboardingCompleted: true,
          emailVerifiedAt: now,
        },
      });
    }
    const trips = Array.from({ length: tripsPerAgency }, (_, index) => {
      const ordinal = index + 1;
      const travelDate = new Date(
        utcDay.getTime() + ((ordinal % 30) + 1) * 86_400_000,
      );
      const departureTime = new Date(
        travelDate.getTime() + (6 + (ordinal % 12)) * 3_600_000,
      );
      return {
        id: `perf-trip-${slug}-${ordinal}`,
        agencyId: agency.id,
        branchId: branch.id,
        routeId: route.id,
        busId: bus.id,
        driverId: driver.id,
        tripCode: `PERF-${slug}-${ordinal}`,
        travelDate,
        departureTime,
        arrivalTime: new Date(departureTime.getTime() + 4 * 3_600_000),
        fare: 650,
      };
    });
    for (const batch of batches(trips))
      await prisma.trip.createMany({ data: batch, skipDuplicates: true });
    const bookings = trips.flatMap((trip, tripIndex) =>
      Array.from({ length: bookingsPerTrip }, (_, index) => {
        const ordinal = index + 1;
        const key = `${slug}-${tripIndex + 1}-${ordinal}`;
        return {
          id: `perf-booking-${key}`,
          pnr: `PERF${slug === "agency-a" ? "A" : "B"}${String(tripIndex + 1).padStart(5, "0")}${String(ordinal).padStart(2, "0")}`,
          idempotencyKey: `perf-idempotency-${key}`,
          holdToken: `perf-hold-${key}`,
          agencyId: agency.id,
          branchId: branch.id,
          tripId: trip.id,
          bookedById: user.id,
          baseFare: 650,
          totalAmount: 682.5,
          taxRate: 5,
          taxAmount: 32.5,
          commissionType: "PERCENTAGE" as const,
          commissionRate: 5,
          commissionAmount: 32.5,
          createdAt: new Date(
            now.getTime() -
              ((tripIndex * bookingsPerTrip + index) % 90) * 86_400_000,
          ),
        };
      }),
    );
    for (const batch of batches(bookings))
      await prisma.booking.createMany({ data: batch, skipDuplicates: true });
    for (const batch of batches(bookings)) {
      await prisma.bookingPassenger.createMany({
        data: batch.map((booking, index) => ({
          id: `perf-passenger-${booking.id}`,
          bookingId: booking.id,
          seatName: `A${Number(booking.id.split("-").at(-1))}`,
          firstName: `Passenger${index % 100}`,
          lastName: `Test${index % 20}`,
          age: 20 + (index % 50),
          gender: index % 2 ? "Female" : "Male",
          phone: `+91${String(7000000000 + ((index + Number(booking.id.split("-").at(-2)) * bookingsPerTrip) % 1000000000))}`,
        })),
        skipDuplicates: true,
      });
      await prisma.tripSeat.createMany({
        data: batch.map((booking) => ({
          id: `perf-seat-${booking.id}`,
          tripId: booking.tripId,
          bookingId: booking.id,
          seatName: `A${Number(booking.id.split("-").at(-1))}`,
          status: "BOOKED" as const,
        })),
        skipDuplicates: true,
      });
      await prisma.paymentRecord.createMany({
        data: batch.map((booking) => ({
          id: `perf-payment-${booking.id}`,
          bookingId: booking.id,
          agencyId: agency.id,
          amount: 682.5,
          method: "UPI" as const,
          recordedById: user.id,
          receivedAt: booking.createdAt,
        })),
        skipDuplicates: true,
      });
      await prisma.agentCommission.createMany({
        data: batch.map((booking) => ({
          bookingId: booking.id,
          agencyId: agency.id,
          agentId: user.id,
          amount: 32.5,
        })),
        skipDuplicates: true,
      });
      await prisma.financeLedger.createMany({
        data: batch.map((booking) => ({
          id: `perf-ledger-${booking.id}`,
          agencyId: agency.id,
          branchId: branch.id,
          bookingId: booking.id,
          type: "PAYMENT" as const,
          amount: 682.5,
          description: `Performance fixture payment ${booking.pnr}`,
          createdAt: booking.createdAt,
        })),
        skipDuplicates: true,
      });
    }
    console.info(
      `${slug}: ${trips.length} trips, ${bookings.length} bookings and matching passengers, seats, payments, commissions and ledger rows`,
    );
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
