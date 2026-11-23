// Run separately: bun test tests/billing.integration.test.ts. The existing suite
// mocks Prisma globally, so billing's stateful provider fixture gets its own process.
import {
  beforeAll,
  afterAll,
  beforeEach,
  describe,
  expect,
  mock,
  test,
} from "bun:test";
import { createHmac } from "node:crypto";
import type { AuthContext } from "../src/types/auth.js";

type Row = Record<string, any>;
const tables: Record<string, Row[]> = {};
let counter = 0;
const provider: Record<string, Row> = {};
const invoices: Row[] = [];
let creationUncertain = false;
let billingConfigured = true;
let cancelFails = false;
let emailFails = false;
let emailSimulated = false;
let pushReady = false;
let pushFailure = 0;
const sentPush: Row[] = [];
const sentEmails: Row[] = [];
const calls: { path: string; body?: Row }[] = [];
function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, value]) => {
    if (key === "OR")
      return value.some((condition: Row) => matches(row, condition));
    if (key === "AND")
      return value.every((condition: Row) => matches(row, condition));
    if (key === "NOT") return !matches(row, value);
    if (value && typeof value === "object" && !(value instanceof Date)) {
      if ("contains" in value)
        return String(row[key] ?? "")
          .toLowerCase()
          .includes(String(value.contains).toLowerCase());
      if ("lt" in value) return row[key] < value.lt;
      if ("lte" in value) return row[key] <= value.lte;
      if ("in" in value) return value.in.includes(row[key]);
      if ("gt" in value) return row[key] > value.gt;
      if ("not" in value) return (row[key] ?? null) !== value.not;
      return matches(row[key] ?? {}, value);
    }
    if (value === null) return (row[key] ?? null) === null;
    return value instanceof Date
      ? row[key]?.getTime() === value.getTime()
      : row[key] === value;
  });
}
function decorate(name: string, row: Row | undefined): any {
  if (!row) return null;
  const result = { ...row };
  if (name === "billingPrice")
    result.plan = decorate(
      "billingPlan",
      tables.billingPlan.find((plan) => plan.id === row.planId),
    );
  if (name === "billingAttempt")
    result.price = decorate(
      "billingPrice",
      tables.billingPrice.find((price) => price.id === row.priceId),
    );
  if (name === "billingPlan")
    result.prices = tables.billingPrice.filter(
      (price) => price.planId === row.id && price.enabled,
    );
  if (name === "user")
    result.notificationPreference =
      tables.notificationPreference.find(
        (preference) => preference.userId === row.id,
      ) ?? row.notificationPreference;
  if (name === "browserPushSubscription")
    result.session = tables.session.find(
      (session) => session.id === row.sessionId,
    );
  if (name === "notification" && row.bookingId)
    result.booking = tables.booking.find(
      (booking) => booking.id === row.bookingId,
    );
  return result;
}
function patch(row: Row, data: Row) {
  for (const [key, value] of Object.entries(data))
    row[key] =
      value && typeof value === "object" && "increment" in value
        ? row[key] + value.increment
        : value;
}
const db: any = {
  $transaction: async (fn: any) => fn(db),
  $queryRaw: async () => [],
};
for (const name of [
  "role",
  "agency",
  "branch",
  "subscription",
  "billingPlan",
  "billingPrice",
  "billingAttempt",
  "subscriptionInvoice",
  "billingJob",
  "billingWebhookEvent",
  "user",
  "emailVerificationToken",
  "notificationPreference",
  "session",
  "notification",
  "notificationDelivery",
  "browserPushSubscription",
  "booking",
  "cancellationRequest",
]) {
  tables[name] = [];
  db[name] = {
    findUnique: async ({ where }: Row) =>
      decorate(
        name,
        tables[name].find((row) => matches(row, where)),
      ),
    findUniqueOrThrow: async ({ where }: Row) => {
      const row = tables[name].find((row) => matches(row, where));
      if (!row) throw new Error(`Missing ${name}`);
      return decorate(name, row);
    },
    findFirst: async ({ where }: Row) =>
      decorate(
        name,
        tables[name].find((row) => matches(decorate(name, row), where)),
      ),
    findMany: async ({ where = {} }: Row = {}) =>
      tables[name]
        .filter((row) => matches(decorate(name, row), where))
        .map((row) => decorate(name, row)),
    count: async ({ where = {} }: Row = {}) =>
      tables[name].filter((row) => matches(decorate(name, row), where)).length,
    deleteMany: async ({ where }: Row) => {
      const rows = tables[name].filter(
        (row) => !matches(decorate(name, row), where),
      );
      const count = tables[name].length - rows.length;
      tables[name] = rows;
      return { count };
    },
    create: async ({ data }: Row) => {
      const row = {
        id: `id_${++counter}`,
        enabled: true,
        state: "CREATING",
        status: "PENDING",
        providerSubscriptionId: null,
        authorizedAt: null,
        paidThroughAt: null,
        cancelRequestedAt: null,
        cancelledAt: null,
        createdAt: new Date(),
        runAt: new Date(),
        visibleInApp: true,
        deletedAt: null,
        readAt: null,
        category: null,
        inApp: true,
        email: true,
        browser: false,
        sms: false,
        whatsapp: false,
        categories: {},
        attempts: 0,
        completedAt: null,
        lockedUntil: null,
        ...data,
      };
      tables[name].push(row);
      return decorate(name, row);
    },
    update: async ({ where, data }: Row) => {
      const row = tables[name].find((row) => matches(row, where));
      if (!row) throw new Error(`Missing ${name}`);
      patch(row, data);
      return decorate(name, row);
    },
    updateMany: async ({ where, data }: Row) => {
      const rows = tables[name].filter((row) => matches(row, where));
      rows.forEach((row) => patch(row, data));
      return { count: rows.length };
    },
    upsert: async ({ where, create, update }: Row) => {
      const row = tables[name].find((row) => matches(row, where));
      if (row) {
        patch(row, update);
        return decorate(name, row);
      }
      return db[name].create({ data: create });
    },
  };
}
mock.module("../src/config/prisma.js", () => ({ prisma: db }));
mock.module("../src/config/env.js", () => ({
  environment: {
    NODE_ENV: "test",
    JWT_SECRET: "test-secret-test-secret-test-secret",
    WEB_URL: "http://localhost:3000",
    RAZORPAY_KEY_ID: "rzp_test_fixture",
    RAZORPAY_KEY_SECRET: "api-secret",
    RAZORPAY_WEBHOOK_SECRET: "webhook-secret",
  },
}));
mock.module("../src/services/push.service.js", () => ({
  pushConfigured: () => pushReady,
  sendBrowserPush: async (device: Row, payload: Row) => {
    if (pushFailure)
      throw Object.assign(new Error("Push service unavailable"), {
        statusCode: pushFailure,
      });
    sentPush.push({ device, payload });
  },
}));
mock.module("../src/services/email.service.js", () => ({
  sendPasswordResetOtp: async () => {},
  sendTeamWelcome: async () => {},
  sendTeamInvitation: async () => {},
  sendEmailChangeConfirmation: async () => {},
  sendEmail: async (input: Row) => {
    if (emailFails) throw new Error("Email temporarily unavailable");
    sentEmails.push(input);
    return { accepted: !emailSimulated };
  },
  sendRegistrationConfirmation: async (input: Row) => {
    if (emailFails) throw new Error("Email temporarily unavailable");
    sentEmails.push(input);
  },
}));
mock.module("../src/services/razorpay.service.js", () => ({
  razorpayMode: () => "test",
  razorpayConfigured: () => billingConfigured,
  fetchProviderSubscription: async (id: string) => ({ ...provider[id] }),
  razorpay: async (path: string, method = "GET", body?: Row) => {
    calls.push({ path, body });
    if (path === "/subscriptions" && method === "POST") {
      const id = `sub_${++counter}`;
      provider[id] = {
        id,
        plan_id: body!.plan_id,
        status: "created",
        notes: body!.notes,
        start_at: body!.start_at,
        paid_count: 0,
      };
      if (creationUncertain)
        throw new Error("Timed out after provider accepted creation");
      return provider[id];
    }
    if (path.startsWith("/subscriptions?"))
      return { items: Object.values(provider) };
    if (path.endsWith("/cancel")) {
      if (cancelFails) throw new Error("Provider temporarily unavailable");
      provider[path.split("/")[2]].status = "cancelled";
      return {};
    }
    if (path.startsWith("/invoices?"))
      return {
        items: invoices.filter(
          (invoice) =>
            invoice.subscription_id ===
            new URLSearchParams(path.split("?")[1]).get("subscription_id"),
        ),
      };
    if (path === "/plans") return { id: `plan_${++counter}`, ...body };
    throw new Error(`Unexpected ${method} ${path}`);
  },
}));
const billing = await import("../src/services/billing.service.js");
const { billingAccess, addCalendarMonth } =
  await import("../src/services/billing-policy.js");
