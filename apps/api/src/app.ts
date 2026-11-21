import { userDocumentsRouter } from "./routes/user-documents.routes.js";
import cors from "cors";
import express from "express";
import { busAssetStorageRoot } from "./services/bus-assets.service.js";
import { billingRouter, razorpayWebhook } from "./routes/billing.routes.js";
import { pushRouter } from "./routes/push.routes.js";
import helmet from "helmet";
import { environment } from "./config/env.js";
import { authRouter } from "./routes/auth.routes.js";
import { newsletterRouter } from "./routes/newsletter.routes.js";
import { contactRouter } from "./routes/contact.routes.js";
import { tenantRouter } from "./routes/tenant.routes.js";
import { managementRouter } from "./routes/management.routes.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { healthRouter } from "./routes/health.routes.js";
import { transportRouter } from "./routes/transport.routes.js";
import { bookingRouter } from "./routes/booking.routes.js";
import { financeRouter } from "./routes/finance.routes.js";
import { stage4Router } from "./routes/stage4.routes.js";
import { rolesRouter } from "./routes/roles.routes.js";
import { bulkRouter } from "./routes/bulk.routes.js";
import { requireSameOrigin } from "./middleware/csrf.js";
import { generalLimit, webhookLimit } from "./middleware/rate-limit.js";
import { auditPlatformMutation } from "./middleware/security-audit.js";
import { privacyRouter } from "./routes/privacy.routes.js";
import { platformReportsRouter } from "./routes/platform-reports.routes.js";
import { publicShareRouter } from "./routes/public-share.routes.js";

import { adminAuthRouter } from "./routes/admin-auth.routes.js";
import { globalSearchRouter } from "./routes/global-search.routes.js";
import { requestPerformance } from "./config/performance.js";
import compression from "compression";

export const app = express();
export default app;

app.disable("x-powered-by");
app.set("trust proxy", "loopback");
app.use(helmet());
app.use(
  compression({
    threshold: 1024,
    filter: (request, response) => {
      if (request.path.startsWith("/bus-assets")) return false;
      return compression.filter(request, response);
    },
  }),
);
app.use(
  "/bus-assets",
  express.static(busAssetStorageRoot, {
    dotfiles: "deny",
    index: false,
    fallthrough: false,
    maxAge: "1y",
    immutable: true,
    setHeaders(response) {
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      response.setHeader(
        "Cache-Control",
        "public, max-age=31536000, immutable",
      );
    },
  }),
);
app.use(cors({ origin: environment.CORS_ORIGIN, credentials: true }));
app.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  next();
});
app.post(
  "/api/webhooks/razorpay",
  webhookLimit,
  express.raw({ type: "application/json", limit: "2mb" }),
  razorpayWebhook,
);
app.use("/api", generalLimit);
app.use(requireSameOrigin);
app.use(express.json({ limit: "2mb" }));
app.use("/api", auditPlatformMutation);
app.use((request, response, next) => {
  const startedAt = performance.now();
  const metrics = { queries: 0, dbMs: 0 };
  response.on("finish", () => {
    const durationMs = Math.round(performance.now() - startedAt);
    // Route patterns keep invitation tokens, record IDs and query data out of logs.
    const routePattern =
      typeof request.route?.path === "string"
        ? request.route.path
        : "unmatched-route";
    const diagnostic =
      process.env.PERF_DIAGNOSTICS === "1"
        ? ` dbQueries=${metrics.queries} dbMs=${Math.round(metrics.dbMs)} rssMb=${Math.round(process.memoryUsage().rss / 1048576)}`
        : "";
    const message = `${request.method} ${routePattern} ${response.statusCode} ${durationMs}ms${diagnostic}`;
    if (durationMs >= 1000) console.warn(`[slow api] ${message}`);
    else console.info(`[api] ${message}`);
  });
  requestPerformance.run(metrics, next);
});
app.use("/api/health", healthRouter);
app.use("/api", publicShareRouter);
app.use("/api/super-admin/auth", adminAuthRouter);
app.use("/api", billingRouter);
app.use("/api/notifications/push", pushRouter);
app.use("/api", privacyRouter);
app.use("/api/auth", authRouter);
app.use("/api", globalSearchRouter);
app.use("/api/newsletter", newsletterRouter);
app.use("/api/contact", contactRouter);
app.use("/api/tenants", tenantRouter);
app.use("/api", managementRouter);
app.use("/api", platformReportsRouter);
app.use("/api", userDocumentsRouter);
app.use("/api", transportRouter);
app.use("/api", bookingRouter);
app.use("/api", financeRouter);
app.use("/api", stage4Router);
app.use("/api", rolesRouter);
app.use("/api", bulkRouter);
app.use(notFoundHandler);
app.use(errorHandler);
