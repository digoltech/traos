"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Check,
  KeyRound,
  Mail,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import {
  accountSecurityAction,
  type AccountMfaMethod,
} from "../services/api-client";
import { Button } from "../../../ui/Button";
import { Input } from "../../../ui/Input";
import "../../../styles/account-security.css";

type Mode = "email" | "password" | "mfa" | "disable";
type Challenge = { token: string; secret?: string; qr?: string };

export function AccountSecurityDialog({
  mode,
  currentEmail,
  currentMethod,
  onClose,
}: {
  mode: Mode;
  currentEmail: string;
  currentMethod: AccountMfaMethod | null;
  onClose: () => void;
}) {
  const [step, setStep] = useState(0);
  const [method, setMethod] = useState<AccountMfaMethod | null>(null);
  const [email, setEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [useRecovery, setUseRecovery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDivElement>(null);
  const title =
    mode === "email"
      ? "Change sign-in email"
      : mode === "password"
        ? "Change password"
        : mode === "disable"
          ? "Turn off two-factor authentication"
          : "Set up two-factor authentication";
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "Tab") {
        const controls = Array.from(
          dialog.current?.querySelectorAll<HTMLElement>(
            "button:not([disabled]), input:not([disabled]), summary",
          ) ?? [],
        );
        const first = controls[0],
          last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", close);
    dialog.current?.querySelector<HTMLElement>("button")?.focus();
    return () => {
      document.removeEventListener("keydown", close);
      previous?.focus();
    };
  }, [onClose]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "email") {
        if (step === 0) {
          const result = await accountSecurityAction<Challenge>("email/start", {
            email,
            password: currentPassword,
          });
          setChallenge(result);
          setCurrentPassword("");
          setStep(1);
        } else {
          await accountSecurityAction("email/confirm", {
            token: challenge!.token,
            code,
          });
          setStep(2);
        }
      } else if (mode === "password") {
        if (step === 0) {
          setChallenge(
            await accountSecurityAction<Challenge>("password/start", {}),
          );
          setStep(1);
        } else {
          if (newPassword !== confirmPassword)
            throw new Error("New passwords do not match");
          if (
            !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,256}$/.test(
              newPassword,
            )
          )
            throw new Error(
              "Use at least 12 characters with uppercase, lowercase, number and symbol",
            );
          await accountSecurityAction("password/confirm", {
            token: challenge!.token,
            code,
            password: newPassword,
          });
          setStep(2);
        }
      } else if (mode === "mfa") {
        if (step === 0) {
          if (!method) throw new Error("Choose a verification method");
          setStep(1);
        } else if (step === 1) {
          setChallenge(
            await accountSecurityAction<Challenge>("mfa/start", {
              method,
              password: currentPassword,
            }),
          );
          setCurrentPassword("");
          setStep(2);
        } else {
          const result = await accountSecurityAction<{
            recoveryCodes: string[];
          }>("mfa/confirm", { method, token: challenge!.token, code });
          setRecoveryCodes(result.recoveryCodes);
          setStep(3);
        }
      } else {
        if (step === 0) {
          setChallenge(
            await accountSecurityAction<Challenge>("mfa/disable/start", {
              password: currentPassword,
            }),
          );
          setCurrentPassword("");
          setStep(1);
        } else {
          await accountSecurityAction("mfa/disable/confirm", {
            token: challenge!.token,
            code,
          });
          setStep(2);
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to continue");
    } finally {
      setBusy(false);
    }
  }
  const done = step === (mode === "mfa" ? 3 : 2);
  const codeStep =
    mode === "email"
      ? step === 1
      : mode === "password"
        ? step === 1
        : mode === "disable"
          ? step === 1
          : step === 2;
  return (
    <div
      className="account-security-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialog}
        className="account-security-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-security-title"
      >
        <header>
          <span className="account-security-icon">
            <ShieldCheck size={22} />
          </span>
          <div>
            <small>ACCOUNT SECURITY</small>
            <h2 id="account-security-title">{title}</h2>
          </div>
          <button
            type="button"
            className="account-security-close"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={20} />
          </button>
        </header>
        <div
          className="account-security-progress"
          aria-label={`Step ${step + 1}`}
        >
          {Array.from({ length: mode === "mfa" ? 3 : 2 }, (_, index) => (
            <span key={index} className={index <= step ? "active" : ""} />
          ))}
        </div>
        {done ? (
          <div className="account-security-done">
            <Check size={30} />
            <h3>Security settings updated</h3>
            {recoveryCodes.length > 0 && (
              <div className="account-security-recovery">
                <p>
                  Save these one-time recovery codes now. They will not be shown
                  again.
                </p>
                <div>
                  {recoveryCodes.map((item) => (
                    <code key={item}>{item}</code>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    void navigator.clipboard.writeText(recoveryCodes.join("\n"))
                  }
                >
                  Copy recovery codes
                </Button>
              </div>
            )}
            <p>
              For your protection, all sessions have ended. Sign in again to
              continue.
            </p>
            <Button
              type="button"
              onClick={() => window.location.assign("/auth/login")}
            >
              Go to sign in
            </Button>
          </div>
        ) : (
          <form onSubmit={submit}>
            {mode === "email" && step === 0 && (
              <>
                <p>
                  Confirm your password, then we’ll send a one-time code to your
                  new address.
                </p>
                <Input
                  label="New email address"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="new@example.com"
                />
                <Input
                  label="Current password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                />
              </>
            )}
            {mode === "password" && step === 0 && (
              <p>
                We’ll email a one-time code to <strong>{currentEmail}</strong>.
                Enter it here to choose a new password.
              </p>
            )}
            {mode === "mfa" && step === 0 && (
              <>
                <p>
                  Choose one method for every sign in. You can change it later
                  by turning it off and setting it up again.
                </p>
                <div className="account-security-methods">
                  <button
                    type="button"
                    className={method === "AUTHENTICATOR" ? "selected" : ""}
                    onClick={() => setMethod("AUTHENTICATOR")}
                  >
                    <Smartphone size={21} />
                    <strong>Authenticator app</strong>
                    <small>Use a rotating code from your app.</small>
                  </button>
                  <button
                    type="button"
                    className={method === "EMAIL" ? "selected" : ""}
                    onClick={() => setMethod("EMAIL")}
                  >
                    <Mail size={21} />
                    <strong>Email code</strong>
                    <small>Get a code at every sign in.</small>
                  </button>
                </div>
              </>
            )}
            {mode === "mfa" && step === 1 && (
              <>
                <p>
                  Confirm your current password to set up{" "}
                  {method === "EMAIL"
                    ? "email codes"
                    : "your authenticator app"}
                  .
                </p>
                <Input
                  label="Current password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                />
              </>
            )}
            {mode === "disable" && step === 0 && (
              <>
                <p>
                  Confirm your password, then enter a code from your current
                  method.
                </p>
                <Input
                  label="Current password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                />
              </>
            )}
            {codeStep && (
              <>
                <p>
                  {mode === "email"
                    ? `Enter the code sent to ${email}. Your old address remains active until this succeeds.`
                    : mode === "password"
                      ? `Enter the code sent to ${currentEmail}, then choose a new password.`
                      : mode === "disable"
                        ? "Enter a current verification code to turn off two-factor authentication."
                        : method === "EMAIL"
                          ? `Enter the code sent to ${currentEmail}.`
                          : "Scan this QR code with your authenticator app, then enter its 6-digit code."}
                </p>
                {mode === "mfa" &&
                  method === "AUTHENTICATOR" &&
                  challenge?.qr && (
                    <div className="account-security-qr">
                      <img
                        src={challenge.qr}
                        alt="Authenticator setup QR code"
                      />
                      <details>
                        <summary>Can’t scan? Show setup key</summary>
                        <code>{challenge.secret}</code>
                      </details>
                    </div>
                  )}
                <Input
                  label={useRecovery ? "Recovery code" : "6-digit code"}
                  inputMode={useRecovery ? "text" : "numeric"}
                  autoComplete={useRecovery ? "off" : "one-time-code"}
                  pattern={useRecovery ? "[a-f0-9]{32}" : "[0-9]{6}"}
                  maxLength={useRecovery ? 32 : 6}
                  required
                  value={code}
                  onChange={(event) =>
                    setCode(
                      useRecovery
                        ? event.target.value.trim().toLowerCase()
                        : event.target.value.replace(/\D/g, ""),
                    )
                  }
                />
                {mode === "disable" && currentMethod === "AUTHENTICATOR" && (
                  <button
                    type="button"
                    className="account-security-recovery-toggle"
                    onClick={() => {
                      setUseRecovery(!useRecovery);
                      setCode("");
                    }}
                  >
                    {useRecovery
                      ? "Use authenticator code"
                      : "Use a recovery code"}
                  </button>
                )}
                {mode === "password" && (
                  <>
                    <Input
                      label="New password"
                      type="password"
                      autoComplete="new-password"
                      minLength={12}
                      required
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                    />
                    <Input
                      label="Confirm new password"
                      type="password"
                      autoComplete="new-password"
                      minLength={12}
                      required
                      value={confirmPassword}
                      onChange={(event) =>
                        setConfirmPassword(event.target.value)
                      }
                    />
                    <small>
                      At least 12 characters with uppercase, lowercase, number
                      and symbol.
                    </small>
                  </>
                )}
              </>
            )}
            {error && (
              <p role="alert" className="account-security-error">
                {error}
              </p>
            )}
            <footer>
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  busy || (codeStep && code.length !== (useRecovery ? 32 : 6))
                }
              >
                <KeyRound size={16} />{" "}
                {busy
                  ? "Please wait…"
                  : codeStep
                    ? "Confirm change"
                    : mode === "mfa" && step === 0
                      ? "Continue"
                      : "Continue securely"}
              </Button>
            </footer>
          </form>
        )}
      </div>
    </div>
  );
}
