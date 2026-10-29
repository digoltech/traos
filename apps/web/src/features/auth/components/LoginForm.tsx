"use client";
import { localizeText } from "../../../i18n/errors";
import { Translate } from "../../../i18n/Translate";

import { cn } from "../../../lib/utils";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { LogIn } from "lucide-react";
import { login } from "../services/api-client";
import { markBillingLogin } from "../../billing/preview-policy";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { Input } from "../../../ui/Input";
import { PasswordInput } from "./PasswordInput";
import { useTranslations } from "../../../i18n/LocaleProvider";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export function LoginForm() {
  const t = useTranslations();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = loginSchema.safeParse({ email, password });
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
      const result = await login(email, password);
      markBillingLogin(result.user.id);
      router.push(
        result.user.emailVerified === false
          ? "/auth/verify-email"
          : result.user.role === "AGENCY_ADMIN" &&
              !result.user.onboardingCompleted
            ? "/onboaridng/"
            : ["SETUP_REQUIRED", "RESTRICTED"].includes(
                  result.user.billingAccess ?? "",
                )
              ? "/dashboard/home"
              : result.user.onboardingCompleted
                ? result.user.role === "SUPER_ADMIN"
                  ? "/super-admin/dashboard"
                  : "/dashboard/home"
                : "/onboaridng/",
      );
      router.refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : t(localizeText("Unable to sign in")),
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className={cn("login-card")}>
      <form onSubmit={handleSubmit}>
        <Input
          label="Email address"
          id="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@company.com"
          disabled={loading}
        />
        <PasswordInput
          label="Password"
          id="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Your password"
          disabled={loading}
        />
        {error && (
          <p className={cn("form-error")} role="alert">
            {error}
          </p>
        )}
        <Button type="submit" loading={loading} loadingLabel="Signing in…">
          <LogIn size={15} />
          <Translate text={"Sign in"} />
        </Button>
      </form>
    </Card>
  );
}
