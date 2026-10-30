import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { recordDatabaseQuery } from "./performance.js";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to initialize Prisma");
}

function positiveSetting(name: string, fallback: number) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1)
    throw new Error(`${name} must be a positive integer`);
  return value;
}

const client = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: databaseUrl,
    max: positiveSetting("DB_POOL_MAX", 10),
    connectionTimeoutMillis: positiveSetting("DB_CONNECTION_TIMEOUT_MS", 10000),
    idleTimeoutMillis: 30000,
  }),
  log: [{ emit: "event", level: "query" }],
});
const slowQueryMs = positiveSetting("DB_SLOW_QUERY_MS", 500);
client.$on("query", (event) => {
  // Never log SQL or parameters: queries may contain passenger/session information.
  if (event.duration >= slowQueryMs)
    console.warn(`[slow db] ${event.duration}ms`);
});
// Query extensions preserve the runtime client API. Keep the base type for
// services that accept either this client or a Prisma transaction client.
export const prisma = (
  process.env.PERF_DIAGNOSTICS === "1"
    ? client.$extends({
        query: {
          $allOperations: async ({ args, query }) => {
            const startedAt = performance.now();
            try {
              return await query(args);
            } finally {
              recordDatabaseQuery(performance.now() - startedAt);
            }
          },
        },
      })
    : client
) as PrismaClient;
