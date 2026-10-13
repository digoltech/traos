import { PrismaClient, RecordStatus } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { config as loadEnv } from "dotenv";

loadEnv({ path: [".env", "apps/api/.env"] });

const databaseUrl = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.SUPER_ADMIN_PASSWORD;
const firstName = process.env.SUPER_ADMIN_FIRST_NAME?.trim() || "Platform";
const lastName = process.env.SUPER_ADMIN_LAST_NAME?.trim() || "Owner";

if (!databaseUrl) throw new Error("DATABASE_URL or DIRECT_URL is required");
if (!email || !/^\S+@\S+\.\S+$/.test(email))
  throw new Error("SUPER_ADMIN_EMAIL must be a valid email address");
if (
  !password ||
  password.length < 12 ||
  !/[a-z]/.test(password) ||
  !/[A-Z]/.test(password) ||
  !/\d/.test(password) ||
  !/[^A-Za-z0-9]/.test(password)
)
  throw new Error(
    "SUPER_ADMIN_PASSWORD must be at least 12 characters with upper, lower, number, and symbol",
  );

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

async function main() {
  const existingAdmins = await prisma.user.findMany({
    where: { role: { code: "SUPER_ADMIN" } },
    select: { email: true },
  });
  if (existingAdmins.some((admin) => admin.email === email)) {
    console.info(`Platform owner ${email} already exists; no changes made.`);
    return;
  }
  if (existingAdmins.length > 0)
    throw new Error(
      "A platform owner already exists. This bootstrap command permits one owner only.",
    );

  const role = await prisma.role.upsert({
    where: { code: "SUPER_ADMIN" },
    update: {
      name: "Super Admin",
      scope: "PLATFORM",
      isSystem: true,
      agencyId: null,
    },
    create: {
      code: "SUPER_ADMIN",
      name: "Super Admin",
      scope: "PLATFORM",
      isSystem: true,
    },
  });
  await prisma.user.create({
    data: {
      email,
      passwordHash: await Bun.password.hash(password, {
        algorithm: "argon2id",
      }),
      firstName,
      lastName,
      roleId: role.id,
      agencyId: null,
      branchId: null,
      status: RecordStatus.ACTIVE,
      onboardingCompleted: true,
      emailVerifiedAt: new Date(),
    },
  });
  console.info(`Created platform owner ${email}.`);
}

main().finally(() => prisma.$disconnect());
