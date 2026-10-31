import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { sendError } from "../utils/api-response.js";

export const WALKTHROUGH_VERSION = 1;
const outcomeSchema = z
  .object({ outcome: z.enum(["COMPLETED", "SKIPPED"]) })
  .strict();

export async function saveWalkthroughOutcome(
  request: Request,
  response: Response,
) {
  const parsed = outcomeSchema.safeParse(request.body);
  if (!parsed.success) {
    return sendError(
      response,
      400,
      "INVALID_REQUEST",
      "Choose a valid walkthrough outcome",
    );
  }
  const user = await prisma.user.update({
    where: { id: request.auth!.userId },
    data: {
      walkthroughVersion: WALKTHROUGH_VERSION,
      walkthroughOutcome: parsed.data.outcome,
    },
    select: { walkthroughVersion: true, walkthroughOutcome: true },
  });
  return response.json({ success: true, data: user });
}
