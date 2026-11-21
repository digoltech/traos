import { Router } from "express";
import { authenticate, requirePermission } from "../middleware/auth.js";
import * as controller from "../controllers/finance.controller.js";

export const financeRouter = Router();
financeRouter.use(["/finance", "/bookings"], authenticate);
financeRouter.get(
  "/finance/people",
  requirePermission("finance:read"),
  controller.people,
);
financeRouter.get(
  "/finance/settings",
  requirePermission("finance:read"),
  controller.settings,
);
financeRouter.put(
  "/finance/settings",
  requirePermission("finance:settings"),
  controller.settings,
);
financeRouter.get(
  "/finance/bookings/pnr/:pnr",
  requirePermission("finance:read"),
  controller.bookingFinance,
);
financeRouter.get(
  "/bookings/:id/cancellation-quote",
  requirePermission("finance:cancel"),
  controller.cancellationQuote,
);
financeRouter.post(
  "/bookings/:id/payments",
  requirePermission("finance:payment"),
  controller.payment,
);
financeRouter.post(
  "/bookings/:id/cancel",
  requirePermission("finance:cancel"),
  controller.cancellation,
);
financeRouter.post(
  "/bookings/:id/refunds",
  requirePermission("finance:refund"),
  controller.refund,
);
financeRouter.post(
  "/finance/settlements",
  requirePermission("finance:settlement"),
  controller.settlement,
);
financeRouter.get("/finance/commissions", requirePermission("finance:read"), controller.commissionReport);
financeRouter.get("/finance/commissions/settlements", requirePermission("finance:read"), controller.commissionHistory);
financeRouter.post("/finance/commissions/preview", requirePermission("finance:settlement"), controller.commissionPreview);
financeRouter.post("/finance/commissions/settlements", requirePermission("finance:settlement"), controller.commissionSettle);
financeRouter.get(
  "/finance/ledger",
  requirePermission("finance:read"),
  controller.ledger,
);
financeRouter.get("/finance/ledger/:id", requirePermission("finance:read"), controller.ledgerRecord);
financeRouter.get(
  "/finance/cancellations",
  requirePermission("finance:read"),
  controller.cancellationActivity,
);
financeRouter.get(
  "/finance/reports",
  requirePermission("finance:read"),
  controller.reports,
);
financeRouter.get(
  "/finance/reports/export/:format",
  requirePermission("finance:read"),
  controller.exportReport,
);
