// Operator-only recovery. Never expose this command through an HTTP handler.
import { config as loadEnv } from "dotenv";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
loadEnv({ path: [".env", "apps/api/.env"] });
const email = process.argv[2]?.trim().toLowerCase();
if (!email || !process.argv.includes("--ownership-verified"))
  throw new Error(
    "Usage: bun scripts/reset-admin-mfa.ts <email> --ownership-verified. Verify account ownership out of band before running.",
  );
const connectionString = process.env.DIRECT_URL;
if (!connectionString)
  throw new Error("An operator database connection (DIRECT_URL) is required");
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});
try {
  const user = await prisma.user.findUnique({
    where: { email },
    include: { role: true },
  });
  if (!user || user.role.code !== "SUPER_ADMIN" || user.status !== "ACTIVE")
    throw new Error("Active super-admin account not found");
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
    await tx.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await tx.adminChallenge.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    await tx.passwordResetOtp.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    await tx.adminCredential.deleteMany({ where: { userId: user.id } });
    await tx.adminAuthEvent.create({
      data: { userId: user.id, action: "OPERATOR_MFA_RESET" },
    });
  });
  console.info(
    "Admin sessions and MFA credentials revoked. The existing password is still required; next login requires new authenticator enrollment.",
  );
} finally {
  await prisma.$disconnect();
}
