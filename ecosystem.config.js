module.exports = {
  apps: [
    {
      name: "travos-web",
      cwd: "./apps/web",
      script: "bun",
      args: "run start -p 3105",
      env: {
        NODE_ENV: "production",
        HOSTNAME: "127.0.0.1",
        // Dashboard session checks and server-rendered data must reach the API below.
        API_INTERNAL_URL: "http://127.0.0.1:4105",
      },
    },
    {
      name: "travos-api",
      cwd: "./apps/api",
      script: "bun",
      args: "run start", // or "src/index.ts" if you run TS directly
      env: { NODE_ENV: "production", PORT: 4105 },
    },
  ],
};
