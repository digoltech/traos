"use client";

import { useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { subscribeNewsletter } from "../auth/services/api-client";

const initialStatus = "idle" as const;
const invalidStatus = "invalid" as const;

export function FooterSignup() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<
    "idle" | "invalid" | "success" | "error"
  >(initialStatus);
  const submission = useRef(0);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = email.trim();
    if (!z.email().max(254).safeParse(normalized).success) {
      setStatus(invalidStatus);
      event.currentTarget.querySelector("input")?.focus();
      return;
    }
    const currentSubmission = ++submission.current;
    setStatus("success");
    setEmail("");
    void subscribeNewsletter(normalized).catch(() => {
      if (submission.current === currentSubmission) setStatus("error");
    });
  }

  return (
    <form className="ops-footer-news" onSubmit={submit} noValidate>
      <h3>Product updates</h3>
      <label className="ops-footer-news-label" htmlFor="footer-email">
        Email address
      </label>
      <div className="ops-footer-news-field">
        <input
          id="footer-email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setStatus(initialStatus);
            submission.current++;
          }}
          placeholder="you@agency.com"
          required
          aria-invalid={status === "invalid"}
          aria-describedby={
            status === "invalid" ? "footer-email-status" : undefined
          }
        />
        <button type="submit" aria-label="Subscribe to operations notes">
          Join
        </button>
      </div>
      {status !== "idle" && (
        <small
          id="footer-email-status"
          className={
            status === "invalid" || status === "error"
              ? "ops-footer-news-error"
              : "ops-footer-news-success"
          }
          role="status"
          aria-live="polite"
        >
          {status === "success"
            ? "Subscription confirmed. Welcome aboard!"
            : status === "error"
              ? "We couldn't add you. Please try again."
              : "Enter a valid email address."}
        </small>
      )}
    </form>
  );
}
