import "dotenv/config";
import { z } from "zod";

const environmentSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    BUS_UPLOAD_DIR: z.string().trim().min(1).optional(),
    BUS_ASSET_PUBLIC_BASE_URL: z.url().optional(),
    DATABASE_URL: z.string().url().optional(),
    DIRECT_URL: z.string().url().optional(),
    COOKIE_DOMAIN: z.string().trim().min(1).optional(),
    JWT_SECRET: z.string().min(32),
    CORS_ORIGIN: z.string().url().optional(),
    ADMIN_MFA_ENCRYPTION_KEY: z
      .string()
      .regex(/^[a-fA-F0-9]{64}$/)
      .optional(),
    WEB_URL: z.string().url().default("http://localhost:3000"),
    RELOOP_API_KEY: z.string().trim().optional(),
    MAIL_FROM: z.string().trim().min(3).optional(),
    AUTH_MAIL_FROM: z.string().trim().min(3).optional(),
    CONTACT_EMAIL: z.email().optional(),
    SUPABASE_URL: z.url().optional(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
    SUPABASE_STORAGE_BUCKET: z.string().optional(),
    WEB_PUSH_PUBLIC_KEY: z.string().min(1).optional(),
    WEB_PUSH_PRIVATE_KEY: z.string().min(1).optional(),
    WEB_PUSH_CONTACT: z
      .string()
      .regex(/^(mailto:|https:\/\/)/)
      .optional(),
    RAZORPAY_KEY_ID: z
      .string()
      .regex(/^rzp_(test|live)_/)
      .optional(),
    RAZORPAY_KEY_SECRET: z.string().min(1).optional(),
    RAZORPAY_WEBHOOK_SECRET: z.string().min(1).optional(),
    SMS_PROVIDER_URL: z.string().url().optional(),
    SMS_PROVIDER_TOKEN: z.string().optional(),
    WHATSAPP_PROVIDER_URL: z.string().url().optional(),
    WHATSAPP_PROVIDER_TOKEN: z.string().optional(),
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV !== "production") return;
    for (const [key, candidate] of [
      ["DATABASE_URL", value.DATABASE_URL],
      ["ADMIN_MFA_ENCRYPTION_KEY", value.ADMIN_MFA_ENCRYPTION_KEY],
      ["RELOOP_API_KEY", value.RELOOP_API_KEY],
      ["MAIL_FROM", value.MAIL_FROM],
      ["AUTH_MAIL_FROM", value.AUTH_MAIL_FROM],
      ["CONTACT_EMAIL", value.CONTACT_EMAIL],
    ] as const) {
      if (!candidate)
        context.addIssue({
          code: "custom",
          path: [key],
          message: `${key} is required in production`,
        });
    }
    if (!value.WEB_URL.startsWith("https://"))
      context.addIssue({
        code: "custom",
        path: ["WEB_URL"],
        message: "WEB_URL must use HTTPS in production",
      });
    if (
      value.BUS_ASSET_PUBLIC_BASE_URL &&
      !value.BUS_ASSET_PUBLIC_BASE_URL.startsWith("https://")
    )
      context.addIssue({
        code: "custom",
        path: ["BUS_ASSET_PUBLIC_BASE_URL"],
        message: "BUS_ASSET_PUBLIC_BASE_URL must use HTTPS in production",
      });
    if (value.CORS_ORIGIN && !value.CORS_ORIGIN.startsWith("https://"))
      context.addIssue({
        code: "custom",
        path: ["CORS_ORIGIN"],
        message: "CORS_ORIGIN must use HTTPS in production",
      });
    for (const [key, connection] of [
      ["DATABASE_URL", value.DATABASE_URL],
    ] as const) {
      if (!connection) continue;
      const url = new URL(connection);
      if (
        url.searchParams.get("sslmode") !== "verify-full" ||
        !url.searchParams.get("sslrootcert")
      )
        context.addIssue({
          code: "custom",
          path: [key],
          message: `${key} must use sslmode=verify-full and sslrootcert in production`,
        });
    }
    for (const [key, sender] of [
      ["MAIL_FROM", value.MAIL_FROM],
      ["AUTH_MAIL_FROM", value.AUTH_MAIL_FROM],
    ] as const) {
      if (
        sender &&
        (sender.includes("reloop.email") ||
          sender.includes("reloop.sh") ||
          sender.includes("your-verified-domain"))
      )
        context.addIssue({
          code: "custom",
          path: [key],
          message: `${key} must use a verified production sender domain`,
        });
    }
    // if (Boolean(value.SMS_PROVIDER_URL) !== Boolean(value.SMS_PROVIDER_TOKEN))
    //   context.addIssue({
    //     code: "custom",
    //     path: ["SMS_PROVIDER_TOKEN"],
    //     message: "Configure both SMS provider URL and token",
    //   });
    // if (
    //   Boolean(value.WHATSAPP_PROVIDER_URL) !==
    //   Boolean(value.WHATSAPP_PROVIDER_TOKEN)
    // )
    //   context.addIssue({
    //     code: "custom",
    //     path: ["WHATSAPP_PROVIDER_TOKEN"],
    //     message: "Configure both WhatsApp provider URL and token",
    //   });
    // for (const [key, endpoint] of [
    //   ["SMS_PROVIDER_URL", value.SMS_PROVIDER_URL],
    //   ["WHATSAPP_PROVIDER_URL", value.WHATSAPP_PROVIDER_URL],
    // // ] as const) {
    //   if (endpoint && !endpoint.startsWith("https://"))
    //     context.addIssue({
    //       code: "custom",
    //       path: [key],
    //       message: `${key} must use HTTPS in production`,
    //     });
    // }
  })
  .transform((value) => ({
    ...value,
    CORS_ORIGIN: value.CORS_ORIGIN ?? value.WEB_URL,
    MAIL_FROM: value.MAIL_FROM ?? "DigolTech <no-reply@mail.digoltech.com>",
    AUTH_MAIL_FROM:
      value.AUTH_MAIL_FROM ?? "DigolTech <auth@mail.digoltech.com>",
  }));

export const environment = environmentSchema.parse(process.env);
