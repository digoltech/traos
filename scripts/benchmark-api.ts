/** Read-only benchmark for a local or explicitly selected staging API. */
const base = process.env.PERF_BASE_URL ?? "http://127.0.0.1:4000";
const url = new URL(base);
const local = ["127.0.0.1", "localhost", "::1"].includes(url.hostname);
if (!local && url.hostname !== process.env.PERF_STAGING_HOST)
  throw new Error(
    "Remote benchmarks require PERF_STAGING_HOST matching PERF_BASE_URL exactly",
  );
if (!local && url.protocol !== "https:")
  throw new Error("Staging benchmarks require HTTPS");
const cookie = process.env.PERF_COOKIE;
if (!cookie)
  throw new Error("Set PERF_COOKIE to a non-production test session cookie");
const paths = (
  process.env.PERF_PATHS ??
  "/api/auth/me,/api/bookings/summary,/api/trips?page=1%26limit=20"
)
  .split(",")
  .map((path) => path.replaceAll("%26", "&").trim())
  .filter(Boolean);
for (const path of paths)
  if (!path.startsWith("/api/") || path.startsWith("//") || path.includes("#"))
    throw new Error(`Invalid benchmark path: ${path}`);
const samples = Number(process.env.PERF_SAMPLES ?? 30);
if (!Number.isInteger(samples) || samples < 30 || samples > 90)
  throw new Error("PERF_SAMPLES must be an integer from 30 to 90");
const levels = [1, 10, 30];
if (paths.length * samples * levels.length + paths.length > 300)
  throw new Error(
    "Workload exceeds the API's 300-request rate-limit window; benchmark fewer paths",
  );

type Sample = { ms: number; bytes: number; status: number };
async function request(path: string): Promise<Sample> {
  const started = performance.now();
  const response = await fetch(new URL(path, url), {
    headers: { Cookie: cookie! },
    redirect: "manual",
    signal: AbortSignal.timeout(30000),
  });
  const bytes = (await response.arrayBuffer()).byteLength;
  return { ms: performance.now() - started, bytes, status: response.status };
}
function percentile(values: number[], fraction: number) {
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.ceil(sorted.length * fraction) - 1] * 10) / 10;
}
const results = [];
for (const path of paths) {
  const warmup = await request(path);
  if (warmup.status !== 200)
    throw new Error(`${path} returned HTTP ${warmup.status} during warmup`);
  for (const concurrency of levels) {
    const samplesForLevel: Sample[] = [];
    for (let offset = 0; offset < samples; offset += concurrency) {
      const batch = Array.from(
        { length: Math.min(concurrency, samples - offset) },
        () => request(path),
      );
      samplesForLevel.push(...(await Promise.all(batch)));
    }
    const failures = samplesForLevel.filter((sample) => sample.status !== 200);
    results.push({
      path,
      concurrency,
      requests: samplesForLevel.length,
      p50Ms: percentile(
        samplesForLevel.map((sample) => sample.ms),
        0.5,
      ),
      p95Ms: percentile(
        samplesForLevel.map((sample) => sample.ms),
        0.95,
      ),
      maxMs:
        Math.round(
          Math.max(...samplesForLevel.map((sample) => sample.ms)) * 10,
        ) / 10,
      averageBytes: Math.round(
        samplesForLevel.reduce((sum, sample) => sum + sample.bytes, 0) /
          samplesForLevel.length,
      ),
      failures: failures.length,
      statuses: [...new Set(failures.map((sample) => sample.status))],
    });
    if (failures.length) break;
  }
}
const output = {
  timestamp: new Date().toISOString(),
  targetHost: url.hostname,
  samplesPerLevel: samples,
  results,
};
if (process.env.PERF_OUTPUT)
  await Bun.write(process.env.PERF_OUTPUT, JSON.stringify(output, null, 2));
console.log(JSON.stringify(output, null, 2));
if (results.some((result) => result.failures)) process.exitCode = 1;
