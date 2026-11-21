"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ShieldCheck, ArrowLeft } from "lucide-react";
import { StepProgress } from "../../ui/StepProgress";
import { FormError } from "../../ui/FormError";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { Input } from "../../ui/Input";
import { Button } from "../../ui/Button";
import { adminRequest, safeAdminReturn } from "./admin-client";

export function AdminAuthFlow({ step }: { step: "login" | "forgot" }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [otp, setOtp] = useState("");
  const [resetStep, setResetStep] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const forgot = step === "forgot";

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (!forgot) {
        await adminRequest("/login", { email, password });
        setPassword("");
        window.location.assign(
          safeAdminReturn(
            new URLSearchParams(window.location.search).get("from"),
          ),
        );
      } else if (resetStep === 0) {
        await adminRequest("/forgot-password", { email });
        setResetStep(1);
      } else if (resetStep === 1) {
        await adminRequest("/forgot-password/verify", { email, otp });
        setResetStep(2);
      } else {
        if (password !== confirm) throw new Error("Passwords do not match");
        await adminRequest("/forgot-password/reset", { email, otp, password });
        setPassword("");
        setConfirm("");
        setResetStep(3);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to sign in");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <span className="admin-auth-emblem">
        <ShieldCheck size={24} />
      </span>
      <p className="admin-eyebrow">Traos by DigolTech · ADMINISTRATION</p>
      <h1>{forgot ? "Recover your password" : "Super-admin sign in"}</h1>
      <p>
        {forgot
          ? "Reset your password, then sign in with the new password."
          : "Sign in with your email and password to manage the platform."}
      </p>
      {forgot && (
        <StepProgress
          compact
          steps={["Email address", "Verify code", "New password"]}
          current={Math.min(resetStep, 2)}
          complete={resetStep === 3}
          label="Admin password recovery steps"
        />
      )}
      {forgot && resetStep === 3 ? (
        <div role="status">
          <p>Password updated. Sign in with your new password.</p>
          <Link
            className="button button-primary"
            href="/super-admin/auth/login"
          >
            Return to sign in
          </Link>
        </div>
      ) : (
        <ValidatedForm
          key={forgot ? resetStep : "login"}
          onInputCapture={() => setError("")}
          onSubmit={submit}
          className="admin-form"
        >
          {(!forgot || resetStep === 0) && (
            <Input
              label="Email address"
              type="email"
              autoComplete="username"
              required
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
            />
          )}
          {(!forgot || resetStep === 2) && (
            <Input
              label={forgot ? "New password" : "Password"}
              type="password"
              required
              minLength={forgot ? 12 : 8}
              maxLength={256}
              autoComplete={forgot ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
            />
          )}
          {forgot && resetStep === 1 && (
            <>
              <p>
                If an active admin account exists, a reset code has been sent to
                your email.
              </p>
              <Input
                label="Reset code"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                minLength={6}
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                disabled={busy}
              />
            </>
          )}
          {forgot && resetStep === 2 && (
            <>
              <Input
                label="Confirm new password"
                type="password"
                autoComplete="new-password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                disabled={busy}
              />
              <p className="admin-caption">
                Use at least 12 characters with uppercase, lowercase, a number
                and a symbol.
              </p>
            </>
          )}
          <FormError message={error} />
          {forgot && resetStep === 1 && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setResetStep(0);
                setOtp("");
                setError("");
              }}
            >
              Use a different email
            </Button>
          )}
          <Button type="submit" loading={busy}>
            {forgot
              ? resetStep === 0
                ? "Send reset code"
                : resetStep === 1
                  ? "Verify reset code"
                  : "Reset password"
              : "Sign in"}
          </Button>
        </ValidatedForm>
      )}
      <div className="admin-auth-links">
        {forgot ? (
          <Link href="/super-admin/auth/login">
            <ArrowLeft size={15} /> Back to sign in
          </Link>
        ) : (
          <Link href="/super-admin/auth/forgot-password">Forgot password?</Link>
        )}
      </div>
    </>
  );
}
