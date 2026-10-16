import { Router } from "express";
import { authenticate, requireRole } from "../middleware/auth.js";
import {
  platformReport,
  platformReportCsv,
  platformReportOptions,
} from "../controllers/platform-reports.controller.js";

export const platformReportsRouter = Router();
platformReportsRouter.get(
  "/admin/reports",
  authenticate,
  requireRole("SUPER_ADMIN"),
  platformReport,
);
platformReportsRouter.get(
  "/admin/reports/export.csv",
  authenticate,
  requireRole("SUPER_ADMIN"),
  platformReportCsv,
);
platformReportsRouter.get(
  "/admin/reports/options",
  authenticate,
  requireRole("SUPER_ADMIN"),
  platformReportOptions,
);
