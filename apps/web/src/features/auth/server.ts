import "server-only";

import { headers } from "next/headers";
import type { AuthUser } from "./types";
import { authDiagnostic } from "../../lib/auth-diagnostics";

const userHeader = "x-traos-auth-user";

export async function getRequestUser(): Promise<AuthUser | null> {
  const value = (await headers()).get(userHeader);
  authDiagnostic("page.user-header", { present: Boolean(value) });
  if (!value) return null;

  try {
    return JSON.parse(value) as AuthUser;
  } catch {
    authDiagnostic("page.invalid-user-header", {});
    return null;
  }
}
