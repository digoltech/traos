import { readFileSync, writeFileSync } from "node:fs";
import { discoverSecurityRoutes } from "../apps/api/src/security/route-inventory.js";

const path = "docs/security-release-evidence.json";
const scenarios = [
  "authorized",
  "unauthenticated",
  "forbiddenRole",
  "foreignAgency",
  "foreignBranch",
  "malformedInput",
  "rateLimit",
] as const;
const gates = [
  "independentPenetrationTestAndRetest",
  "approvedLegalContent",
  "billingAndEmailFlows",
  "mobileAndDesktopBrowserFlows",
  "availabilityAlerts",
  "backupRestore",
  "rollbackRehearsal",
  "controlledLoadTest",
  "strictSupabaseAudit",
  "dependencyReview",
] as const;
type Result = {
  status: "pass" | "not-applicable";
  evidence: string;
  reason?: string;
} | null;
type RouteEvidence = {
  method: string;
  path: string;
  scenarios: Record<string, Result>;
};
type Evidence = {
  candidateReference: string | null;
  stagingOrigin: string | null;
  gates: Record<string, Result>;
  routes: RouteEvidence[];
};
const routes = discoverSecurityRoutes();
if (process.argv.includes("--init")) {
  const template: Evidence = {
    candidateReference: null,
    stagingOrigin: null,
    gates: Object.fromEntries(gates.map((gate) => [gate, null])),
    routes: routes.map(({ method, path }) => ({
      method,
      path,
      scenarios: Object.fromEntries(
        scenarios.map((scenario) => [scenario, null]),
      ),
    })),
  };
  // wx prevents overwriting evidence already entered by an operator/tester.
  writeFileSync(path, JSON.stringify(template, null, 2) + "\n", { flag: "wx" });
  console.info(`Created ${path}; all unverified checks remain pending.`);
} else {
  const evidence = JSON.parse(readFileSync(path, "utf8")) as Evidence;
  const failures: string[] = [];
  const valid = (result: Result | undefined, allowNotApplicable: boolean) =>
    Boolean(
      result &&
      result.evidence?.trim() &&
      (result.status === "pass" ||
        (allowNotApplicable &&
          result.status === "not-applicable" &&
          result.reason?.trim())),
    );
  if (!evidence.candidateReference?.trim())
    failures.push("Release candidate reference is missing");
  try {
    if (new URL(evidence.stagingOrigin ?? "").protocol !== "https:")
      throw new Error();
  } catch {
    failures.push("Isolated HTTPS staging origin is missing");
  }
  for (const gate of gates)
    if (!valid(evidence.gates?.[gate], false))
      failures.push(`Pending release gate: ${gate}`);
  const seen = new Set<string>();
  for (const entry of evidence.routes ?? []) {
    const key = `${entry.method} ${entry.path}`;
    if (seen.has(key)) failures.push(`Duplicate route evidence: ${key}`);
    seen.add(key);
  }
  for (const route of routes) {
    const entry = evidence.routes?.find(
      (entry) => entry.method === route.method && entry.path === route.path,
    );
    for (const scenario of scenarios) {
      // Authorization success and rate-limit proof cannot be waived. A public
      // route may legitimately lack a role/tenant denial, with a written reason.
      const canWaive =
        !["authorized", "rateLimit"].includes(scenario) &&
        (scenario !== "unauthenticated" || route.access === "public");
      if (!valid(entry?.scenarios?.[scenario], canWaive))
        failures.push(`${route.method} ${route.path}: pending ${scenario}`);
    }
  }
  for (const entry of evidence.routes ?? [])
    if (
      !routes.some(
        (route) => route.method === entry.method && route.path === entry.path,
      )
    )
      failures.push(`Stale route evidence: ${entry.method} ${entry.path}`);
  if (failures.length) {
    console.error(
      `${failures.length} security release checks remain unresolved.\n${failures.slice(0, 15).join("\n")}`,
    );
    process.exitCode = 1;
  } else
    console.info(
      `Evidence recorded for ${routes.length} routes and all release gates. Operator must match reports to the deployed candidate.`,
    );
}
