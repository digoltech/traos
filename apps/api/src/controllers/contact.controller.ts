import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { sendError } from "../utils/api-response.js";

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[\p{L}\p{M}]+(?:[ .'-][\p{L}\p{M}]+)*$/u),
  email: z
    .email()
    .max(254)
    .transform((value) => value.toLowerCase()),
  phoneNumber: z
    .string()
    .trim()
    .refine(
      (value) =>
        /^\+?[0-9 ()-]+$/.test(value) &&
        /^\+?[1-9]\d{9,14}$/.test(value.replace(/[ ()-]/g, "")),
    )
    .transform((value) => value.replace(/[ ()-]/g, "")),
  subject: z.string().trim().min(3).max(150),
  message: z.string().trim().min(10).max(5000),
  website: z.string().optional(),
});
export async function sendContactInquiry(request: Request, response: Response) {
  const parsed = schema.safeParse(request.body);
  if (!parsed.success)
    return sendError(
      response,
      400,
      "INVALID_REQUEST",
      "Complete every field with valid details",
    );
  if (parsed.data.website)
    return response.json({ success: true, data: { received: true } });
  const { name, email, phoneNumber, subject, message } = parsed.data;
  await prisma.$transaction(async (tx) => {
    const inquiry = await tx.contactInquiry.create({
      data: { name, email, phoneNumber, subject, message },
    });
    await tx.billingJob.create({
      data: {
        key: `contact:${inquiry.id}`,
        kind: "CONTACT_INQUIRY",
        payload: { inquiryId: inquiry.id },
      },
    });
  });
  return response.json({ success: true, data: { received: true } });
}
