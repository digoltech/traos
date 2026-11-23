"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { Mail, Send } from "lucide-react";
import { z } from "zod";
import { LocalizedValue } from "../../i18n/LocalizedValue";
import { Translate } from "../../i18n/Translate";
import { sendContactInquiry } from "../auth/services/api-client";
import { trackLaunchEvent } from "../../lib/launch-analytics";

const emptyValues = {
  name: "",
  email: "",
  phoneNumber: "",
  subject: "",
  message: "",
};
type Field = keyof typeof emptyValues;
const namePattern = /^[\p{L}\p{M}]+(?:[ .'-][\p{L}\p{M}]+)*$/u;
const phonePattern = /^\+?[1-9]\d{9,14}$/;
const initialStatus = "idle" as const;

function validate(values: typeof emptyValues): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  if (
    values.name.trim().length < 2 ||
    values.name.trim().length > 100 ||
    !namePattern.test(values.name.trim())
  )
    errors.name = "Enter a valid name using letters.";
  if (!z.email().max(254).safeParse(values.email.trim()).success)
    errors.email = "Enter a valid email address.";
  const phone = values.phoneNumber.trim();
  if (
    !/^\+?[0-9 ()-]+$/.test(phone) ||
    !phonePattern.test(phone.replace(/[ ()-]/g, ""))
  )
    errors.phoneNumber = "Enter a valid mobile number with 10 to 15 digits.";
  if (values.subject.trim().length < 3 || values.subject.trim().length > 150)
    errors.subject = "Enter a subject with 3 to 150 characters.";
  if (values.message.trim().length < 10 || values.message.trim().length > 5000)
    errors.message = "Enter a message with 10 to 5000 characters.";
  return errors;
}

export function ContactInquiry() {
  const [values, setValues] = useState(emptyValues);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [status, setStatus] = useState<
    "idle" | "loading" | "success" | "error"
  >(initialStatus);
  const change =
    (key: Field) =>
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setValues((current) => ({ ...current, [key]: event.target.value }));
      setErrors((current) => ({ ...current, [key]: undefined }));
      if (status !== "loading") setStatus(initialStatus);
    };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors = validate(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setStatus(initialStatus);
      const firstField = Object.keys(nextErrors)[0];
      event.currentTarget
        .querySelector<HTMLElement>(`[name="${firstField}"]`)
        ?.focus();
      return;
    }
    setStatus("loading");
    try {
      await sendContactInquiry({
        ...values,
        name: values.name.trim(),
        email: values.email.trim(),
        phoneNumber: values.phoneNumber.trim().replace(/[ ()-]/g, ""),
        subject: values.subject.trim(),
        message: values.message.trim(),
      });
      setStatus("success");
      trackLaunchEvent("Demo Inquiry Submitted");
      setValues(emptyValues);
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="contact-grid" data-reveal-stagger>
      <div className="contact-aside" data-reveal-item>
        <div className="contact-aside-heading">
          <span className="contact-aside-icon" aria-hidden="true">
            <Mail size={22} strokeWidth={1.8} />
          </span>
          <h2>
            <Translate text={"We reply within one working day."} />
          </h2>
        </div>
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
      <form
        id="contact-form"
        className="contact-form"
        onSubmit={submit}
        noValidate
        data-reveal-item
      >
        <div className="contact-pair">
          <label>
            <Translate text={"Your name"} />
            <input
              name="name"
              autoComplete="name"
              value={values.name}
              onChange={change("name")}
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? "contact-name-error" : undefined}
              required
              minLength={2}
              maxLength={100}
            />
            {errors.name && (
              <span id="contact-name-error" className="contact-field-error">
                <LocalizedValue value={errors.name} />
              </span>
            )}
          </label>
          <label>
            <Translate text={"Email address"} />
            <input
              name="email"
              type="email"
              autoComplete="email"
              value={values.email}
              onChange={change("email")}
              aria-invalid={!!errors.email}
              aria-describedby={
                errors.email ? "contact-email-error" : undefined
              }
              required
            />
            {errors.email && (
              <span id="contact-email-error" className="contact-field-error">
                <LocalizedValue value={errors.email} />
              </span>
            )}
          </label>
        </div>
        <label>
          <Translate text={"Mobile number"} />
          <input
            name="phoneNumber"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={values.phoneNumber}
            onChange={change("phoneNumber")}
            aria-invalid={!!errors.phoneNumber}
            aria-describedby={
              errors.phoneNumber ? "contact-phone-error" : undefined
            }
            required
          />
          {errors.phoneNumber && (
            <span id="contact-phone-error" className="contact-field-error">
              <LocalizedValue value={errors.phoneNumber} />
            </span>
          )}
        </label>
        <label>
          <Translate text={"Subject"} />
          <input
            name="subject"
            value={values.subject}
            onChange={change("subject")}
            aria-invalid={!!errors.subject}
            aria-describedby={
              errors.subject ? "contact-subject-error" : undefined
            }
            required
            minLength={3}
            maxLength={150}
          />
          {errors.subject && (
            <span id="contact-subject-error" className="contact-field-error">
              <LocalizedValue value={errors.subject} />
            </span>
          )}
        </label>
        <label>
          <Translate text={"What do you need help with?"} />
          <textarea
            name="message"
            value={values.message}
            onChange={change("message")}
            aria-invalid={!!errors.message}
            aria-describedby={
              errors.message ? "contact-message-error" : undefined
            }
            required
            minLength={10}
            maxLength={5000}
            rows={6}
          />
          {errors.message && (
            <span id="contact-message-error" className="contact-field-error">
              <LocalizedValue value={errors.message} />
            </span>
          )}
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
  );
}