const { razorpayWebhook } = await import("../src/routes/billing.routes.js");
const { authenticate } = await import("../src/middleware/auth.js");
const { registerUser } = await import("../src/services/auth.service.js");
const { resendVerification } =
  await import("../src/controllers/auth.controller.js");
const { adminSubscription, markInvoicePaid, requestPlan } =
  await import("../src/services/stage4.service.js");
const { runBillingJobs } =
  await import("../src/services/billing-worker.service.js");
const notices = await import("../src/services/notifications.service.js");
const notificationService = await import("../src/services/stage4.service.js");
const { queueNotificationEvent } =
  await import("../src/services/notification-events.js");
const context: AuthContext = {
  userId: "owner",
  agencyId: "agency",
  branchId: "main",
  role: "AGENCY_ADMIN",
  permissions: [],
  email: "owner@example.com",
  firstName: "First",
  lastName: "Owner",
  emailVerified: true,
};
const express = (await import("express")).default;
const { pushRouter } = await import("../src/routes/push.routes.js");
let pushTestContext: AuthContext = {
  ...context,
  userId: "employee",
  role: "AGENT",
  permissions: ["booking:read"],
  sessionId: "session",
};
let pushServer: ReturnType<ReturnType<typeof express>["listen"]>;
let pushBase = "";
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.auth = pushTestContext;
    next();
  });
  app.use("/api/notifications/push", pushRouter);
  const controller = await import("../src/controllers/stage4.controller.js");
  app.put("/api/notifications/preferences", controller.notifications);
  await new Promise<void>((resolve) => {
    pushServer = app.listen(0, "127.0.0.1", resolve);
  });
  const address = pushServer.address() as { port: number };
  pushBase = `http://127.0.0.1:${address.port}/api/notifications/push`;
});
afterAll(() => {
  pushServer?.close();
});
const sub = () => tables.subscription[0];
const pending = () =>
  tables.billingAttempt.find(
    (attempt) => attempt.id === sub().pendingAttemptId,
  )!;
const current = () =>
  tables.billingAttempt.find(
    (attempt) => attempt.id === sub().currentAttemptId,
  )!;
async function authorize(attempt: Row = pending()) {
  provider[attempt.providerSubscriptionId].status = "authenticated";
  const signature = createHmac("sha256", "api-secret")
    .update(`pay_auth|${attempt.providerSubscriptionId}`)
    .digest("hex");
  return billing.verifyBillingCheckout(context, {
    attemptId: attempt.id,
    razorpay_subscription_id: attempt.providerSubscriptionId,
    razorpay_payment_id: "pay_auth",
    razorpay_signature: signature,
  });
}
beforeEach(() => {
  for (const rows of Object.values(tables)) rows.length = 0;
  for (const key of Object.keys(provider)) delete provider[key];
  invoices.length = 0;
  calls.length = 0;
  sentEmails.length = 0;
  counter = 0;
  creationUncertain = false;
  billingConfigured = true;
  cancelFails = false;
  emailFails = false;
  emailSimulated = false;
  pushReady = false;
  pushFailure = 0;
  sentPush.length = 0;
  tables.subscription.push({
    id: "subscription",
    agencyId: "agency",
    createdAt: new Date(),
    billingProvider: "RAZORPAY",
    selectedPlanSlug: "plus",
    billingInterval: "monthly",
    planName: "Awaiting plan authorization",
    price: 0,
    currency: "INR",
    trialStartedAt: null,
    trialEndsAt: null,
    trialUsedAt: null,
    currentAttemptId: null,
    pendingAttemptId: null,
    periodEndsAt: null,
    cancelAt: null,
    graceEndsAt: null,
    lockUntil: null,
    lockToken: null,
  });
  for (const [index, slug] of ["plus", "pro", "premium"].entries()) {
    tables.billingPlan.push({
      id: slug,
      slug,
      name: slug.toUpperCase(),
      enabled: true,
      sortOrder: index,
    });
    for (const interval of ["monthly", "yearly"])
      tables.billingPrice.push({
        id: `${slug}_${interval}`,
        planId: slug,
        interval,
        enabled: true,
        providerMode: "test",
        amountPaise: (index + 1) * (interval === "monthly" ? 10000 : 100000),
        providerPlanId: `plan_${slug}_${interval}`,
      });
  }
});

