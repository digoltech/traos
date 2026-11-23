import { readFileSync } from "node:fs";
import { discoverSecurityRoutes } from "../apps/api/src/security/route-inventory";

const expected = JSON.parse(
  readFileSync("docs/security-route-inventory.json", "utf8"),
);
const actual = discoverSecurityRoutes();
if (JSON.stringify(actual) !== JSON.stringify(expected)) {
  console.error(
    "Security route inventory is stale. Review the route changes and update docs/security-route-inventory.json.",
  );
  process.exit(1);
}
console.info(`Security route inventory matches ${actual.length} routes.`);
