"use client";
import { LocalizedValue } from "../../src/i18n/LocalizedValue";
import { Translate } from "../../src/i18n/Translate";
import { useState, type FormEvent } from "react";
import { Mail, Send } from "lucide-react";
import { PublicLayout } from "../../src/ui/PublicLayout";
import { sendContactInquiry } from "../../src/features/auth/services/api-client";

export default function ContactPage() {
  const [values, setValues] = useState({
    name: "",
    email: "",
    subject: "",
    message: "",
  });
  const [status, setStatus] = useState<
    "idle" | "loading" | "success" | "error"
  >("idle");
  const change =
    (key: keyof typeof values) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setValues((current) => ({ ...current, [key]: event.target.value }));
  async function submit(event: FormEvent) {
    event.preventDefault();
    setStatus("loading");
    try {
      await sendContactInquiry(values);
      setStatus("success");
      setValues({ name: "", email: "", subject: "", message: "" });
    } catch {
      setStatus("error");
    }
  }
  return (
    <PublicLayout
      eyebrow="TALK TO THE TEAM"
      title="Tell us how you run today"
      intro="Questions about rollout, pricing, migration or your own operation? Send us the shape of your business and we will come back with a plan for it."
    >
      <div className="contact-grid" data-reveal-stagger>
        <div className="contact-aside" data-reveal-item>
          <span>
            <Mail size={24} />
          </span>
          <h2>
            <Translate text={"We reply within one working day."} />
          </h2>
          <p>
            <Translate
              text={
                "Include the best email address for a reply, plus how many branches and services you run. For a personal data request, use the dedicated request page linked below."
              }
            />
          </p>
          <a href="/privacy/request">
            <Translate text={"Submit a data request →"} />
          </a>
        </div>
        <form className="contact-form" onSubmit={submit} data-reveal-item>
          <div className="contact-pair">
            <label>
              <Translate text={"Your name"} />
              <input
                value={values.name}
                onChange={change("name")}
                required
                minLength={2}
                maxLength={100}
              />
            </label>
            <label>
              <Translate text={"Email address"} />
              <input
                type="email"
                value={values.email}
                onChange={change("email")}
                required
              />
            </label>
          </div>
          <label>
            <Translate text={"Subject"} />
            <input
              value={values.subject}
              onChange={change("subject")}
              required
              minLength={3}
              maxLength={150}
            />
          </label>
          <label>
            <Translate text={"What do you need help with?"} />
            <textarea
              value={values.message}
              onChange={change("message")}
              required
              minLength={10}
              maxLength={5000}
              rows={6}
            />
          </label>
          <button
            className="ops-button"
            type="submit"
            disabled={status === "loading"}
          >
            <Send size={17} />
            <LocalizedValue
              value={status === "loading" ? "Sending…" : "Send message"}
            />
          </button>
          <p role="status" className={status === "error" ? "form-error" : ""}>
            <LocalizedValue
              value={
                status === "success"
                  ? "Your message has been received. We’ll reply by email."
                  : status === "error"
                    ? "We couldn’t send your message. Please try again."
                    : ""
              }
            />
          </p>
        </form>
      </div>
    </PublicLayout>
  );
}