describe("email verification resend", () => {
  test("already confirmed accounts receive an accurate response without another token or email", async () => {
    tables.user.push({
      id: "verified-owner",
      email: "verified@example.com",
      emailVerifiedAt: new Date(),
    });
    let payload: any;
    const response: any = {
      json: (value: unknown) => {
        payload = value;
        return response;
      },
    };
    for (let attempt = 0; attempt < 2; attempt++) {
      await resendVerification(
        { auth: { userId: "verified-owner" } } as any,
        response,
      );
      expect(payload).toEqual({
        success: true,
        data: { sent: false, alreadyVerified: true },
      });
    }
    expect(sentEmails).toHaveLength(0);
    expect(tables.emailVerificationToken).toHaveLength(0);
  });

  test("an unconfirmed account receives a fresh confirmation link", async () => {
    tables.user.push({
      id: "unverified-owner",
      firstName: "Test",
      email: "pending@example.com",
      emailVerifiedAt: null,
    });
    let payload: any;
    const response: any = {
      json: (value: unknown) => {
        payload = value;
        return response;
      },
    };
    await resendVerification(
      { auth: { userId: "unverified-owner" } } as any,
      response,
    );
    expect(payload).toEqual({
      success: true,
      data: { sent: true, alreadyVerified: false },
    });
    expect(tables.emailVerificationToken).toHaveLength(1);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].verificationUrl).toContain(
      "/auth/verify-email?token=",
    );
  });
});

