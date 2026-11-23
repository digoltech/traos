import { prisma } from "../config/prisma.js";
import { environment } from "../config/env.js";
import { emailLayout, escapeHtml } from "./email-templates.js";
import { sendEmail } from "./email.service.js";

export async function deliverContactInquiry(inquiryId: string) {
  if (!environment.CONTACT_EMAIL)
    throw new Error("CONTACT_EMAIL is not configured");
  const inquiry = await prisma.contactInquiry.findUniqueOrThrow({
    where: { id: inquiryId },
  });
  const { name, email, phoneNumber, subject, message } = inquiry;
  await sendEmail({
    to: environment.CONTACT_EMAIL,
    subject: `Traos by DigolTech contact: ${subject}`,
    text: `New contact inquiry ${inquiry.id}\nFrom: ${name} <${email}>\nMobile: ${phoneNumber ?? ""}\nSubject: ${subject}\n\n${message}`,
    html: emailLayout(
      "New contact inquiry",
      `<p><strong>${escapeHtml(name)}</strong> sent a message through the website.</p><p>Reply to: <a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a><br>Mobile: ${escapeHtml(phoneNumber ?? "")}<br>Reference: ${escapeHtml(inquiry.id)}</p><div style="border-left:3px solid #c62828;padding:16px 20px;background:#f7f9fa;margin-top:22px"><p><strong>${escapeHtml(subject)}</strong></p><p style="margin:0">${escapeHtml(message).replace(/\n/g, "<br>")}</p></div>`,
      {
        eyebrow: "WEBSITE CONTACT",
        footer:
          "This message was submitted through the Traos by DigolTech contact form. Reply directly to the sender’s email address.",
      },
    ),
  });
}
