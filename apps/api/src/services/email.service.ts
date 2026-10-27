import Reloop from "reloop-email";
import { environment } from "../config/env.js";
import { emailLayout, emailButton, escapeHtml } from "./email-templates.js";
type EmailInput = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  purpose?: "auth" | "transactional";
  // Retained for queue compatibility; Reloop's SDK has no idempotency option.
  idempotencyKey?: string;
  sensitive?: boolean;
};

export async function sendEmail(input: EmailInput) {
  if (!environment.RELOOP_API_KEY) {
    if (environment.NODE_ENV === "production" || input.sensitive)
      throw Object.assign(new Error("Email delivery is not configured"), {
        statusCode: 503,
      });
    console.info(`[email:${input.subject}] ${input.to}\n${input.text}`);
    return { accepted: false };
  }
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const reloop = new Reloop({ apiKey: environment.RELOOP_API_KEY });
    // A local deadline bounds waiting but cannot cancel an in-flight SDK send.
    const { response, emailError } = await Promise.race([
      reloop.mail.send({
        from:
          input.purpose === "auth"
            ? environment.AUTH_MAIL_FROM
            : environment.MAIL_FROM,
        to: input.to,
        subject: input.subject,
        text: input.text,
        ...(input.html !== undefined ? { html: input.html } : {}),
      }),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error("Email delivery deadline exceeded")),
          15000,
        );
      }),
    ]);
    if (emailError) throw emailError;
    if (!response?.success || !response.id)
      throw new Error("Email provider did not accept delivery");
    return { accepted: true };
  } catch (error) {
    const status =
      error && typeof error === "object" && "status" in error
        ? error.status
        : undefined;
    console.error("Reloop email delivery failed", {
      ...(typeof status === "number" ? { status } : {}),
    });
    // Provider errors may contain message content; do not expose them as causes.
    // eslint-disable-next-line preserve-caught-error
    throw new Error("Email delivery failed");
  } finally {
    clearTimeout(timeout);
  }
}

export function sendPasswordResetOtp(
  email: string,
  otp: string,
  admin = false,
) {
  return sendEmail({
    purpose: "auth",
    to: email,
    sensitive: admin,
    subject: admin
      ? "Your Traos by DigolTech admin password reset code"
      : "Your Traos by DigolTech password reset code",
    text: `Your password reset code is ${otp}. It expires in 10 minutes. Never share this code. If you did not request a reset, ignore this email.`,
    html: emailLayout(
      "Reset your password",
      `<p>We received a request to reset your Traos by DigolTech password. Enter this one-time code to continue:</p><div style="padding:20px;background:#fbeaea;border:1px solid #f2cbcb;border-radius:10px;text-align:center;margin:24px 0"><span style="font-size:32px;font-weight:700;letter-spacing:8px;color:#c62828">${escapeHtml(otp)}</span></div><p><strong>Expires in 10 minutes.</strong> Never share this code with anyone, including someone claiming to be support.</p>`,
      {
        eyebrow: "ACCOUNT SECURITY",
        preheader: "Your password reset code expires in 10 minutes.",
        footer:
          "If you did not request a password reset, ignore this email. Your password remains unchanged.",
      },
    ),
  });
}
export function sendRegistrationConfirmation(input: {
  email: string;
  firstName: string;
  verificationUrl: string;
  idempotencyKey?: string;
}) {
  return sendEmail({
    purpose: "auth",
    to: input.email,
    idempotencyKey: input.idempotencyKey,
    subject: "Confirm your Traos by DigolTech account",
    text: `Hi ${input.firstName}, welcome to Traos by DigolTech. Confirm your email here: ${input.verificationUrl}. This link expires in 24 hours.`,
    html: emailLayout(
      `Welcome, ${input.firstName}`,
      `<p>Thank you for joining Traos by DigolTech. Confirm your email address to secure your account and set up your travel business.</p>${emailButton("Confirm email address", input.verificationUrl)}<p style="font-size:12px;color:#647780">This verification link expires in 24 hours.</p>`,
      {
        eyebrow: "WELCOME ABOARD",
        preheader: "Verify your email to get your travel workspace ready.",
        footer:
          "If you did not create an account, you can safely ignore this email.",
      },
    ),
  });
}
export function sendEmailChangeConfirmation(input: {
  email: string;
  firstName: string;
  verificationUrl: string;
}) {
  return sendEmail({
    purpose: "auth",
    to: input.email,
    subject: "Confirm your new Traos by DigolTech email address",
    text: `Hi ${input.firstName}, confirm your new email address here: ${input.verificationUrl}. The link expires in 24 hours. After confirmation, sign in again with this address.`,
    html: emailLayout(
      "Confirm your new email address",
      `<p>Hi ${escapeHtml(input.firstName)}, confirm this address to update your account. Your current email stays active until you confirm.</p>${emailButton("Confirm new email", input.verificationUrl)}<p>The link expires in 24 hours. After confirmation, all active sessions end and you will need to sign in again with this address.</p>`,
      {
        eyebrow: "ACCOUNT SECURITY",
        footer:
          "If you did not request this change, do not confirm it. Contact your agency administrator for assistance.",
      },
    ),
  });
}
export function sendTeamInvitation(input: {
  email: string;
  firstName: string;
  inviterName: string;
  agencyName: string;
  invitationUrl: string;
}) {
  return sendEmail({
    purpose: "auth",
    to: input.email,
    subject: `${input.inviterName} invited you to ${input.agencyName}`,
    text: `Hi ${input.firstName}, ${input.inviterName} invited you to join ${input.agencyName} on Traos by DigolTech. Accept here: ${input.invitationUrl}. This invitation expires in 7 days.`,
    html: emailLayout(
      `Join ${input.agencyName}`,
      `<p>Hi ${escapeHtml(input.firstName)}, <strong>${escapeHtml(input.inviterName)}</strong> invited you to join <strong>${escapeHtml(input.agencyName)}</strong> on Traos by DigolTech.</p><p>Accept the invitation, choose a secure password, and start coordinating bookings and travel operations with your team.</p>${emailButton("Accept invitation", input.invitationUrl)}<p style="font-size:12px;color:#647780">Your invitation expires in 7 days. Your access is determined by your agency administrator.</p>`,
      {
        eyebrow: "TEAM INVITATION",
        footer:
          "If you were not expecting this invitation, contact the inviting agency before accepting it.",
      },
    ),
  });
}
export function sendTeamWelcome(input: {
  email: string;
  firstName: string;
  inviterName: string;
  agencyName: string;
  loginUrl: string;
}) {
  return sendEmail({
    purpose: "auth",
    to: input.email,
    subject: `Your ${input.agencyName} team account is ready`,
    text: `Hi ${input.firstName}, ${input.inviterName} added you to ${input.agencyName}. Sign in here: ${input.loginUrl}. Use the password shared with you by your agency administrator.`,
    html: emailLayout(
      "Your workspace is ready",
      `<p>Hi ${escapeHtml(input.firstName)}, <strong>${escapeHtml(input.inviterName)}</strong> added you to the <strong>${escapeHtml(input.agencyName)}</strong> team.</p><p>Sign in using the password provided separately by your agency administrator. Once signed in, review your profile and assigned access.</p>${emailButton("Open your workspace", input.loginUrl)}`,
      {
        eyebrow: "TEAM ACCOUNT",
        footer:
          "For help signing in or changing your access, contact your agency administrator. Never share your password.",
      },
    ),
  });
}