describe("Razorpay subscription lifecycle", () => {
  test("public catalog closes signup without Razorpay credentials or published prices", async () => {
    billingConfigured = false;
    tables.billingPlan.length = 0;
    tables.billingPrice.length = 0;
    const catalog = await billing.listBillingPlans();
    expect(catalog.configured).toBe(false);
    expect(catalog.plans).toHaveLength(0);
    expect((await billing.listBillingPlans(true)).plans).toHaveLength(0);
    expect(calls).toHaveLength(0);
  });

  test("registration preserves a published plan without authorizing payment", async () => {
    tables.role.push({ id: "owner-role", code: "AGENCY_ADMIN" });
    const user = await registerUser({
      firstName: "New",
      lastName: "Owner",
      email: "signup@example.invalid",
      password: "Synthetic-password-2026",
      planSlug: "pro",
      interval: "yearly",
    });
    expect(user.onboardingCompleted).toBe(false);
    const saved = tables.subscription.find(
      (row) => row.agencyId === user.agencyId,
    )!;
    expect(saved.selectedPlanSlug).toBe("pro");
    expect(saved.billingInterval).toBe("yearly");
    expect(billingAccess(saved as any)).toBe("PREVIEW");
    expect(calls).toHaveLength(0);
    expect(calls).toHaveLength(0);
  });

  test("registration rejects a listed plan when billing is unconfigured", async () => {
    billingConfigured = false;
    await expect(
      registerUser({
        firstName: "New",
        lastName: "Owner",
        email: "closed@example.invalid",
        password: "Synthetic-password-2026",
        planSlug: "plus",
        interval: "monthly",
      }),
    ).rejects.toThrow("selected plan is unavailable");
    expect(tables.agency).toHaveLength(0);
  });

  test("registration still rejects unknown plans before account creation", async () => {
    billingConfigured = false;
    await expect(
      registerUser({
        firstName: "New",
        lastName: "Owner",
        email: "signup@example.invalid",
        password: "Synthetic-password-2026",
        planSlug: "unknown",
        interval: "monthly",
      }),
    ).rejects.toThrow("selected plan is unavailable");
    expect(tables.agency).toHaveLength(0);
  });

  test("monthly checkout uses server prices, requires authorization, and retains its deadline on retry", async () => {
    const checkout = await billing.createBillingCheckout(
      context,
      "plus",
      "monthly",
    );
    expect(checkout.amountPaise).toBe(10000);
    expect(billingAccess(sub() as any)).toBe("PREVIEW");
    const again = await billing.createBillingCheckout(
      context,
      "plus",
      "monthly",
    );
    expect(again.attemptId).toBe(checkout.attemptId);
    expect(again.startAt).toEqual(checkout.startAt);
    expect(calls.filter((call) => call.path === "/subscriptions")).toHaveLength(
      1,
    );
    const result = await authorize();
    expect(result.access).toBe("TRIAL");
    expect(sub().trialUsedAt).toBeInstanceOf(Date);
    expect(tables.subscriptionInvoice).toHaveLength(0);
    expect(
      tables.billingJob.filter((job) => job.key.startsWith("mail:trial:")),
    ).toHaveLength(1);
  });
  test("yearly checkout schedules the complete annual price after one month", async () => {
    const checkout = await billing.createBillingCheckout(
      context,
      "premium",
      "yearly",
    );
    expect(checkout.amountPaise).toBe(300000);
    expect(calls[0].body?.total_count).toBe(10);
    expect(calls[0].body?.start_at).toBe(
      Math.floor(checkout.startAt.getTime() / 1000),
    );
    expect((await authorize()).access).toBe("TRIAL");
  });
  test("uncertain creation recovers by persisted attempt notes without a duplicate mandate", async () => {
    creationUncertain = true;
    await expect(
      billing.createBillingCheckout(context, "plus", "monthly"),
    ).rejects.toThrow("Timed out");
    creationUncertain = false;
    const checkout = await billing.createBillingCheckout(
      context,
      "plus",
      "monthly",
    );
    expect(checkout.subscriptionId).toBe(Object.keys(provider)[0]);
    expect(calls.filter((call) => call.path === "/subscriptions")).toHaveLength(
      1,
    );
  });
  test("dismissal and changed selection cancel the previous unapproved mandate and reuse the trial deadline", async () => {
    const first = await billing.createBillingCheckout(
      context,
      "plus",
      "monthly",
    );
    const second = await billing.createBillingCheckout(
      context,
      "pro",
      "yearly",
    );
    expect(second.startAt).toEqual(first.startAt);
    expect(provider[first.subscriptionId].status).toBe("cancelled");
  });
  test("foreign owners, staff, and forged checkout signatures cannot authorize access", async () => {
    const checkout = await billing.createBillingCheckout(
      context,
      "plus",
      "monthly",
    );
    const input = {
      attemptId: checkout.attemptId,
      razorpay_subscription_id: checkout.subscriptionId,
      razorpay_payment_id: "pay_auth",
      razorpay_signature: "0".repeat(64),
    };
    await expect(
      billing.verifyBillingCheckout({ ...context, agencyId: "another" }, input),
    ).rejects.toThrow("does not belong");
    await expect(
      billing.createBillingCheckout(
        { ...context, role: "AGENT" },
        "plus",
        "monthly",
      ),
    ).rejects.toThrow("Only the agency owner");
    await expect(billing.verifyBillingCheckout(context, input)).rejects.toThrow(
      "verification failed",
    );
    expect(billingAccess(sub() as any)).toBe("PREVIEW");
  });
  test("trial cancellation retains remaining access without granting a second trial", async () => {
    await billing.createBillingCheckout(context, "plus", "monthly");
    await authorize();
    const trialEnd = sub().trialEndsAt;
    expect((await billing.cancelBilling(context)).access).toBe("TRIAL");
    expect(sub().cancelAt).toEqual(trialEnd);
    const replacement = await billing.createBillingCheckout(
      context,
      "pro",
      "monthly",
    );
    expect(replacement.trialEndsAt).toBeNull();
    expect(replacement.startAt).toEqual(trialEnd);
  });
  test("a scheduled replacement only cancels the old mandate after authorization", async () => {
    await billing.createBillingCheckout(context, "plus", "monthly");
    await authorize();
    const oldId = current().providerSubscriptionId;
    const change = await billing.createBillingCheckout(
      context,
      "pro",
      "yearly",
    );
    expect(provider[oldId].status).toBe("authenticated");
    await authorize();
    expect(provider[oldId].status).toBe("cancelled");
    expect(sub().currentAttemptId).not.toBe(change.attemptId);
    expect(sub().pendingAttemptId).toBe(change.attemptId);
    expect(billingAccess(sub() as any)).toBe("TRIAL");
    expect(
      tables.billingJob.some(
        (job) => job.key === `activate:${change.attemptId}`,
      ),
    ).toBe(true);
  });
  test("canceling an unapproved change leaves the current mandate untouched", async () => {
    await billing.createBillingCheckout(context, "plus", "monthly");
    await authorize();
    const oldId = current().providerSubscriptionId;
    const change = await billing.createBillingCheckout(
      context,
      "pro",
      "yearly",
    );
    await billing.cancelBilling(context, true);
    expect(provider[oldId].status).toBe("authenticated");
    expect(provider[change.subscriptionId].status).toBe("cancelled");
    expect(sub().cancelAt).toBeNull();
  });
  test("failed old-mandate cancellation keeps replacement pending for reconciliation", async () => {
    await billing.createBillingCheckout(context, "plus", "monthly");
    await authorize();
    const original = sub().currentAttemptId;
    await billing.createBillingCheckout(context, "pro", "yearly");
    cancelFails = true;
    await expect(authorize()).rejects.toThrow("temporarily unavailable");
    expect(sub().currentAttemptId).toBe(original);
    cancelFails = false;
    await billing.reconcileAgency("agency");
    expect(
      provider[
        tables.billingAttempt.find((attempt) => attempt.id === original)!
          .providerSubscriptionId
      ].status,
    ).toBe("cancelled");
  });
  test("paid recurring invoices restore access and replay without duplicate receipts", async () => {
    await billing.createBillingCheckout(context, "plus", "monthly");
    await authorize();
    sub().trialEndsAt = new Date(Date.now() - 1000);
    const nowSeconds = Math.floor(Date.now() / 1000);
    invoices.push({
      id: "inv_recurring",
      subscription_id: current().providerSubscriptionId,
      payment_id: "pay_renewal",
      status: "paid",
      amount_paid: 10000,
      currency: "INR",
      billing_start: nowSeconds,
      billing_end: nowSeconds + 30 * 86400,
      paid_at: nowSeconds,
    });
    provider[current().providerSubscriptionId].status = "active";
    await billing.reconcileAgency("agency");
    await billing.reconcileAgency("agency");
    expect(billingAccess(sub() as any)).toBe("ACTIVE");
    expect(tables.subscriptionInvoice).toHaveLength(1);
    expect(
      tables.billingJob.filter((job) => job.key === "mail:paid:inv_recurring"),
    ).toHaveLength(1);
  });
  test("authorization invoice never creates paid access; grace does not slide on retries", async () => {
    await billing.createBillingCheckout(context, "plus", "monthly");
    await authorize();
    const attempt = current();
    invoices.push({
      id: "inv_auth",
      subscription_id: attempt.providerSubscriptionId,
      payment_id: "pay_auth",
      status: "paid",
      amount_paid: 100,
      currency: "INR",
      billing_start: null,
      billing_end: null,
    });
    sub().trialEndsAt = new Date(Date.now() - 86400000);
    await billing.reconcileAgency("agency");
    const grace = sub().graceEndsAt;
    await billing.reconcileAgency("agency");
    expect(sub().graceEndsAt).toEqual(grace);
    expect(tables.subscriptionInvoice).toHaveLength(0);
    expect(billingAccess(sub() as any)).toBe("GRACE");
  });
  test("legacy enrollment has no trial and does not change legacy access before authorization", async () => {
    sub().billingProvider = "LEGACY";
    const checkout = await billing.createBillingCheckout(
      context,
      "plus",
      "monthly",
    );
    expect(checkout.trialEndsAt).toBeNull();
    expect(calls[0].body?.start_at).toBeUndefined();
    expect(billingAccess(sub() as any)).toBe("LEGACY");
  });
  test("published price edits are versioned and do not change an existing agreed subscription", async () => {
    await billing.createBillingCheckout(context, "plus", "monthly");
    await authorize();
    await billing.publishBillingPrice("plus", "monthly", 99000);
    expect(sub().price).toBe(100);
    expect(
      tables.billingPrice.find((price) => price.id === "plus_monthly")!.enabled,
    ).toBe(false);
    expect(
      tables.billingPrice.some(
        (price) => price.amountPaise === 99000 && price.enabled,
      ),
    ).toBe(true);
  });
  test("replayed webhook events are persisted and queued exactly once", async () => {
    const checkout = await billing.createBillingCheckout(
      context,
      "plus",
      "monthly",
    );
    const bytes = Buffer.from(
      JSON.stringify({
        event: "subscription.authenticated",
        payload: { subscription: { entity: { id: checkout.subscriptionId } } },
      }),
    );
    const signature = createHmac("sha256", "webhook-secret")
      .update(bytes)
      .digest("hex");
    const response: any = { json: () => response, status: () => response };
    const request: any = {
      body: bytes,
      get: (header: string) =>
        header === "x-razorpay-signature" ? signature : "event-1",
    };
    const errors: unknown[] = [];
    await razorpayWebhook(request, response, (error: unknown) =>
      errors.push(error),
    );
    await razorpayWebhook(request, response, (error: unknown) =>
      errors.push(error),
    );
    expect(errors).toHaveLength(0);
    expect(tables.billingWebhookEvent).toHaveLength(1);
    expect(
      tables.billingJob.filter((job) => job.key === "event:event-1"),
    ).toHaveLength(1);
  });
  test("forged webhook signatures cannot persist events", async () => {
    let status = 0;
    const response: any = {
      json: () => response,
      status: (value: number) => {
        status = value;
        return response;
      },
    };
    await razorpayWebhook(
      { body: Buffer.from("{}"), get: () => "0".repeat(64) } as any,
      response,
      () => {},
    );
    expect(status).toBe(400);
    expect(tables.billingWebhookEvent).toHaveLength(0);
  });
  test("free exploration permits owner and staff operations, then the API blocks them after the month", async () => {
    const createdAt = new Date();
    sub().createdAt = createdAt;
    const summary = await billing.billingSummary(context);
    expect(summary.access).toBe("PREVIEW");
    expect(summary.previewEndsAt).toEqual(addCalendarMonth(createdAt));
    for (const role of ["AGENCY_ADMIN", "BRANCH_ADMIN", "AGENT"]) {
      for (const [elapsed, expectedStatus, allowed] of [
        [0, 200, true],
        [
          addCalendarMonth(createdAt).getTime() - createdAt.getTime(),
          402,
          false,
        ],
      ] as const) {
        let status = 200;
        let passed = false;
        const response: any = {
          json: () => response,
          status: (value: number) => {
            status = value;
            return response;
          },
        };
        await authenticate(
          {
            auth: {
              ...context,
              role,
              billingAccess: billingAccess(
                sub() as any,
                new Date(createdAt.getTime() + elapsed),
              ),
            },
            method: "POST",
            originalUrl: "/api/bookings",
          } as any,
          response,
          () => {
            passed = true;
          },
        );
        expect(status).toBe(expectedStatus);
        expect(passed).toBe(allowed);
      }
    }
  });
  test("direct staff operational requests are blocked while recovery routes remain accessible", async () => {
    let status = 0;
    let passed = false;
    const response: any = {
      json: () => response,
      status: (value: number) => {
        status = value;
        return response;
      },
    };
    const request: any = {
      auth: { ...context, role: "AGENT", billingAccess: "RESTRICTED" },
      method: "GET",
      originalUrl: "/api/bookings",
    };
    await authenticate(request, response, () => {
      passed = true;
    });
    expect(status).toBe(402);
    expect(passed).toBe(false);
    request.originalUrl = "/api/auth/profile";
    await authenticate(request, response, () => {
      passed = true;
    });
    expect(passed).toBe(true);
  });
  test("only verified owners with unfinished setup can onboard before billing", async () => {
    for (const [overrides, method, originalUrl, allowed] of [
      [{}, "POST", "/api/auth/onboarding", true],
      [{}, "POST", "/api/auth/onboarding/?resume=1", true],
      [{}, "GET", "/api/auth/onboarding", false],
      [{}, "POST", "/api/auth/onboarding/other", false],
      [{ emailVerified: false }, "POST", "/api/auth/onboarding", false],
      [{ onboardingCompleted: true }, "POST", "/api/auth/onboarding", false],
      [{ role: "AGENT" }, "POST", "/api/auth/onboarding", false],
      [{}, "GET", "/api/bookings", false],
      [{}, "GET", "/api/finance", false],
    ] as const) {
      let passed = false;
      let status = 200;
      const response: any = {
        json: () => response,
        status: (value: number) => {
          status = value;
          return response;
        },
      };
      await authenticate(
        {
          auth: {
            ...context,
            role: "AGENCY_ADMIN",
            emailVerified: true,
            onboardingCompleted: false,
            billingAccess: "SETUP_REQUIRED",
            ...overrides,
          },
          method,
          originalUrl,
        } as any,
        response,
        () => {
          passed = true;
        },
      );
      expect(passed).toBe(allowed);
      expect(status).toBe(allowed ? 200 : 402);
    }
  });
  test("manual administration and invoice marking cannot activate Razorpay subscriptions", async () => {
    await expect(
      adminSubscription({ ...context, role: "SUPER_ADMIN" }, "agency", {
        planName: "Manual",
        price: 0,
        status: "ACTIVE",
      }),
    ).rejects.toThrow("Manual status");
    await expect(
      requestPlan(context, { planName: "Free", price: 0 }),
    ).rejects.toThrow("published plan");
    tables.subscriptionInvoice.push({
      id: "invoice",
      agencyId: "agency",
      providerInvoiceId: "inv_provider",
      status: "OPEN",
    });
    await expect(markInvoicePaid(context, "invoice", "CASH")).rejects.toThrow(
      "Razorpay confirms",
    );
  });
  test("an old webhook reconciles current provider state rather than reverting paid access", async () => {
    await billing.createBillingCheckout(context, "plus", "monthly");
    await authorize();
    const nowSeconds = Math.floor(Date.now() / 1000);
    sub().trialEndsAt = new Date(Date.now() - 1000);
    invoices.push({
      id: "inv_paid",
      subscription_id: current().providerSubscriptionId,
      payment_id: "pay_real",
      status: "paid",
      amount_paid: 10000,
      currency: "INR",
      billing_start: nowSeconds,
      billing_end: nowSeconds + 86400,
      paid_at: nowSeconds,
    });
    provider[current().providerSubscriptionId].status = "active";
    await billing.reconcileAgency("agency");
    await billing.reconcileAgency("agency");
    expect(sub().status).toBe("ACTIVE");
    expect(tables.subscriptionInvoice).toHaveLength(1);
  });
  test("concurrent billing mutations cannot create parallel mandates", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const locked = billing.billingLock("agency", async () => {
      await gate;
    });
    await Promise.resolve();
    await Promise.resolve();
    await expect(
      billing.createBillingCheckout(context, "plus", "monthly"),
    ).rejects.toThrow("being updated");
    release();
    await locked;
    expect(sub().lockToken).toBeNull();
  });
  test("persistent mail retries use the same delivery key and completed jobs do not resend", async () => {
    tables.user.push({
      id: "billing-owner",
      emailVerifiedAt: new Date(),
      email: "owner@example.com",
      firstName: "Owner",
      agencyId: "agency",
      status: "ACTIVE",
      role: { code: "AGENCY_ADMIN" },
    });
    await billing.queueBillingEmail(
      "agency",
      "retry-test",
      "Welcome",
      "Your workspace is ready.",
    );
    await runBillingJobs();
    emailFails = true;
    await runBillingJobs();
    const job = tables.billingJob.find(
      (job) => job.kind === "NOTIFICATION_DELIVERY",
    )!;
    expect(job.completedAt).toBeNull();
    expect(job.attempts).toBe(1);
    expect(job.lastError).toContain("will be retried");
    emailFails = false;
    job.runAt = new Date(Date.now() - 1000);
    await Promise.all([runBillingJobs(), runBillingJobs()]);
    await runBillingJobs();
    await runBillingJobs();
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].idempotencyKey).toBe(
      tables.notificationDelivery[0].key,
    );
    expect(job.completedAt).toBeInstanceOf(Date);
    expect(job.lockToken).toBeNull();
  });
  test("an expired job lease is recovered after a worker restart", async () => {
    tables.user.push({
      id: "billing-owner",
      emailVerifiedAt: new Date(),
      email: "owner@example.com",
      firstName: "Owner",
      agencyId: "agency",
      status: "ACTIVE",
      role: { code: "AGENCY_ADMIN" },
    });
    await billing.queueBillingEmail("agency", "lease-test", "Welcome", "Hello");
    tables.billingJob[0].lockedUntil = new Date(Date.now() - 1000);
    tables.billingJob[0].lockToken = "old-worker";
    await runBillingJobs();
    await runBillingJobs();
    expect(sentEmails).toHaveLength(1);
    expect(tables.billingJob[0].completedAt).toBeInstanceOf(Date);
  });
  test("a withdrawn authorized replacement cannot cancel the original mandate", async () => {
    await billing.createBillingCheckout(context, "plus", "monthly");
    await authorize();
    const original = current().providerSubscriptionId;
    const checkout = await billing.createBillingCheckout(
      context,
      "pro",
      "yearly",
    );
    pending().authorizedAt = new Date();
    provider[checkout.subscriptionId].status = "cancelled";
    await billing.reconcileAgency("agency");
    expect(provider[original].status).toBe("authenticated");
    expect(sub().pendingAttemptId).toBeNull();
  });
  test("returning agencies cannot restart grace with authorization-only recovery", async () => {
    sub().trialUsedAt = new Date(Date.now() - 40 * 86400000);
    sub().trialStartedAt = new Date(Date.now() - 40 * 86400000);
    sub().trialEndsAt = new Date(Date.now() - 10 * 86400000);
    const checkout = await billing.createBillingCheckout(
      context,
      "plus",
      "monthly",
    );
    expect(checkout.trialEndsAt).toBeNull();
    const summary = await authorize();
    expect(summary.access).toBe("SETUP_REQUIRED");
    expect(sub().graceEndsAt).toBeNull();
    expect(sub().pendingAttemptId).toBe(checkout.attemptId);
  });
});

