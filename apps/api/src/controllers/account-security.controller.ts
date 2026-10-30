import type { Request, Response } from "express";
import { z } from "zod";
import { sendError } from "../utils/api-response.js";
import { clearAuthCookie, setAuthCookie } from "../utils/cookies.js";
import {
  securityStatus,
  startEmailChange,
  finishEmailChange,
  startPasswordChange,
  finishPasswordChange,
  startMfa,
  finishMfa,
  startDisableMfa,
  finishDisableMfa,
  finishLoginMfa,
} from "../services/account-security.service.js";

const code = z.string().regex(/^(\d{6}|[a-f0-9]{32})$/);
const token = z.string().regex(/^[a-f0-9]{64}$/);
const password = z
  .string()
  .min(12)
  .max(256)
  .regex(/[a-z]/)
  .regex(/[A-Z]/)
  .regex(/[0-9]/)
  .regex(/[^A-Za-z0-9]/);
const method = z.enum(["EMAIL", "AUTHENTICATOR"]);
const actions = {
  "email/start": {
    schema: z.object({ email: z.email(), password: z.string().min(1).max(256) }),
    run: (id: string, input: { email: string; password: string }) =>
      startEmailChange(id, input.email, input.password),
  },
  "email/confirm": {
    schema: z.object({ token, code }),
    run: (id: string, input: { token: string; code: string }) =>
      finishEmailChange(id, input.token, input.code),
  },
  "password/start": {
    schema: z.object({}),
    run: (id: string) => startPasswordChange(id),
  },
  "password/confirm": {
    schema: z.object({ token, code, password }),
    run: (
      id: string,
      input: { token: string; code: string; password: string },
    ) => finishPasswordChange(id, input.token, input.code, input.password),
  },
  "mfa/start": {
    schema: z.object({ password: z.string().min(1).max(256), method }),
    run: (
      id: string,
      input: { password: string; method: "EMAIL" | "AUTHENTICATOR" },
    ) => startMfa(id, input.password, input.method),
  },
  "mfa/confirm": {
    schema: z.object({ token, code, method }),
    run: (
      id: string,
      input: { token: string; code: string; method: "EMAIL" | "AUTHENTICATOR" },
    ) => finishMfa(id, input.token, input.code, input.method),
  },
  "mfa/disable/start": {
    schema: z.object({ password: z.string().min(1).max(256) }),
    run: (id: string, input: { password: string }) =>
      startDisableMfa(id, input.password),
  },
  "mfa/disable/confirm": {
    schema: z.object({ token, code }),
    run: (id: string, input: { token: string; code: string }) =>
      finishDisableMfa(id, input.token, input.code),
  },
} as const;

export async function accountSecurityStatus(req: Request, res: Response) {
  res.json({ success: true, data: await securityStatus(req.auth!.userId) });
}
export async function accountSecurityAction(req: Request, res: Response) {
  const action = req.params.action as keyof typeof actions;
  const selected = actions[action];
  if (!selected)
    return sendError(res, 404, "NOT_FOUND", "Security action not found");
  const parsed = selected.schema.safeParse(req.body);
  if (!parsed.success)
    return sendError(
      res,
      400,
      "INVALID_REQUEST",
      "Check the security details and try again",
    );
  try {
    // The route maps only known actions; each service also checks challenge ownership.
    const data = await (
      selected.run as (
        id: string,
        input: typeof parsed.data,
      ) => Promise<unknown>
    )(req.auth!.userId, parsed.data);
    if (action.endsWith("confirm")) clearAuthCookie(res);
    return res.json({ success: true, data: data ?? {} });
  } catch (error) {
    const item = error as { statusCode?: number; code?: string };
    return sendError(
      res,
      item.statusCode ?? 500,
      item.code ?? "SECURITY_ACTION_FAILED",
      error instanceof Error ? error.message : "Security action failed",
    );
  }
}
export async function accountMfaLogin(req: Request, res: Response) {
  const parsed = z.object({ token, code }).safeParse(req.body);
  if (!parsed.success)
    return sendError(res, 400, "INVALID_REQUEST", "Enter a valid code");
  try {
    const result = await finishLoginMfa(parsed.data.token, parsed.data.code);
    setAuthCookie(res, result.token, "CUSTOMER");
    return res.json({ success: true, data: { user: result.user } });
  } catch (error) {
    const item = error as { statusCode?: number; code?: string };
    return sendError(
      res,
      item.statusCode ?? 400,
      item.code ?? "INVALID_CHALLENGE",
      "Code is invalid or expired",
    );
  }
}
