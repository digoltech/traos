"use client";
import { localizeText } from "../../../i18n/errors";
import { Translate } from "../../../i18n/Translate";

import { cn } from "../../../lib/utils";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { LogIn } from "lucide-react";
import { completeMfaLogin, login } from "../services/api-client";
import { markBillingLogin } from "../../billing/preview-policy";
import { browserPushLoginMarker } from "../../management/notification-client";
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
  const [mfa, setMfa] = useState<{ token: string; method: "EMAIL" | "AUTHENTICATOR" } | null>(null);
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = loginSchema.safeParse({ email, password });
    if (!mfa && !result.success) {
      setError(
        t(
          result.error?.issues[0]?.message ?? localizeText("Check your details"),
        ),
      );
      return;
    }
    if (mfa && !(useRecovery ? /^[a-f0-9]{32}$/.test(code) : /^\d{6}$/.test(code))) { setError(useRecovery ? "Enter a valid recovery code" : "Enter the 6-digit code"); return; }
    setError("");
    setLoading(true);
    try {
      const result = mfa ? await completeMfaLogin(mfa.token, code) : await login(email, password);
      if ("mfa" in result && result.mfa) {
        setMfa(result.mfa);
        setPassword("");
        return;
      }
      if (!result.user) throw new Error("Unable to sign in");
      setMfa(null);
      markBillingLogin(result.user.id);
      if (result.user.agencyId) {
        try {
          sessionStorage.setItem(browserPushLoginMarker, result.user.id);
        } catch {
          // The settings page still offers device setup when storage is unavailable.
        }
      }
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
        {!mfa ? <Input
          label="Email address"
          id="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@company.com"
          disabled={loading}
        /> : <p>{mfa.method === "EMAIL" ? `Enter the 6-digit code sent to ${email}.` : "Enter the 6-digit code from your authenticator app."}</p>}
        {!mfa ? <PasswordInput
          label="Password"
          id="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Your password"
          disabled={loading}
        /> : <><Input label={useRecovery ? "Recovery code" : "Verification code"} inputMode={useRecovery ? "text" : "numeric"} autoComplete={useRecovery ? "off" : "one-time-code"} pattern={useRecovery ? "[a-f0-9]{32}" : "[0-9]{6}"} maxLength={useRecovery ? 32 : 6} required value={code} onChange={(event) => setCode(useRecovery ? event.target.value.trim().toLowerCase() : event.target.value.replace(/\D/g, ""))} disabled={loading} />{mfa.method === "AUTHENTICATOR" && <button type="button" className="auth-link" onClick={() => { setUseRecovery(!useRecovery); setCode(""); }}>{useRecovery ? "Use authenticator code" : "Use a recovery code"}</button>}</>}
        {error && (
          <p className={cn("form-error")} role="alert">
            {error}
          </p>
        )}
        <Button type="submit" loading={loading} loadingLabel="Signing in…">
          <LogIn size={15} />
          <Translate text={mfa ? "Verify and sign in" : "Sign in"} />
        </Button>
        {mfa && <button type="button" className="auth-link" onClick={() => { setMfa(null); setCode(""); }}>Use a different account</button>}
      </form>
    </Card>
  );
}