function staff(
  id: string,
  role = "AGENT",
  branchId = "main",
  agencyId = "agency",
) {
  const value = {
    id,
    agencyId,
    branchId,
    email: `${id}@example.com`,
    firstName: id,
    lastName: "Staff",
    status: "ACTIVE",
    emailVerifiedAt: new Date(),
    role: {
      code: role,
      scope: role === "AGENCY_ADMIN" ? "AGENCY" : "BRANCH",
      permissions: [],
    },
    agency: { status: "ACTIVE" },
    branch: { status: "ACTIVE" },
  };
  tables.user.push(value);
  return value;
}
function bookingFixture() {
  const booking = {
    id: "booking",
    agencyId: "agency",
    branchId: "main",
    bookedById: "employee",
    pnr: "PNR123",
    status: "CONFIRMED",
    currency: "INR",
    createdAt: new Date(),
    totalAmount: 1000,
    baseFare: 1000,
    discountAmount: 0,
    taxAmount: 0,
    passengers: [
      {
        firstName: "Traveller",
        lastName: "One",
        email: "traveller@example.com",
      },
      {
        firstName: "Traveller",
        lastName: "Two",
        email: "TRAVELLER@example.com",
      },
    ],
    payments: [],
    refunds: [],
    agency: { name: "Fixture Agency", brandColor: "#c62828" },
    trip: {
      type: "TRANSPORT",
      route: { source: "Mumbai", destination: "Pune" },
      bus: { busNumber: "TEST", busType: "SEATER" },
      itinerary: [],
      tripCode: "T1",
      travelDate: new Date(),
      departureTime: new Date(),
      arrivalTime: new Date(Date.now() + 3600000),
    },
  };
  tables.booking.push(booking);
  return booking;
}
function device(id = "device", userId = "employee", sessionId = "session") {
  if (!tables.session.some((session) => session.id === sessionId))
    tables.session.push({
      id: sessionId,
      userId,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 3600000),
    });
  const value = {
    id,
    userId,
    sessionId,
    endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
    p256dh: "fixture",
    auth: "fixture",
  };
  tables.browserPushSubscription.push(value);
  return value;
}
const notice = (extra: Row = {}) => ({
  key: "event",
  agencyId: "agency",
  userId: "employee",
  branchId: "main",
  bookingId: "booking",
  category: "bookings" as const,
  subject: "Booking confirmed",
  message: "Booking PNR123 is confirmed",
  targetPath: "/dashboard/bookings/PNR123",
  ...extra,
});

