/** Read-only PostgreSQL snapshot. Requires an explicitly named staging host. */
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const connectionString = process.env.PERF_DATABASE_URL;
if (!connectionString)
  throw new Error("Set PERF_DATABASE_URL to a staging PostgreSQL URL");
const host = new URL(connectionString).hostname;
if (
  !process.env.PERF_STAGING_DB_HOST ||
  host !== process.env.PERF_STAGING_DB_HOST
)
  throw new Error(
    "PERF_STAGING_DB_HOST must match the staging database host exactly",
  );
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString, max: 1 }),
});
try {
  const [connections, tables, indexes] = await Promise.all([
    prisma.$queryRaw<Array<{ state: string | null; connections: bigint }>>`
      SELECT state, COUNT(*)::bigint AS connections FROM pg_stat_activity
      WHERE datname = current_database() GROUP BY state ORDER BY state`,
    prisma.$queryRaw<
      Array<{
        tableName: string;
        estimatedRows: bigint;
        sequentialScans: bigint;
        indexScans: bigint;
        bytes: bigint;
      }>
    >`
      SELECT relname AS "tableName", n_live_tup::bigint AS "estimatedRows",
        seq_scan::bigint AS "sequentialScans", idx_scan::bigint AS "indexScans",
        pg_total_relation_size(relid)::bigint AS bytes
      FROM pg_stat_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 30`,
    prisma.$queryRaw<
      Array<{ indexName: string; scans: bigint; bytes: bigint }>
    >`
      SELECT indexrelname AS "indexName", idx_scan::bigint AS scans,
        pg_relation_size(indexrelid)::bigint AS bytes
      FROM pg_stat_user_indexes ORDER BY pg_relation_size(indexrelid) DESC LIMIT 30`,
  ]);
  let statements: Array<{
    queryId: string;
    calls: bigint;
    totalMs: number;
    meanMs: number;
  }> | null = null;
  try {
    statements = await prisma.$queryRaw`
      SELECT queryid::text AS "queryId", calls::bigint AS calls,
        total_exec_time::float8 AS "totalMs", mean_exec_time::float8 AS "meanMs"
      FROM pg_stat_statements WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
      ORDER BY total_exec_time DESC LIMIT 30`;
  } catch {
    // pg_stat_statements is optional or may be inaccessible to the staging role.
  }
  const output = {
    timestamp: new Date().toISOString(),
    targetHost: host,
    connections,
    tables,
    indexes,
    statements,
  };
  const serialized = JSON.stringify(
    output,
    (_key, value) => (typeof value === "bigint" ? Number(value) : value),
    2,
  );
  if (process.env.PERF_OUTPUT)
    await Bun.write(process.env.PERF_OUTPUT, serialized);
  console.log(serialized);
} finally {
  await prisma.$disconnect();
}
