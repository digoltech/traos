const path = require("node:path");
const bunBinary =
  process.env.TRAOS_BUN_BIN || process.env.TRAVOS_BUN_BIN || "bun";
const webPort =
  process.env.TRAOS_WEB_PORT || process.env.TRAVOS_WEB_PORT || "3105";

module.exports = {
  apps: [
    {
      name: "travos-web",
      cwd: path.join(__dirname, "apps/web"),
      script: bunBinary,
      interpreter: "none",
      args: ["run", "start", "--hostname", "127.0.0.1", "--port", webPort],
      env: {
        NODE_ENV: "production",
        HOSTNAME: "127.0.0.1",
        // Dashboard session checks and server-rendered data must reach the API below.
        API_INTERNAL_URL: "http://127.0.0.1:4105",
      },
    },
    {
      name: "travos-api",
      cwd: path.join(__dirname, "apps/api"),
      script: bunBinary,
      interpreter: "none",
      args: ["run", "start"],
      env: {
        NODE_ENV: "production",
        PORT: 4105,
      },
    },
  ],
};