describe("notification delivery and preferences", () => {
  test("development email logging is not reported as provider acceptance", async () => {
    staff("employee");
    emailSimulated = true;
    await notices.queueUserNotice(db, notice());
    await notices.deliverNotification(tables.notificationDelivery[0].id);
    expect(tables.notificationDelivery[0].status).toBe("SIMULATED");
  });
  test("browser and email remain independent of the in-app master", async () => {
    staff("employee");
    device();
    pushReady = true;
    tables.notificationPreference.push({
      userId: "employee",
      inApp: false,
      email: true,
      browser: true,
    });
    await notices.queueUserNotice(db, notice());
    expect(tables.notification).toHaveLength(1);
    expect(tables.notification[0].visibleInApp).toBe(false);
    expect(
      tables.notificationDelivery.map((delivery) => delivery.channel).sort(),
    ).toEqual(["EMAIL", "PUSH"]);
  });
  test("duplicate business events create one inbox item and one delivery per channel/device", async () => {
    staff("employee");
    bookingFixture();
    await notices.dispatchNotificationEvent("confirmed:booking", {
      type: "BOOKING_CONFIRMED",
      agencyId: "agency",
      bookingId: "booking",
    });
    await notices.dispatchNotificationEvent("confirmed:booking", {
      type: "BOOKING_CONFIRMED",
      agencyId: "agency",
      bookingId: "booking",
    });
    expect(tables.notification).toHaveLength(1);
    expect(tables.notificationDelivery).toHaveLength(1);
  });
  test("review requests reach only authorized managers in the relevant agency/branch", async () => {
    bookingFixture();
    staff("employee");
    staff("owner", "AGENCY_ADMIN");
    staff("manager", "BRANCH_ADMIN");
    staff("other-branch", "BRANCH_ADMIN", "other");
    staff("other-agency", "AGENCY_ADMIN", "main", "foreign");
    tables.cancellationRequest.push({
      id: "request",
      bookingId: "booking",
      requestedBy: "employee",
      status: "PENDING",
    });
    await notices.dispatchNotificationEvent("request-event", {
      type: "CANCELLATION_REQUESTED",
      agencyId: "agency",
      bookingId: "booking",
      requestId: "request",
      requesterId: "employee",
    });
    expect(tables.notification.map((row) => row.userId).sort()).toEqual([
      "manager",
      "owner",
    ]);
  });
  test("cancellation results deduplicate the requester and booking staff member", async () => {
    bookingFixture();
    staff("employee");
    await notices.dispatchNotificationEvent("rejected", {
      type: "CANCELLATION_REJECTED",
      agencyId: "agency",
      bookingId: "booking",
      requesterId: "employee",
    });
    expect(tables.notification).toHaveLength(1);
  });
  test("inactive accounts and cross-tenant or moved-branch recipients are excluded", async () => {
    staff("employee", "AGENT", "other");
    await notices.queueUserNotice(db, notice());
    expect(tables.notification).toHaveLength(0);
    tables.user[0].branchId = "main";
    tables.user[0].status = "INACTIVE";
    await notices.queueUserNotice(db, notice());
    expect(tables.notification).toHaveLength(0);
    tables.user[0].status = "ACTIVE";
    tables.user[0].agencyId = "foreign";
    await notices.queueUserNotice(db, notice());
    expect(tables.notification).toHaveLength(0);
  });
  test("changing preferences after enqueue suppresses optional delivery", async () => {
    staff("employee");
    await notices.queueUserNotice(db, notice());
    tables.notificationPreference.push({ userId: "employee", email: false });
    await notices.deliverNotification(tables.notificationDelivery[0].id);
    expect(sentEmails).toHaveLength(0);
    expect(tables.notificationDelivery[0].status).toBe("SKIPPED");
  });
  test("essential billing emails bypass optional email switches and preserve legacy idempotency keys", async () => {
    staff("owner", "AGENCY_ADMIN");
    tables.notificationPreference.push({ userId: "owner", email: false });
    await notices.dispatchBillingNotice(
      { id: "old-job", key: "mail:paid:invoice" },
      { agencyId: "agency", subject: "Receipt", message: "Payment received" },
    );
    await notices.deliverNotification(tables.notificationDelivery[0].id);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].idempotencyKey).toBe("old-job:owner@example.com");
  });
  test("all enabled devices receive push, but a revoked session is skipped at send time", async () => {
    staff("employee");
    device();
    device("device-2", "employee", "session-2");
    pushReady = true;
    tables.notificationPreference.push({
      userId: "employee",
      browser: true,
      email: false,
    });
    await notices.queueUserNotice(db, notice());
    tables.session.find((session) => session.id === "session")!.revokedAt =
      new Date();
    for (const delivery of [...tables.notificationDelivery])
      await notices.deliverNotification(delivery.id);
    expect(sentPush).toHaveLength(1);
    expect(sentPush[0].device.id).toBe("device-2");
    expect(sentPush[0].payload.body).not.toContain("PNR123");
  });
  test("expired push endpoints are removed without retry", async () => {
    staff("employee");
    device();
    pushReady = true;
    pushFailure = 410;
    tables.notificationPreference.push({
      userId: "employee",
      browser: true,
      email: false,
    });
    await notices.queueUserNotice(db, notice());
    await notices.deliverNotification(tables.notificationDelivery[0].id);
    expect(tables.browserPushSubscription).toHaveLength(0);
    expect(tables.notificationDelivery[0].status).toBe("EXPIRED");
  });
  test("transient push failures retry at most eight times", async () => {
    staff("employee");
    device();
    pushReady = true;
    pushFailure = 503;
    tables.notificationPreference.push({
      userId: "employee",
      browser: true,
      email: false,
    });
    await notices.queueUserNotice(db, notice());
    const id = tables.notificationDelivery[0].id;
    for (let attempt = 0; attempt < 7; attempt++)
      await expect(notices.deliverNotification(id)).rejects.toThrow("retried");
    await notices.deliverNotification(id);
    expect(tables.notificationDelivery[0].status).toBe("FAILED");
    expect(tables.notificationDelivery[0].attempts).toBe(8);
  });
  test("passenger tickets are independent of staff preferences and deduplicate email addresses", async () => {
    staff("employee");
    bookingFixture();
    tables.notificationPreference.push({
      userId: "employee",
      email: false,
      inApp: false,
    });
    await notificationService.sendBookingNotifications(
      "booking",
      "BOOKING_CONFIRMED",
    );
    expect(tables.notificationDelivery).toHaveLength(1);
    expect(tables.notificationDelivery[0].userId).toBeUndefined();
    await notices.deliverNotification(tables.notificationDelivery[0].id);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toBe("traveller@example.com");
    expect(sentEmails[0].text).not.toContain("/dashboard/notifications");
  });
  test("queued confirmation tickets are suppressed after the booking is cancelled", async () => {
    staff("employee");
    const booking = bookingFixture();
    await notificationService.sendBookingNotifications(
      "booking",
      "BOOKING_CONFIRMED",
    );
    booking.status = "CANCELLED";
    await notices.deliverNotification(tables.notificationDelivery[0].id);
    expect(sentEmails).toHaveLength(0);
    expect(tables.notificationDelivery[0].status).toBe("SKIPPED");
  });
  test("role restrictions reject forged category preferences while masters retain selections", async () => {
    const employee = {
      ...context,
      userId: "employee",
      role: "AGENT",
      permissions: ["booking:read"],
    };
    await notificationService.updatePreferences(employee, {
      inApp: true,
      email: false,
      sms: false,
      whatsapp: false,
      categories: { bookings: { email: false, browser: true } },
    });
    const changed = await notificationService.updatePreferences(employee, {
      inApp: true,
      email: true,
      sms: false,
      whatsapp: false,
    });
    expect(changed.categories.bookings.email).toBe(false);
    await expect(
      notificationService.updatePreferences(employee, {
        inApp: true,
        email: true,
        sms: false,
        whatsapp: false,
        categories: { trial: { email: true, browser: true } },
      }),
    ).rejects.toThrow("not available for your role");
  });
  test("an event outbox record is persisted without sending inside the business transaction", async () => {
    await queueNotificationEvent(db, "booking-event", {
      type: "BOOKING_CONFIRMED",
      agencyId: "agency",
      bookingId: "booking",
    });
    await queueNotificationEvent(db, "booking-event", {
      type: "BOOKING_CONFIRMED",
      agencyId: "agency",
      bookingId: "booking",
    });
    expect(
      tables.billingJob.filter((job) => job.kind === "NOTIFICATION_EVENT"),
    ).toHaveLength(1);
    expect(sentEmails).toHaveLength(0);
  });
  test("inbox counts and mutation access exclude deleted or moved-branch alerts", async () => {
    staff("employee");
    bookingFixture();
    await notices.queueUserNotice(db, notice());
    const employee = {
      ...context,
      userId: "employee",
      role: "AGENT",
      roleScope: "BRANCH" as const,
      permissions: ["booking:read"],
    };
    expect(
      (await notificationService.listNotifications(employee)).unreadCount,
    ).toBe(1);
    expect(
      (
        await notificationService.listNotifications({
          ...employee,
          branchId: "other",
        })
      ).items,
    ).toHaveLength(0);
    await expect(
      notificationService.markNotificationRead(
        { ...employee, branchId: "other" },
        tables.notification[0].id,
      ),
    ).rejects.toThrow("not found");
    await notificationService.updateNotificationState(
      employee,
      tables.notification[0].id,
      "delete",
    );
    expect(
      (await notificationService.listNotifications(employee)).unreadCount,
    ).toBe(0);
    expect(tables.notification).toHaveLength(1);
    expect(tables.notification[0].deletedAt).toBeInstanceOf(Date);
  });
  test("inbox search and filters match notification content and read status", async () => {
    staff("employee");
    bookingFixture();
    await notices.queueUserNotice(db, notice());
    const employee = {
      ...context,
      userId: "employee",
      role: "AGENT",
      roleScope: "BRANCH" as const,
      permissions: ["booking:read"],
    };
    expect(
      (
        await notificationService.listNotifications(employee, {
          search: "pnr123",
        })
      ).items,
    ).toHaveLength(1);
    expect(
      (
        await notificationService.listNotifications(employee, {
          search: "missing",
        })
      ).items,
    ).toHaveLength(0);
    expect(
      (
        await notificationService.listNotifications(employee, {
          category: "bookings",
          read: "unread",
        })
      ).items,
    ).toHaveLength(1);
    await notificationService.markNotificationRead(
      employee,
      tables.notification[0].id,
    );
    expect(
      (await notificationService.listNotifications(employee, { read: "read" }))
        .items,
    ).toHaveLength(1);
    expect(
      (
        await notificationService.listNotifications(employee, {
          read: "unread",
        })
      ).items,
    ).toHaveLength(0);
  });
  test("unconfigured browser push never blocks email or inbox generation", async () => {
    staff("employee");
    device();
    pushReady = false;
    tables.notificationPreference.push({ userId: "employee", browser: true });
    await notices.queueUserNotice(db, notice());
    expect(tables.notification).toHaveLength(1);
    expect(tables.notificationDelivery.map((row) => row.channel)).toEqual([
      "EMAIL",
    ]);
    const response = await fetch(`${pushBase}/subscriptions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    expect(response.status).toBe(503);
  });
  test("registration endpoints reject internal hosts and forged encryption keys", async () => {
    pushReady = true;
    const keys = {
      p256dh: Buffer.alloc(65, 1).toString("base64url"),
      auth: Buffer.alloc(16, 1).toString("base64url"),
    };
    for (const body of [
      { endpoint: "https://127.0.0.1/push", keys },
      {
        endpoint: "https://fcm.googleapis.com/fcm/send/test",
        keys: { p256dh: "bad", auth: "bad" },
      },
    ]) {
      const response = await fetch(`${pushBase}/subscriptions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(400);
    }
    expect(tables.browserPushSubscription).toHaveLength(0);
  });
  test("a browser registration binds to the authenticated session and config never exposes private keys", async () => {
    pushReady = true;
    const response = await fetch(`${pushBase}/subscriptions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endpoint: "https://fcm.googleapis.com/fcm/send/test",
        sessionId: "forged",
        userId: "other",
        keys: {
          p256dh: Buffer.alloc(65, 1).toString("base64url"),
          auth: Buffer.alloc(16, 1).toString("base64url"),
        },
      }),
    });
    expect(response.status).toBe(200);
    expect(tables.browserPushSubscription[0].userId).toBe("employee");
    expect(tables.browserPushSubscription[0].sessionId).toBe("session");
    const config = await (await fetch(`${pushBase}/config`)).json();
    expect(config.data).not.toHaveProperty("privateKey");
    expect(config.data).not.toHaveProperty("auth");
  });
  test("disabling a device cannot remove another user's registration", async () => {
    device("foreign", "other", "other-session");
    const response = await fetch(`${pushBase}/subscriptions`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endpoint: tables.browserPushSubscription[0].endpoint,
      }),
    });
    expect(response.status).toBe(200);
    expect(tables.browserPushSubscription).toHaveLength(1);
  });
  test("employee preference requests accept only their visible category subset", async () => {
    const response = await fetch(pushBase.replace("/push", "/preferences"), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        inApp: true,
        email: true,
        browser: false,
        sms: false,
        whatsapp: false,
        categories: {
          bookings: { email: false, browser: true },
          cancellationResults: { email: true, browser: true },
        },
      }),
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.categories.bookings.email).toBe(false);
  });
});
