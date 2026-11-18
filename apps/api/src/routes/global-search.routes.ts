import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { globalSearchController } from "../controllers/global-search.controller.js";

export const globalSearchRouter = Router();
globalSearchRouter.get("/search", authenticate, globalSearchController);
