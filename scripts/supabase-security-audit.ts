import { config as loadEnv } from "dotenv";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

loadEnv({ path: "apps/api/.env", quiet: true });
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required for a read-only audit");
const connection = new URL(url);
if (process.env.DATABASE_CA_PATH)
  connection.searchParams.set("sslrootcert", process.env.DATABASE_CA_PATH);
const tlsRequested = process.argv.includes("--tls");
const strict = process.argv.includes("--strict");
if (tlsRequested) connection.searchParams.set("sslmode", "require");

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: connection.toString() }),
});
try {
  const tables = await prisma.$queryRaw<
    Array<{
      tablename: string;
      rowsecurity: boolean;
      anon_select: boolean;
      anon_write: boolean;
      authenticated_select: boolean;
      authenticated_write: boolean;
    }>
  >`
    SELECT tablename, rowsecurity,
      has_table_privilege('anon', format('%I.%I', schemaname, tablename), 'SELECT') AS anon_select,
      has_table_privilege('anon', format('%I.%I', schemaname, tablename), 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS anon_write,
      has_table_privilege('authenticated', format('%I.%I', schemaname, tablename), 'SELECT') AS authenticated_select,
      has_table_privilege('authenticated', format('%I.%I', schemaname, tablename), 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS authenticated_write
    FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename
  `;
  const ssl = await prisma.$queryRaw<
    Array<{ ssl: boolean }>
  >`SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()`;
  const role = await prisma.$queryRaw<
    Array<{
      name: string;
      superuser: boolean;
      createRole: boolean;
      createDb: boolean;
      bypassRls: boolean;
      schemaCreate: boolean;
      ownedTables: number;
    }>
  >`
    SELECT rolname AS name, rolsuper AS "superuser", rolcreaterole AS "createRole",
      rolcreatedb AS "createDb", rolbypassrls AS "bypassRls",
      has_schema_privilege(current_user, 'public', 'CREATE') AS "schemaCreate",
      (SELECT count(*)::int FROM pg_tables WHERE schemaname = 'public' AND tableowner = current_user) AS "ownedTables"
    FROM pg_roles WHERE rolname = current_user
  `;
  const exposedSequences = await prisma.$queryRaw<Array<{ name: string }>>`
    SELECT sequencename AS name FROM pg_sequences WHERE schemaname = 'public'
    AND (has_sequence_privilege('anon', format('%I.%I', schemaname, sequencename), 'USAGE,SELECT,UPDATE')
      OR has_sequence_privilege('authenticated', format('%I.%I', schemaname, sequencename), 'USAGE,SELECT,UPDATE'))
  `;
  const privilegedMemberships = await prisma.$queryRaw<Array<{ name: string }>>`
    WITH RECURSIVE memberships AS (
      SELECT roleid FROM pg_auth_members WHERE member = (SELECT oid FROM pg_roles WHERE rolname = current_user)
      UNION
      SELECT parent.roleid FROM pg_auth_members parent JOIN memberships child ON parent.member = child.roleid
    )
    SELECT role.rolname AS name FROM memberships
    JOIN pg_roles role ON role.oid = memberships.roleid
    WHERE role.rolsuper OR role.rolcreaterole OR role.rolcreatedb OR role.rolbypassrls
      OR has_schema_privilege(role.oid, 'public', 'CREATE')
      OR EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tableowner = role.rolname)
  `;
  const requiredTenantConstraints = [
    "User_branch_requires_agency_check",
    "User_branchId_agencyId_fkey",
    "Bus_branchId_agencyId_fkey",
    "Driver_branchId_agencyId_fkey",
    "Trip_branchId_agencyId_fkey",
    "Trip_routeId_agencyId_fkey",
    "Trip_busId_agencyId_branchId_fkey",
    "Trip_driverId_agencyId_branchId_fkey",
    "Booking_tripId_agencyId_branchId_fkey",
  ];
  const tenantConstraints = await prisma.$queryRaw<Array<{ name: string }>>`
    SELECT conname AS name FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace AND convalidated AND contype IN ('f', 'c')
  `;
  const missingTenantConstraints = requiredTenantConstraints.filter(
    (name) => !tenantConstraints.some((constraint) => constraint.name === name),
  );
  const defaultDataApiGrants = await prisma.$queryRaw<
    Array<{
      schemaName: string;
      owner: string;
      grantee: string;
      objectType: string;
      privileges: string[];
    }>
  >`
    SELECT COALESCE(namespace.nspname, '*') AS "schemaName", owner.rolname AS owner,
      COALESCE(grantee.rolname, 'PUBLIC') AS grantee, defaults.defaclobjtype::text AS "objectType",
      array_agg(DISTINCT acl.privilege_type ORDER BY acl.privilege_type) AS privileges
    FROM pg_default_acl AS defaults
    LEFT JOIN pg_namespace AS namespace ON namespace.oid = defaults.defaclnamespace
    CROSS JOIN LATERAL aclexplode(defaults.defaclacl) AS acl
    JOIN pg_roles AS owner ON owner.oid = defaults.defaclrole
    LEFT JOIN pg_roles AS grantee ON grantee.oid = acl.grantee
    WHERE (grantee.rolname IN ('anon', 'authenticated') OR acl.grantee = 0)
      AND defaults.defaclobjtype IN ('r', 'S')
      AND (defaults.defaclnamespace = 0 OR namespace.nspname = 'public')
    GROUP BY namespace.nspname, owner.rolname, grantee.rolname, defaults.defaclobjtype
  `;
  const exposed = tables.filter(
    (table) =>
      table.anon_select ||
      table.anon_write ||
      table.authenticated_select ||
      table.authenticated_write,
  );
  const verifiedTlsConfigured =
    connection.searchParams.get("sslmode") === "verify-full" &&
    Boolean(connection.searchParams.get("sslrootcert"));
  const privilegedRuntimeRole = Boolean(
    role[0]?.superuser ||
    role[0]?.createRole ||
    role[0]?.createDb ||
    role[0]?.bypassRls ||
    role[0]?.schemaCreate ||
    role[0]?.ownedTables ||
    privilegedMemberships.length,
  );
  console.info(
    JSON.stringify(
      {
        supabaseHost:
          connection.hostname.endsWith(".supabase.com") ||
          connection.hostname.endsWith(".supabase.co"),
        tlsRequested,
        strict,
        publicTableCount: tables.length,
        tlsConnection: ssl[0]?.ssl ?? false,
        verifiedTlsConfigured,
        runtimeRole: role[0] ?? null,
        privilegedRuntimeRole,
        privilegedMemberships,
        exposedTables: exposed,
        exposedSequences,
        defaultDataApiGrants,
        missingTenantConstraints,
      },
      null,
      2,
    ),
  );
  if (
    exposed.length ||
    exposedSequences.length ||
    defaultDataApiGrants.length ||
    !ssl[0]?.ssl ||
    (strict &&
      (!verifiedTlsConfigured ||
        privilegedRuntimeRole ||
        missingTenantConstraints.length))
  )
    process.exitCode = 1;
} catch (error) {
  const detail = String(error);
  const cause = (
    error as {
      meta?: {
        driverAdapterError?: {
          cause?: { originalCode?: string; originalMessage?: string };
        };
      };
    }
  ).meta?.driverAdapterError?.cause;
  console.error(
    JSON.stringify({
      auditFailed: true,
      databaseCode: cause?.originalCode,
      databaseMessage: cause?.originalMessage,
      certificateError: /certificate|self.signed|CERT_/i.test(detail),
      connectionError: /connect|ECONN|timeout/i.test(detail),
    }),
  );
  process.exitCode = 2;
} finally {
  await prisma.$disconnect();
}
