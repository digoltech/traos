import { readFileSync } from "node:fs";
import { discoverSecurityRoutes } from "../apps/api/src/security/route-inventory";

type Evidence = { result: "pass" | "not_applicable"; evidence: string };
type Route = {
  method: string;
  path: string;
  scenarios: Record<string, Evidence | null>;
};
type Release = {
  candidateReference: string | null;
  stagingOrigin: string | null;
  gates: Record<string, Evidence | null>;
  routes: Route[];
};
const release = JSON.parse(
  readFileSync("docs/security-release-evidence.json", "utf8"),
) as Release;
const pending: string[] = [];
const valid = (entry: Evidence | null) =>
  entry &&
  ["pass", "not_applicable"].includes(entry.result) &&
  typeof entry.evidence === "string" &&
  entry.evidence.trim().length > 0;

if (!/^[a-f0-9]{40}$/.test(release.candidateReference ?? ""))
  pending.push("40-character candidate commit SHA");
if (!release.stagingOrigin?.startsWith("https://"))
  pending.push("HTTPS staging origin");
for (const [name, evidence] of Object.entries(release.gates))
  if (!valid(evidence) || evidence?.result !== "pass")
    pending.push(`gate: ${name}`);

const discovered = new Set(
  discoverSecurityRoutes().map((route) => `${route.method} ${route.path}`),
);
const recorded = new Set(
  release.routes.map((route) => `${route.method} ${route.path}`),
);
for (const key of discovered)
  if (!recorded.has(key)) pending.push(`unrecorded route: ${key}`);
for (const key of recorded)
  if (!discovered.has(key)) pending.push(`stale route: ${key}`);
for (const route of release.routes)
  for (const [scenario, evidence] of Object.entries(route.scenarios))
    if (!valid(evidence))
      pending.push(`${route.method} ${route.path}: ${scenario}`);

if (pending.length) {
  console.error(
    `Release blocked: ${pending.length} evidence items remain incomplete.`,
  );
  for (const item of pending.slice(0, 30)) console.error(`- ${item}`);
  if (pending.length > 30) console.error(`... and ${pending.length - 30} more`);
  process.exit(1);
}
console.info(`Release evidence complete for ${release.routes.length} routes.`);
