const path = require("node:path");
const bunBinary = process.env.TRAVOS_BUN_BIN || "bun";
const webPort = process.env.TRAVOS_WEB_PORT || "3105";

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
        COOKIE_DOMAIN: process.env.COOKIE_DOMAIN || ".digoltech.com",
      },
    },
  ],
};
