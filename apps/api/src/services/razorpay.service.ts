import { environment } from "../config/env.js";
import { billingFailure } from "./billing-policy.js";

export type ProviderSubscription = {
  id: string;
  plan_id: string;
  status: string;
  customer_id?: string;
  start_at: number;
  current_start: number | null;
  current_end: number | null;
  charge_at?: number | null;
  ended_at?: number | null;
  paid_count: number;
  has_scheduled_changes?: boolean;
  notes?: Record<string, string>;
};
export type ProviderInvoice = {
  id: string;
  subscription_id?: string;
  payment_id?: string;
  status: string;
  amount: number;
  amount_paid: number;
  currency: string;
  paid_at: number | null;
  billing_start: number | null;
  billing_end: number | null;
  short_url?: string;
};
export function razorpayMode() {
  return environment.RAZORPAY_KEY_ID?.startsWith("rzp_live_") ? "live" : "test";
}
export function razorpayConfigured() {
  return Boolean(
    environment.RAZORPAY_KEY_ID &&
    environment.RAZORPAY_KEY_SECRET &&
    environment.RAZORPAY_WEBHOOK_SECRET,
  );
}
export async function razorpay<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  if (!razorpayConfigured())
    billingFailure(
      503,
      "BILLING_UNAVAILABLE",
      "Subscriptions are not configured yet. Please contact support.",
    );
  const response = await fetch(`https://api.razorpay.com/v1${path}`, {
    method,
    signal: AbortSignal.timeout(15000),
    headers: {
      Authorization: `Basic ${Buffer.from(`${environment.RAZORPAY_KEY_ID}:${environment.RAZORPAY_KEY_SECRET}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    // Never expose provider responses: they can contain customer/payment details.
    console.error(
      "Razorpay request failed",
      method,
      path.split("?")[0],
      response.status,
    );
    billingFailure(
      502,
      "PAYMENT_PROVIDER_ERROR",
      "Razorpay could not complete this request. Please retry shortly.",
    );
  }
  return (await response.json()) as T;
}
export const fetchProviderSubscription = (id: string) =>
  razorpay<ProviderSubscription>(`/subscriptions/${encodeURIComponent(id)}`);
