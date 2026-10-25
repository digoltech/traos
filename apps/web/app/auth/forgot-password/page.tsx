"use client";
import { LocalizedValue } from "../../../src/i18n/LocalizedValue";
import { localizeText } from "../../../src/i18n/errors";
import { Translate } from "../../../src/i18n/Translate";

import { cn } from "../../../src/lib/utils";
import Link from "next/link";
import { useEffect, useState } from "react";
import { z } from "zod";
import { ArrowRight, KeyRound, MailCheck, ShieldCheck } from "lucide-react";
import {
  requestPasswordReset,
  resetPassword,
  verifyPasswordResetOtp,
} from "../../../src/features/auth/services/api-client";
import { AuthLayout } from "../../../src/features/auth/components/AuthLayout";
import { PasswordInput } from "../../../src/features/auth/components/PasswordInput";
import { StepProgress } from "../../../src/ui/StepProgress";
import { FormError } from "../../../src/ui/FormError";
import { ValidatedForm } from "../../../src/ui/ValidatedForm";
import { useStepFocus } from "../../../src/ui/useStepFocus";
import { Button } from "../../../src/ui/Button";
import { Card } from "../../../src/ui/Card";
import { Input } from "../../../src/ui/Input";

const emailSchema = z.string().email("Enter a valid email address");
const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters");

