import { config } from "dotenv";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

config({ path: "apps/api/.env" });
const connection = process.env.DATABASE_URL;
if (!connection) throw new Error("DATABASE_URL is required");
const strict = process.argv.includes("--strict");
const url = new URL(connection);
const tlsConfigured =
  url.searchParams.get("sslmode") === "verify-full" &&
  Boolean(url.searchParams.get("sslrootcert"));
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: connection }),
});
type Count = { count: bigint };
try {
  const [ssl, role, currentGrants, sequenceGrants, futureGrants] =
    await Promise.all([
      prisma.$queryRaw<
        Array<{ ssl: boolean }>
      >`SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()`,
      prisma.$queryRaw<
        Array<{
          rolsuper: boolean;
          rolbypassrls: boolean;
          rolcreatedb: boolean;
          rolcreaterole: boolean;
        }>
      >`
      SELECT rolsuper, rolbypassrls, rolcreatedb, rolcreaterole
      FROM pg_roles WHERE rolname = current_user`,
      prisma.$queryRaw<Count[]>`
      SELECT count(*)::bigint AS count FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_roles r ON r.rolname IN ('anon', 'authenticated')
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm')
        AND (has_table_privilege(r.oid, c.oid, 'SELECT')
          OR has_table_privilege(r.oid, c.oid, 'INSERT')
          OR has_table_privilege(r.oid, c.oid, 'UPDATE')
          OR has_table_privilege(r.oid, c.oid, 'DELETE'))`,
      prisma.$queryRaw<Count[]>`
      SELECT count(*)::bigint AS count FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_roles r ON r.rolname IN ('anon', 'authenticated')
      WHERE n.nspname = 'public' AND c.relkind = 'S'
        AND (has_sequence_privilege(r.oid, c.oid, 'USAGE')
          OR has_sequence_privilege(r.oid, c.oid, 'SELECT')
          OR has_sequence_privilege(r.oid, c.oid, 'UPDATE'))`,
      prisma.$queryRaw<Count[]>`
      SELECT count(*)::bigint AS count FROM pg_default_acl d
      LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace
      CROSS JOIN LATERAL aclexplode(d.defaclacl) acl
      LEFT JOIN pg_roles r ON r.oid = acl.grantee
      WHERE (n.nspname = 'public' OR d.defaclnamespace = 0) AND d.defaclobjtype IN ('r', 'S')
        AND (acl.grantee = 0 OR r.rolname IN ('anon', 'authenticated'))`,
    ]);
  const privileged = role[0] && Object.values(role[0]).some(Boolean);
  const failures = [
    !tlsConfigured && "connection URL lacks verify-full and sslrootcert",
    !ssl[0]?.ssl && "current database connection is not using TLS",
    privileged && "runtime database role has elevated privileges",
    Number(currentGrants[0]?.count ?? 0) > 0 &&
      "anon/authenticated can access public objects",
    Number(sequenceGrants[0]?.count ?? 0) > 0 &&
      "anon/authenticated can access public sequences",
    Number(futureGrants[0]?.count ?? 0) > 0 &&
      "future public objects grant anon/authenticated/PUBLIC access",
  ].filter(Boolean);
  console.info(
    `Database security audit: TLS=${Boolean(ssl[0]?.ssl)}, restrictedRole=${!privileged}, exposedObjects=${currentGrants[0]?.count ?? 0}, exposedSequences=${sequenceGrants[0]?.count ?? 0}, unsafeDefaults=${futureGrants[0]?.count ?? 0}`,
  );
  for (const failure of failures) console.error(`- ${failure}`);
  if (strict && failures.length) process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
