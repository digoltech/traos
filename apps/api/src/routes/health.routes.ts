import { Router } from "express";
import { getHealth } from "../controllers/health.controller.js";

export const healthRouter = Router();
healthRouter.get("/", getHealth);
healthRouter.get("/live", (_request, response) => {
  response.json({ success: true, message: "API process is running" });
});
