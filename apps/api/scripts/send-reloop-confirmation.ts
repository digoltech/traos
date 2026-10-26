import Reloop from "reloop-email";
import { environment } from "../src/config/env.js";
import { sendEmail } from "../src/services/email.service.js";

// Run manually from the API workspace: bun run email:confirm
// Never automatically retry: a failed/expired request may still be accepted.
try {
  if (!environment.RELOOP_API_KEY)
    throw new Error("RELOOP_API_KEY is required");

  const reloop = new Reloop({ apiKey: environment.RELOOP_API_KEY });
  const { domains, domainError } = await reloop.domain.list({
    q: "mail.digoltech.com",
    limit: 100,
  });
  if (domainError) {
    console.error("Unable to check Reloop sending domain", {
      status: domainError.status,
    });
    throw new Error("Sending domain verification could not be confirmed");
  }
  const domain = domains.domains.find(
    (candidate) => candidate.domain === "mail.digoltech.com",
  );
  if (
    !domain ||
    domain.status !== "active" ||
    !domain.isSendingEmailEnabled ||
    !domain.userVerifiedDomain ||
    !domain.systemVerified
  )
    throw new Error(
      "Verify mail.digoltech.com DNS records and enable sending in Reloop before sending the confirmation email",
    );

  const result = await sendEmail({
    purpose: "transactional",
    to: "rahilisvahora@gmail.com",
    subject: "Your Reloop account is ready to send",
    text: "This email confirms your Reloop account can send to digoltech@gmail.com.",
  });
  if (!result.accepted) throw new Error("Confirmation email was not accepted");
  console.info("Reloop accepted the confirmation email");
} catch (error) {
  console.error(error instanceof Error ? error.message : "Confirmation failed");
  process.exitCode = 1;
}
