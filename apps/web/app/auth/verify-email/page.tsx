"use client";
import { LocalizedValue } from "../../../src/i18n/LocalizedValue";
import { Translate } from "../../../src/i18n/Translate";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  MailCheck,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { AuthLayout } from "../../../src/features/auth/components/AuthLayout";
import {
  resendEmailVerification,
  verifyEmail,
} from "../../../src/features/auth/services/api-client";
import { StepProgress } from "../../../src/ui/StepProgress";
import { Card } from "../../../src/ui/Card";

export default function VerifyEmailPage() {
  const router = useRouter();
  const attempted = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const [status, setStatus] = useState<
    "pending" | "loading" | "success" | "error"
  >("pending");
  const [emailChanged, setEmailChanged] = useState(false);
  const [message, setMessage] = useState("");
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (status === "success") heading.current?.focus();
  }, [status]);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token || attempted.current) return;
    attempted.current = true;
    window.history.replaceState(null, "", "/auth/verify-email");
    queueMicrotask(() => setStatus("loading"));
    verifyEmail(token)
      .then((result) => {
        setStatus("success");
        setEmailChanged(result.emailChanged);
        router.refresh();
      })
      .catch(() => setStatus("error"));
  }, [router]);

  async function resend() {
    setResending(true);
    setMessage("");
    try {
      const result = await resendEmailVerification();
      if (result.alreadyVerified) {
        setEmailChanged(false);
        setStatus("success");
        setMessage(
          "Your email has already been confirmed. No new confirmation email was sent.",
        );
        return;
      }
      setMessage(
        "A fresh confirmation link is on its way. Check your inbox and spam folder.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Please sign in and try again.",
      );
    } finally {
      setResending(false);
    }
  }

  const title =
    status === "success"
      ? "Your email is confirmed"
      : status === "loading"
        ? "Checking your link"
        : status === "error"
          ? "That link isn’t available"
          : "Check your inbox";
  const description =
    status === "success"
      ? emailChanged
        ? "Your new address is active. Sign in again to continue."
        : "Your account is confirmed and ready. Sign in to continue setting up your workspace."
      : status === "loading"
        ? "This takes just a moment."
        : status === "error"
          ? "It may have expired or already been used. You can request another one."
          : "We’ve sent you a link to confirm your email address. Open it to keep going.";
  return (
    <AuthLayout>
      <div className="auth-card-stack auth-card-stack-narrow">
        <div className="auth-heading">
          <p className="eyebrow">
            <Translate text={"ACCOUNT CONFIRMATION"} />
          </p>
          <h2 ref={heading} tabIndex={-1}>
            {title}
          </h2>
          <p>{description}</p>
        </div>
        {!emailChanged && (
          <StepProgress
            compact
            steps={["Choose plan", "Create account", "Confirm email"]}
            current={2}
            complete={status === "success"}
            label="Account setup steps"
          />
        )}
        <Card
          className={`login-card email-result${status === "success" ? " email-result-confirmed" : ""}`}
        >
          <div
            className={`auth-result-icon ${status === "success" ? "success" : ""}`}
          >
            {status === "success" ? (
              <Check size={28} aria-hidden="true" />
            ) : status === "loading" ? (
              <span className="auth-spinner" />
            ) : (
              <MailCheck size={28} />
            )}
          </div>
          {status === "pending" && (
            <>
              <h3>
                <Translate text={"One quick check"} />
              </h3>
              <p>
                <Translate
                  text={
                    "Look for an email from Traos by DigolTech. The link is valid for 24 hours."
                  }
                />
              </p>
              <div className="auth-info-row">
                <ShieldCheck size={16} />{" "}
                <Translate text={"This helps protect your account."} />
              </div>
            </>
          )}
          {status === "error" && (
            <p>
              <Translate
                text={"Need a new link? Use the button below while signed in."}
              />
            </p>
          )}
          {status === "success" && (
            <div className="email-confirmed-content">
              <span className="email-confirmed-badge">
                <ShieldCheck size={14} aria-hidden="true" /> Account verified
              </span>
              <h3>You’re all set</h3>
              <p>
                {emailChanged
                  ? "Your updated email address is verified. Use your new address when you sign in."
                  : "Thank you for confirming your email address. You can now sign in to your Traos by DigolTech account."}
              </p>
              <div className="email-confirmed-next">
                <MailCheck size={20} aria-hidden="true" />
                <div>
                  <strong>Email verification complete</strong>
                  <span>Next step: sign in to your account</span>
                </div>
                <Check size={17} aria-hidden="true" />
              </div>
            </div>
          )}
          {message && (
            <p role="status" className="auth-status-message">
              <LocalizedValue value={message} />
            </p>
          )}
          {status === "success" ? (
            <Link
              className="button button-primary auth-result-action"
              href="/auth/login"
            >
              <LocalizedValue value="Continue to sign in" />
              <ArrowRight size={16} />
            </Link>
          ) : status !== "loading" ? (
            <button
              type="button"
              className="button button-secondary auth-result-action"
              onClick={() => void resend()}
              disabled={resending}
            >
              <RefreshCw size={16} />
              <LocalizedValue
                value={resending ? "Sending…" : "Resend confirmation email"}
              />
            </button>
          ) : null}
        </Card>
        {status !== "success" && (
          <p className="auth-bottom-link">
            Already confirmed?{" "}
            <Link href="/auth/login">Continue to sign in</Link>
          </p>
        )}
        <p className="auth-bottom-link">
          <Translate text={"Need help?"} />{" "}
          <Link href="/contact">
            <Translate text={"Contact us"} />
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
