"use client";
import {
  createContext,
  useContext,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck, ArrowLeft, KeyRound } from "lucide-react";
import { StepProgress } from "../../ui/StepProgress";
import { FormError } from "../../ui/FormError";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { Input } from "../../ui/Input";
import { Button } from "../../ui/Button";
import { adminRequest, safeAdminReturn, type Enrollment } from "./admin-client";
const Pending = createContext<{
  challenge: Enrollment | null;
  setChallenge: (value: Enrollment | null) => void;
} | null>(null);
export function AdminAuthState({ children }: { children: ReactNode }) {
  const [challenge, setChallenge] = useState<Enrollment | null>(null);
  return (
    <Pending.Provider value={{ challenge, setChallenge }}>
      {children}
    </Pending.Provider>
  );
}
export function RecoveryCodes({
  codes,
  onContinue,
}: {
  codes: string[];
  onContinue: () => void;
}) {
  const [saved, setSaved] = useState(false);
  return (
    <section className="admin-recovery">
      <KeyRound size={24} />
      <h2>Save your recovery codes</h2>
      <p>
        Each code can be used once if you lose your authenticator. Store these
        somewhere private. They are shown only once.
      </p>
      <div className="admin-recovery-codes">
        {codes.map((code) => (
          <code key={code}>{code}</code>
        ))}
      </div>
      <label className="admin-checkbox">
        <input
          type="checkbox"
          checked={saved}
          onChange={(e) => setSaved(e.target.checked)}
        />{" "}
        I have saved these codes securely.
      </label>
      <Button disabled={!saved} onClick={onContinue}>
        Continue
      </Button>
    </section>
  );
}
export function AdminMfaStep({
  challenge,
  onComplete,
  onCancel,
}: {
  challenge: Enrollment;
  onComplete: (codes?: string[]) => void;
  onCancel?: () => void;
}) {
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await adminRequest<{ recoveryCodes?: string[] }>(
        "/mfa/verify",
        { code: code.trim().toLowerCase() },
      );
      onComplete(result.recoveryCodes);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Verification failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <ValidatedForm
      key={recovery ? "recovery" : "authenticator"}
      onInputCapture={() => setError("")}
      onSubmit={submit}
      className="admin-form"
    >
      <h2>
        {challenge.enrollment
          ? "Set up your authenticator"
          : "Verify your identity"}
      </h2>
      <p>
        {challenge.enrollment
          ? "Scan this code with your authenticator app, then enter its six-digit code."
          : recovery
            ? "Enter one of your saved recovery codes."
            : "Enter the six-digit code from your authenticator app."}
      </p>
      {challenge.enrollment && challenge.qr ? (
        <div className="admin-enrollment">
          <Image
            unoptimized
            src={challenge.qr}
            width={240}
            height={240}
            alt="Authenticator enrollment QR code"
          />
          <details>
            <summary>Enter a setup key instead</summary>
            <code>{challenge.secret}</code>
          </details>
        </div>
      ) : null}
      <Input
        label={recovery ? "Recovery code" : "Authenticator code"}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        inputMode={recovery ? "text" : "numeric"}
        autoComplete="one-time-code"
        required
        minLength={recovery ? 32 : 6}
        maxLength={recovery ? 32 : 6}
        pattern={recovery ? "[a-fA-F0-9]{32}" : "[0-9]{6}"}
        disabled={busy}
      />
      <FormError message={error} />
      <Button type="submit" loading={busy}>
        Verify and continue
      </Button>
      {!challenge.enrollment && (
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => {
            setRecovery(!recovery);
            setCode("");
            setError("");
          }}
        >
          {recovery ? "Use authenticator code" : "Use a recovery code"}
        </Button>
      )}
      {onCancel && (
        <Button variant="ghost" disabled={busy} onClick={onCancel}>
          Back
        </Button>
      )}
      <p className="admin-caption">
        Verification expires after five minutes. If it expires, sign in again.
      </p>
    </ValidatedForm>
  );
}
export function AdminAuthFlow({
  step,
}: {
  step: "login" | "verify" | "enroll" | "forgot";
}) {
  const pending = useContext(Pending)!;
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [otp, setOtp] = useState("");
  const [resetStep, setResetStep] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const destination = () =>
    safeAdminReturn(new URLSearchParams(window.location.search).get("from"));
  const finish = () => {
    pending.setChallenge(null);
    window.location.assign(destination());
  };
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (step === "login") {
        const challenge = await adminRequest<Enrollment>("/login", {
          email,
          password,
        });
        setPassword("");
        pending.setChallenge(challenge);
        router.push(
          "/super-admin/auth/mfa/" +
            (challenge.enrollment ? "enroll" : "verify") +
            "?from=" +
            encodeURIComponent(destination()),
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
  if (codes)
    return (
      <>
        <StepProgress
          compact
          steps={["Sign in", "Authenticator", "Recovery codes"]}
          current={2}
          label="Admin account setup steps"
        />
        <RecoveryCodes codes={codes} onContinue={finish} />
      </>
    );
  if (step === "verify" || step === "enroll")
    return pending.challenge ? (
      <>
        <StepProgress
          compact
          steps={
            pending.challenge.enrollment
              ? ["Sign in", "Authenticator", "Recovery codes"]
              : ["Sign in", "Verify identity"]
          }
          current={1}
          label="Admin verification steps"
        />
        <AdminMfaStep
          challenge={pending.challenge}
          onCancel={() => {
            pending.setChallenge(null);
            router.push("/super-admin/auth/login");
          }}
          onComplete={(result) => (result ? setCodes(result) : finish())}
        />
      </>
    ) : (
      <div className="admin-form">
        <h1>Sign in to continue</h1>
        <p>
          Your verification session has expired. Start again to get a new code.
        </p>
        <Link className="button button-primary" href="/super-admin/auth/login">
          Back to sign in
        </Link>
      </div>
    );
  const forgot = step === "forgot";
  return (
    <>
      <span className="admin-auth-emblem">
        <ShieldCheck size={24} />
      </span>
      <p className="admin-eyebrow">Traos by DigolTech · ADMINISTRATION</p>
      <h1>{forgot ? "Recover your password" : "Super-admin sign in"}</h1>
      <p>
        {forgot
          ? "Reset your password securely. Your authenticator will still be required."
          : "Sign in with your password and authenticator to manage the platform."}
      </p>
      <StepProgress
        compact
        steps={
          forgot
            ? ["Email address", "Verify code", "New password"]
            : ["Sign in", "Verify identity"]
        }
        current={forgot ? Math.min(resetStep, 2) : 0}
        complete={forgot && resetStep === 3}
        label={forgot ? "Admin password recovery steps" : "Admin sign-in steps"}
      />
      {forgot && resetStep === 3 ? (
        <div role="status">
          <p>Password updated. Sign in again with your authenticator.</p>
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
          )}{" "}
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
              : "Continue securely"}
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
