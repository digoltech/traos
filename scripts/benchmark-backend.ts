import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const apiUrl = process.env.PERF_API_URL ?? "http://localhost:4001";
const databaseUrl = process.env.DATABASE_URL;
const samples = Number(process.env.PERF_SAMPLES ?? 15);
const output = process.env.PERF_OUTPUT;
if (
  new URL(apiUrl).hostname !== "localhost" ||
  !databaseUrl ||
  !output ||
  !Number.isInteger(samples) ||
  samples < 5 ||
  samples > 20
)
  throw new Error(
    "Set a localhost PERF_API_URL, DATABASE_URL, PERF_OUTPUT and 5–20 PERF_SAMPLES",
  );
const target = new URL(databaseUrl);
if (
  target.hostname !== "127.0.0.1" ||
  target.port !== "5434" ||
  target.pathname !== "/tours_perf"
)
  throw new Error(
    "Benchmark requires the isolated localhost:5434/tours_perf database",
  );

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});
const password = process.env.PERF_PASSWORD ?? "AOnePhase2!2026";
type Result = {
  path: string;
  role: string;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  bytes: number;
  samples: number;
};

function percentile(values: number[], fraction: number) {
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.ceil(sorted.length * fraction) - 1]);
}

async function login(email: string) {
  const response = await fetch(`${apiUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost:3001",
    },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) throw new Error(`${email} login: HTTP ${response.status}`);
  const cookie = response.headers.get("set-cookie")?.split(";")[0];
  if (!cookie) throw new Error(`${email} login returned no session cookie`);
  return cookie;
}

async function measure(
  path: string,
  role: string,
  cookie: string,
): Promise<Result> {
  const request = () =>
    fetch(`${apiUrl}/api${path}`, { headers: { Cookie: cookie } });
  const warm = await request();
  if (!warm.ok) throw new Error(`${path}: warm request HTTP ${warm.status}`);
  await warm.arrayBuffer();
  const timings: number[] = [];
  let bytes = 0;
  for (let index = 0; index < samples; index++) {
    const start = performance.now();
    const response = await request();
    const body = await response.arrayBuffer();
    if (!response.ok)
      throw new Error(`${path}: sample HTTP ${response.status}`);
    bytes = body.byteLength;
    timings.push(performance.now() - start);
  }
  return {
    path,
    role,
    p50Ms: percentile(timings, 0.5),
    p95Ms: percentile(timings, 0.95),
    maxMs: Math.round(Math.max(...timings)),
    bytes,
    samples,
  };
}

try {
  const trip = await prisma.trip.findFirstOrThrow({
    where: {
      id: { startsWith: "perf-trip-agency-a-" },
      departureTime: { gt: new Date() },
    },
    include: { route: true },
    orderBy: { departureTime: "asc" },
  });
  const owner = await login("agency.admin.a@aone.local");
  const platform = await login("super.admin@aone.local");
  const ownerPaths = [
    "/auth/me",
    "/bookings/summary",
    "/trips?limit=20",
    "/bookings?limit=20",
    `/bookings/search?source=${encodeURIComponent(trip.route.source)}&destination=${encodeURIComponent(trip.route.destination)}&date=${trip.travelDate.toISOString().slice(0, 10)}`,
    `/bookings/trips/${trip.id}/seats`,
    "/customers?limit=20",
    "/finance/reports",
    "/notifications",
  ];
  const results: Result[] = [];
  for (const path of ownerPaths) {
    const result = await measure(path, "owner", owner);
    results.push(result);
    console.info(
      `${result.role} ${result.path}: p50=${result.p50Ms}ms p95=${result.p95Ms}ms bytes=${result.bytes}`,
    );
  }
  const from = new Date(Date.now() - 90 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const to = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10);
  for (const path of [
    `/admin/reports?section=bookings&from=${from}&to=${to}`,
    "/admin/reports/options",
  ]) {
    const result = await measure(path, "platform", platform);
    results.push(result);
    console.info(
      `${result.role} ${result.path}: p50=${result.p50Ms}ms p95=${result.p95Ms}ms bytes=${result.bytes}`,
    );
  }
  const concurrentPath = "/finance/reports";
  const started = performance.now();
  const concurrent = await Promise.all(
    Array.from({ length: 6 }, () =>
      fetch(`${apiUrl}/api${concurrentPath}`, { headers: { Cookie: owner } }),
    ),
  );
  const concurrentMs = Math.round(performance.now() - started);
  if (concurrent.some((response) => !response.ok))
    throw new Error("Concurrent finance requests failed");
  await Promise.all(concurrent.map((response) => response.arrayBuffer()));
  await Bun.write(
    output,
    JSON.stringify(
      {
        measuredAt: new Date().toISOString(),
        apiUrl,
        database: "isolated-local-postgres-17",
        samples,
        results,
        concurrentFinance: { requests: 6, totalMs: concurrentMs },
      },
      null,
      2,
    ),
  );
  console.info(
    `Six concurrent finance requests: ${concurrentMs}ms total. Wrote ${output}`,
  );
} finally {
  await prisma.$disconnect();
}