export default function ForgotPasswordPage() {
  const [step, setStep] = useState(0);
  const panelRef = useStepFocus(step);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setTimeout(
      () => setResendSeconds((seconds) => seconds - 1),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [resendSeconds]);

  async function submitEmail(event: React.FormEvent) {
    event.preventDefault();
    const result = emailSchema.safeParse(email);
    if (!result.success) {
      setError(
        result.error.issues[0]?.message ?? localizeText("Enter a valid email"),
      );
      return;
    }
    setLoading(true);
    setError("");
    try {
      await requestPasswordReset(email);
      setStep(1);
      setResendSeconds(60);
      setNotice(
        "If an account exists for this email, a reset code has been sent.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to send reset code"),
      );
    } finally {
      setLoading(false);
    }
  }

  async function resendCode() {
    if (resendSeconds > 0 || loading) return;
    setLoading(true);
    setError("");
    try {
      await requestPasswordReset(email);
      setResendSeconds(60);
      setNotice(
        "If an account exists for this email, a new reset code has been sent.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to resend reset code"),
      );
    } finally {
      setLoading(false);
    }
  }

  async function submitOtp(event: React.FormEvent) {
    event.preventDefault();
    if (!/^\d{6}$/.test(otp)) {
      setError(localizeText("Enter the 6-digit code from your email"));
      return;
    }
    setLoading(true);
    setError("");
    try {
      await verifyPasswordResetOtp(email, otp);
      setStep(2);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("The code is invalid or expired"),
      );
    } finally {
      setLoading(false);
    }
  }

  async function submitPassword(event: React.FormEvent) {
    event.preventDefault();
    const result = passwordSchema.safeParse(password);
    if (!result.success) {
      setError(
        result.error.issues[0]?.message ??
          localizeText("Choose a stronger password"),
      );
      return;
    }
    if (password !== passwordConfirmation) {
      setError(localizeText("Passwords do not match"));
      return;
    }
    setLoading(true);
    setError("");
    try {
      await resetPassword(email, otp, password);
      setStep(3);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to reset password"),
      );
    } finally {
      setLoading(false);
    }
  }

  const formattedTime = `00:${String(resendSeconds).padStart(2, "0")}`;

  return (
    <AuthLayout>
      <div
        ref={panelRef}
        className={cn("auth-card-stack auth-card-stack-narrow step-form-panel")}
      >
        <div className={cn("auth-heading")}>
          <p className={cn("eyebrow")}>
            <Translate text={"ACCOUNT RECOVERY"} />
          </p>
          <h2>
            <LocalizedValue
              value={
                step === 1
                  ? "Check your email"
                  : step === 2
                    ? "Choose a new password"
                    : step === 3
                      ? "Password updated"
                      : "Reset your password"
              }
            />
          </h2>
          <p>
            <LocalizedValue
              value={
                step === 0
                  ? "We’ll send a one-time code to help you get back in."
                  : step === 1
                    ? notice
                    : step === 2
                      ? "Your code is confirmed. Create a new password for your account."
                      : "Your password has been reset. You can now sign in securely."
              }
            />
          </p>
        </div>
        <Card className={cn("login-card reset-card")}>
          <StepProgress
            compact
            steps={["Email address", "Verify code", "New password"]}
            current={Math.min(step, 2)}
            complete={step === 3}
            label="Password recovery steps"
          />
          <FormError message={error} />
          {step === 0 && (
            <ValidatedForm key={step} onSubmit={submitEmail}>
              <Input
                label="Email address"
                id="reset-email"
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={loading}
                placeholder="you@company.com"
              />
              <p className="auth-hint">
                <ShieldCheck size={14} />{" "}
                <Translate
                  text={
                    "We’ll only send a code if an account exists for this address."
                  }
                />
              </p>
              <Button
                type="submit"
                loading={loading}
                loadingLabel="Sending code…"
              >
                <Translate text={"Send reset code"} />
                <ArrowRight size={16} />
              </Button>
            </ValidatedForm>
          )}
          {step === 1 && (
            <ValidatedForm key={step} onSubmit={submitOtp}>
              <Input
                label="6-digit reset code"
                id="reset-otp"
                required
                pattern="[0-9]{6}"
                minLength={6}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={(event) =>
                  setOtp(event.target.value.replace(/\D/g, ""))
                }
                disabled={loading}
                placeholder="000000"
              />
              <Button
                type="submit"
                loading={loading}
                loadingLabel="Confirming…"
              >
                <MailCheck size={16} />
                <Translate text={"Confirm code"} />
              </Button>
              <div
                className={cn("resend-row")}
                role="status"
                aria-live="polite"
              >
                <span>
                  <LocalizedValue
                    value={
                      resendSeconds > 0
                        ? `Resend code in ${formattedTime}`
                        : "Didn’t receive a code?"
                    }
                  />
                </span>
                <button
                  type="button"
                  className={cn("auth-text-button")}
                  disabled={loading || resendSeconds > 0}
                  onClick={() => void resendCode()}
                >
                  <LocalizedValue
                    value={loading ? "Sending…" : "Resend code"}
                  />
                </button>
              </div>
              <button
                className={cn("auth-text-button reset-back")}
                disabled={loading}
                type="button"
                onClick={() => {
                  setStep(0);
                  setOtp("");
                  setNotice("");
                  setError("");
                }}
              >
                <Translate text={"Use a different email"} />
              </button>
            </ValidatedForm>
          )}
          {step === 2 && (
            <ValidatedForm key={step} onSubmit={submitPassword}>
              <PasswordInput
                label="New password"
                id="new-password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={loading}
              />
              <PasswordInput
                label="Confirm password"
                id="confirm-password"
                required
                minLength={8}
                autoComplete="new-password"
                value={passwordConfirmation}
                onChange={(event) =>
                  setPasswordConfirmation(event.target.value)
                }
                disabled={loading}
              />
              <p className={cn("password-hint")}>
                <Translate text={"Use at least 8 characters."} />
              </p>
              <Button
                type="submit"
                loading={loading}
                loadingLabel="Updating password…"
              >
                <KeyRound size={16} />
                <Translate text={"Reset password"} />
              </Button>
            </ValidatedForm>
          )}
          {step === 3 && (
            <Link
              className={cn("button button-primary reset-login")}
              href="/auth/login"
            >
              <Translate text={"Return to sign in"} />
            </Link>
          )}
        </Card>
        <p className={cn("auth-bottom-link")}>
          <Link href="/auth/login">
            <Translate text={"Back to sign in"} />
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
