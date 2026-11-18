import type { Request, Response } from "express";
import { z } from "zod";
import { searchWorkspace } from "../services/global-search.service.js";
import { sendError } from "../utils/api-response.js";

const querySchema = z.object({ q: z.string().trim().min(2).max(100) });

export async function globalSearchController(request: Request, response: Response) {
  try {
    const { q } = querySchema.parse(request.query);
    return response.json({ success: true, data: await searchWorkspace(request.auth!, q) });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(response, 400, "INVALID_REQUEST", "Search query must contain 2 to 100 characters");
    const item = error as { statusCode?: number; code?: string };
    return sendError(response, item.statusCode ?? 500, item.code ?? "INTERNAL_SERVER_ERROR", error instanceof Error ? error.message : "Search failed");
  }
}
