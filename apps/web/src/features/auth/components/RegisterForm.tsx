"use client";
import { localizeText } from "../../../i18n/errors";
import { Translate } from "../../../i18n/Translate";

import { cn } from "../../../lib/utils";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { ArrowRight, Check } from "lucide-react";
import { register } from "../services/api-client";
import { markBillingLogin } from "../../billing/preview-policy";
import { FormError } from "../../../ui/FormError";
import { ValidatedForm } from "../../../ui/ValidatedForm";
import { Button } from "../../../ui/Button";
import { Input } from "../../../ui/Input";
import { Card } from "../../../ui/Card";
import { PasswordInput } from "./PasswordInput";
import { useTranslations } from "../../../i18n/LocaleProvider";
import { money, type Catalog } from "../../billing/api";
import { trackLaunchEvent } from "../../../lib/launch-analytics";

const schema = z
  .object({
    firstName: z.string().trim().min(2, "Enter your first name"),
    lastName: z.string().trim().min(2, "Enter your last name"),
    email: z.string().email("Enter a valid email address"),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export function RegisterForm({
  planSlug,
  interval = "monthly",
  catalog,
  onChangePlan,
}: {
  planSlug: string;
  interval?: "monthly" | "yearly";
  catalog: Catalog;
  onChangePlan: () => void;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const selectedPlan = catalog?.plans.find(
    (plan) =>
      plan.slug === planSlug &&
      plan.prices.some((price) => price.interval === interval),
  );
  const selectedPrice = selectedPlan?.prices.find(
    (price) => price.interval === interval,
  );
  const update = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPlan || !selectedPrice) {
      setError(
        "The selected plan is not available. Please choose an available plan.",
      );
      return;
    }
    const result = schema.safeParse(form);
    if (!result.success) {
      setError(
        t(
          result.error.issues[0]?.message ?? localizeText("Check your details"),
        ),
      );
      return;
    }
    setError("");
    setLoading(true);
    try {
      const registration = await register({
        ...result.data,
        planSlug,
        interval,
      });
      markBillingLogin(registration.user.id);
      trackLaunchEvent("Registration Completed");
      router.push("/auth/verify-email");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t(localizeText("Unable to create account")),
      );
    } finally {
      setLoading(false);
    }
  }
  if (!selectedPlan || !selectedPrice)
    return (
      <Card className={cn("login-card")}>
        <p role="status">
          {catalog.plans.length
            ? "This plan is not available for registration yet."
            : "Plans are being prepared. Registration will open when a plan is available."}
        </p>
        <Button onClick={onChangePlan}>Choose a plan</Button>
      </Card>
    );
  return (
    <Card className={cn("login-card")}>
      <ValidatedForm onSubmit={submit}>
        <p className="auth-hint">
          Selected plan: {selectedPlan.name} ·{" "}
          {money(selectedPrice.amountPaise)}{" "}
          {interval === "yearly" ? "per year" : "per month"} after your free
          month.{" "}
          <button
            className="auth-plan-change"
            type="button"
            disabled={loading}
            onClick={onChangePlan}
          >
            Change plan
          </button>
        </p>
        <div className={cn("form-grid")}>
          <Input
            label="First name"
            id="firstName"
            minLength={2}
            autoComplete="given-name"
            value={form.firstName}
            onChange={(e) => update("firstName", e.target.value)}
            disabled={loading}
            required
          />
          <Input
            label="Last name"
            id="lastName"
            minLength={2}
            autoComplete="family-name"
            value={form.lastName}
            onChange={(e) => update("lastName", e.target.value)}
            disabled={loading}
            required
          />
        </div>
        <Input
          label="Email address"
          id="email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={(e) => update("email", e.target.value)}
          disabled={loading}
          placeholder="you@example.com"
          required
        />
        <PasswordInput
          label="Password"
          id="password"
          minLength={8}
          autoComplete="new-password"
          value={form.password}
          onChange={(e) => update("password", e.target.value)}
          disabled={loading}
          required
        />
        <PasswordInput
          label="Confirm password"
          id="confirmPassword"
          minLength={8}
          autoComplete="new-password"
          value={form.confirmPassword}
          onChange={(e) => update("confirmPassword", e.target.value)}
          disabled={loading}
          required
        />
        <p className="auth-hint">
          1 month free. Cancel anytime. Complete your business setup first, then
          review and authorize your subscription.
        </p>
        <p className="auth-hint">
          <Check size={14} />{" "}
          <Translate
            text={"At least 8 characters. Your business details come next."}
          />
        </p>
        <FormError message={error} />
        <Button
          type="submit"
          loading={loading}
          loadingLabel="Creating account…"
        >
          <Translate text={"Create account"} />
          <ArrowRight size={16} />
        </Button>
      </ValidatedForm>
    </Card>
  );
}
