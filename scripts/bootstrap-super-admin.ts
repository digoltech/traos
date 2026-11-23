import { config } from "dotenv";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

config({ path: "apps/api/.env" });
const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.SUPER_ADMIN_PASSWORD;
const firstName = process.env.SUPER_ADMIN_FIRST_NAME?.trim() || "Platform";
const lastName = process.env.SUPER_ADMIN_LAST_NAME?.trim() || "Owner";
const connection = process.env.DIRECT_URL;
if (!connection)
  throw new Error("DIRECT_URL is required for platform bootstrap");
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  throw new Error("SUPER_ADMIN_EMAIL must be a valid email address");
if (
  !password ||
  password.length < 12 ||
  !/[a-z]/.test(password) ||
  !/[A-Z]/.test(password) ||
  !/[0-9]/.test(password) ||
  !/[^a-zA-Z0-9]/.test(password)
)
  throw new Error(
    "SUPER_ADMIN_PASSWORD needs 12 characters, upper/lower case, a number, and a symbol",
  );
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: connection }),
});
try {
  const passwordHash = await Bun.password.hash(password, {
    algorithm: "argon2id",
  });
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(74021701)`;
    const existing = await tx.user.count({
      where: { role: { code: "SUPER_ADMIN" } },
    });
    if (existing)
      throw new Error(
        "A platform owner already exists; refusing to create another",
      );
    const role = await tx.role.upsert({
      where: { code: "SUPER_ADMIN" },
      update: {},
      create: {
        code: "SUPER_ADMIN",
        name: "Super Admin",
        scope: "PLATFORM",
        isSystem: true,
      },
    });
    await tx.user.create({
      data: {
        email,
        firstName,
        lastName,
        passwordHash,
        roleId: role.id,
        emailVerifiedAt: new Date(),
        onboardingCompleted: true,
      },
    });
  });
  console.info(
    "First platform owner created. Remove the bootstrap password from the shell environment.",
  );
} finally {
  await prisma.$disconnect();
}
