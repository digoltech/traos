import { createHmac, timingSafeEqual } from "node:crypto";

export type BillingAccess =
  "LEGACY" | "SETUP_REQUIRED" | "TRIAL" | "ACTIVE" | "GRACE" | "RESTRICTED";
export function addCalendarMonth(date: Date) {
  const next = new Date(date);
  const day = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const last = new Date(
    Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0),
  ).getUTCDate();
  next.setUTCDate(Math.min(day, last));
  return next;
}
export function validSignature(
  message: string | Buffer,
  signature: string,
  secret: string,
) {
  if (!/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(message).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}
export function billingAccess(
  subscription:
    | {
        billingProvider: string;
        currentAttemptId: string | null;
        trialEndsAt: Date | null;
        periodEndsAt: Date | null;
        cancelAt: Date | null;
        graceEndsAt: Date | null;
      }
    | null
    | undefined,
  now = new Date(),
): BillingAccess {
  if (!subscription || subscription.billingProvider === "LEGACY")
    return "LEGACY";
  if (!subscription.currentAttemptId) return "SETUP_REQUIRED";
  if (subscription.cancelAt && subscription.cancelAt <= now)
    return "RESTRICTED";
  if (subscription.trialEndsAt && subscription.trialEndsAt > now)
    return "TRIAL";
  if (subscription.periodEndsAt && subscription.periodEndsAt > now)
    return "ACTIVE";
  if (subscription.graceEndsAt && subscription.graceEndsAt > now)
    return "GRACE";
  return "RESTRICTED";
}
export const billingAllowsOperations = (access: BillingAccess) =>
  !["SETUP_REQUIRED", "RESTRICTED"].includes(access);
export function billingFailure(
  status: number,
  code: string,
  message: string,
): never {
  throw Object.assign(new Error(message), { statusCode: status, code });
}
