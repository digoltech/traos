import { readFileSync, writeFileSync } from "node:fs";
import { discoverSecurityRoutes } from "../apps/api/src/security/route-inventory.js";
import { format } from "prettier";

const path = "docs/security-route-inventory.json";
const inventory = await format(JSON.stringify(discoverSecurityRoutes()), {
  parser: "json",
});
if (process.argv.includes("--write")) {
  writeFileSync(path, inventory);
  console.info(`Wrote ${path}`);
} else {
  const saved = readFileSync(path, "utf8");
  if (saved !== inventory) {
    console.error(
      "Security route inventory changed. Review each route, then run bun scripts/check-security-routes.ts --write.",
    );
    process.exitCode = 1;
  } else
    console.info(
      `${discoverSecurityRoutes().length} security routes classified`,
    );
}
