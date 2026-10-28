import { signupPlanOffers } from "@traos/shared";

export type Interval = "monthly" | "yearly";
export type Plan = {
  id: string;
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
  enabled: boolean;
  prices: { id: string; interval: Interval; amountPaise: number }[];
};
export type Catalog = { configured: boolean; plans: Plan[] };
export type Attempt = {
  id: string;
  purpose: string;
  startAt: string;
  authorizedAt: string | null;
  providerStatus: string | null;
  price: { amountPaise: number; interval: Interval; plan: Plan };
};
export type BillingSummary = {
  previewEndsAt?: string | null;
  subscription: {
    billingProvider: string;
    planName: string;
    price: string | number;
    selectedPlanSlug: string;
    billingInterval: Interval;
    trialEndsAt: string | null;
    periodEndsAt: string | null;
    cancelAt: string | null;
    graceEndsAt: string | null;
  };
  access: string;
  current: Attempt | null;
  pending: Attempt | null;
  configured: boolean;
  invoices: {
    id: string;
    number: string;
    description: string;
    amount: string | number;
    status: string;
    paidAt: string | null;
  }[];
};
export type Checkout = {
  attemptId: string;
  subscriptionId: string;
  keyId: string;
  planName: string;
  amountPaise: number;
  interval: Interval;
  startAt: string;
  trialEndsAt: string | null;
  email: string;
  name: string;
};
export type Authorization = {
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
};
export async function billingRequest<T>(
  path: string,
  body?: unknown,
): Promise<T> {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL ?? ""}/api${path}`,
    {
      credentials: "include",
      cache: "no-store",
      ...(body === undefined
        ? {}
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
    },
  );
  const result = await response.json();
  if (!response.ok || !result.success)
    throw new Error(result.error?.message ?? "Unable to load billing");
  return result.data as T;
}
export const getCatalog = () => billingRequest<Catalog>("/billing/plans");
export const signupFallbackCatalog: Catalog = {
  configured: false,
  plans: signupPlanOffers.map((offer, sortOrder) => ({
    id: `signup-${offer.slug}`,
    slug: offer.slug,
    name: offer.name,
    description: offer.features[0],
    sortOrder,
    enabled: true,
    prices: (["monthly", "yearly"] as const).map((interval) => ({
      id: `signup-${offer.slug}-${interval}`,
      interval,
      amountPaise:
        interval === "monthly" ? offer.monthlyPaise : offer.yearlyPaise,
    })),
  })),
};
export async function getCatalogWithFallback(): Promise<Catalog> {
  try {
    const catalog = await getCatalog();
    return catalog.plans.length > 0 ? catalog : signupFallbackCatalog;
  } catch {
    return signupFallbackCatalog;
  }
}
const moneyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});
const billingDateFormatter = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});
export const money = (paise: number) => moneyFormatter.format(paise / 100);
export const dateLabel = (date: string | null) =>
  date ? billingDateFormatter.format(new Date(date)) + " IST" : "—";

type RazorpayInstance = {
  open(): void;
  on(event: string, callback: () => void): void;
};
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}
let scriptPromise: Promise<void> | undefined;
export function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  if (!scriptPromise)
    scriptPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve();
      script.onerror = () => {
        script.remove();
        scriptPromise = undefined;
        reject(
          new Error(
            "Unable to load Razorpay. Please check your connection and retry.",
          ),
        );
      };
      document.head.appendChild(script);
    });
  return scriptPromise;
}
export async function authorizeCheckout(checkout: Checkout) {
  await loadRazorpay();
  return new Promise<Authorization>((resolve, reject) => {
    if (!window.Razorpay) return reject(new Error("Razorpay did not load"));
    const instance = new window.Razorpay({
      key: checkout.keyId,
      subscription_id: checkout.subscriptionId,
      name: "Traos by DigolTech",
      description: `${checkout.planName} · ${checkout.interval}`,
      prefill: { name: checkout.name, email: checkout.email },
      theme: { color: "#c62828" },
      handler: resolve,
      modal: {
        ondismiss: () =>
          reject(
            new Error("Checkout closed. You can retry whenever you are ready."),
          ),
      },
    });
    instance.on("payment.failed", () =>
      reject(
        new Error(
          "Authorization failed. Please retry with a supported payment method.",
        ),
      ),
    );
    instance.open();
  });
}
