"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { subscribeNewsletter } from "../auth/services/api-client";

export function FooterSignup() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<
    "idle" | "loading" | "success" | "error"
  >("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("loading");
    try {
      await subscribeNewsletter(email);
      setStatus("success");
      setEmail("");
    } catch {
      setStatus("error");
    }
  }

  return (
    <form className="ops-footer-news" onSubmit={submit}>
      <span className="ops-footer-news-label">OPERATIONS NOTES</span>
      <h3>
        Product releases and practical ideas for running routes, bookings and
        branches.
      </h3>
      <label className="ops-footer-news-label" htmlFor="footer-email">
        Email address
      </label>
      <div className="ops-footer-news-field">
        <input
          id="footer-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@agency.com"
          required
          disabled={status === "loading"}
        />
        <button
          type="submit"
          aria-label="Subscribe to operations notes"
          disabled={status === "loading"}
        >
          <ArrowRight size={17} />
        </button>
      </div>
      <small role="status">
        {status === "success"
          ? "Check your inbox to confirm your subscription."
          : status === "error"
            ? "We could not send the confirmation. Please try again."
            : "Sent only when you opt in. Unsubscribe any time."}
      </small>
    </form>
  );
}
