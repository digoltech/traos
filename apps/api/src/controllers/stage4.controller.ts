import type { Request, Response } from "express";
import { z } from "zod";
import * as service from "../services/stage4.service.js";
import { sendError } from "../utils/api-response.js";

async function run(
  res: Response,
  action: () => Promise<unknown>,
  status = 200,
) {
  try {
    return res.status(status).json({ success: true, data: await action() });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(
        res,
        400,
        "INVALID_REQUEST",
        "Request inputs are invalid",
      );
    const e = error as { statusCode?: number; code?: string };
    return sendError(
      res,
      e.statusCode ?? 500,
      e.code ?? "INTERNAL_SERVER_ERROR",
      error instanceof Error ? error.message : "Request failed",
    );
  }
}
const id = z.string().min(1);
export const notifications = (req: Request, res: Response) =>
  run(res, () =>
    req.method === "GET"
      ? service.listNotifications(
          req.auth!,
          z.object({
            cursor: z.string().min(1).optional(),
            search: z.string().trim().max(120).optional(),
            read: z.enum(["all", "read", "unread"]).optional(),
            category: z.string().max(50).optional(),
            visibility: z.enum(["active", "deleted", "all"]).default("active"),
          }).parse(req.query),
        )
      : service.updatePreferences(
          req.auth!,
          z
            .object({
              inApp: z.boolean(),
              email: z.boolean(),
              sms: z.boolean(),
              whatsapp: z.boolean(),
              browser: z.boolean().optional(),
              categories: z
                .partialRecord(
                  z.enum([
                    "bookings",
                    "cancellationRequests",
                    "cancellationResults",
                    "trial",
                    "subscriptionChanges",
                    "payments",
                  ]),
                  z.object({ email: z.boolean(), browser: z.boolean() }),
                )
                .optional(),
            })
            .parse(req.body),
        ),
  );
export const preferences = (req: Request, res: Response) =>
  run(res, () => service.getPreferences(req.auth!));
export const markAllRead = (req: Request, res: Response) =>
  run(res, () => service.markAllNotificationsRead(req.auth!));
export const markRead = (req: Request, res: Response) =>
  run(res, () =>
    service.markNotificationRead(req.auth!, id.parse(req.params.id)),
  );
export const markUnread = (req: Request, res: Response) =>
  run(res, () =>
    service.updateNotificationState(
      req.auth!,
      id.parse(req.params.id),
      "unread",
    ),
  );
export const deleteNotification = (req: Request, res: Response) =>
  run(res, () =>
    service.updateNotificationState(
      req.auth!,
      id.parse(req.params.id),
      "delete",
    ),
  );
export const restoreNotification = (req: Request, res: Response) =>
  run(res, () => service.restoreNotification(req.auth!, id.parse(req.params.id)));
export const requestCancellation = (req: Request, res: Response) =>
  run(
    res,
    () =>
      service.requestCancellation(
        req.auth!,
        id.parse(req.params.id),
        z.object({ reason: z.string().max(500).optional() }).parse(req.body)
          .reason,
      ),
    201,
  );
export const cancellationRequests = (req: Request, res: Response) =>
  run(res, () =>
    req.method === "GET"
      ? service.listCancellationRequests(req.auth!)
      : service.reviewCancellation(
          req.auth!,
          id.parse(req.params.id),
          z
            .object({
              approve: z.boolean(),
              note: z.string().max(500).optional(),
              chargeMode: z.enum(["NONE", "FIXED"]).default("NONE"),
              chargeAmount: z.number().min(0).multipleOf(0.01).optional(),
            })
            .parse(req.body),
        ),
  );
export const agencySettings = (req: Request, res: Response) =>
  run(res, () =>
    req.method === "GET"
      ? service.getAgencySettings(req.auth!)
      : service.updateAgencySettings(
          req.auth!,
          z
            .object({
              name: z.string().min(1).max(120),
              email: z.email().nullable().optional(),
              phone: z.string().max(40).nullable().optional(),
              address: z.string().max(500).nullable().optional(),
              city: z.string().max(120).nullable().optional(),
              state: z.string().max(120).nullable().optional(),
              country: z.string().max(120).nullable().optional(),
              gstNumber: z.string().max(30).nullable().optional(),
              websiteUrl: z
                .url()
                .startsWith("https://")
                .max(1000)
                .nullable()
                .optional(),
              facebookUrl: z
                .url()
                .startsWith("https://")
                .max(1000)
                .nullable()
                .optional(),
              instagramUrl: z
                .url()
                .startsWith("https://")
                .max(1000)
                .nullable()
                .optional(),
              xUrl: z
                .url()
                .startsWith("https://")
                .max(1000)
                .nullable()
                .optional(),
              linkedinUrl: z
                .url()
                .startsWith("https://")
                .max(1000)
                .nullable()
                .optional(),
              logoUrl: z
                .string()
                .url()
                .refine(
                  (value) => value.startsWith("https://"),
                  "Logo URL must use HTTPS",
                )
                .max(1000)
                .nullable()
                .optional(),
              signatureUrl: z
                .string()
                .url()
                .startsWith("https://")
                .max(1000)
                .nullable()
                .optional(),
            })
            .parse(req.body),
        ),
  );
export const agencyAsset = (req: Request, res: Response) =>
  run(res, () =>
    service.uploadAgencyAsset(
      req.auth!,
      z
        .object({
          kind: z.enum(["logo", "signature"]),
          mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
          base64: z.string().max(2_800_000),
        })
        .parse(req.body),
    ),
  );
export const testEmailNotification = (req: Request, res: Response) =>
  run(res, () => service.sendTestEmailNotification(req.auth!));
export const auditLogs = (req: Request, res: Response) =>
  run(res, () =>
    service.listAuditLogs(
      req.auth!,
      z
        .object({
          from: z.iso.datetime().optional(),
          to: z.iso.datetime().optional(),
          branchId: z.string().optional(),
          actorId: z.string().optional(),
          action: z.string().optional(),
          entityType: z.string().optional(),
        })
        .parse(req.query),
    ),
  );
export const subscription = (req: Request, res: Response) =>
  run(res, () =>
    req.method === "GET"
      ? service.getSubscription(req.auth!)
      : service.requestPlan(
          req.auth!,
          z
            .object({
              planName: z.string().min(1).max(80),
              price: z.number().min(0).max(1_000_000),
            })
            .parse(req.body),
        ),
  );
export const adminSubscription = (req: Request, res: Response) =>
  run(res, () =>
    service.adminSubscription(
      req.auth!,
      id.parse(req.params.agencyId),
      z
        .object({
          planName: z.string().min(1).max(80),
          price: z.number().min(0).max(1_000_000),
          status: z.enum(["TRIAL", "ACTIVE", "PAST_DUE", "CANCELED"]),
          trialEndsAt: z.iso.datetime().nullable().optional(),
          periodEndsAt: z.iso.datetime().nullable().optional(),
        })
        .parse(req.body),
    ),
  );
export const adminSubscriptionGet = (req: Request, res: Response) =>
  run(res, () =>
    service.getAdminSubscription(req.auth!, id.parse(req.params.agencyId)),
  );
export const invoices = (req: Request, res: Response) =>
  run(
    res,
    () =>
      req.method === "GET"
        ? service.invoices(
            req.auth!,
            typeof req.query.agencyId === "string"
              ? req.query.agencyId
              : undefined,
          )
        : service.createInvoice(
            req.auth!,
            z
              .object({
                agencyId: id,
                description: z.string().min(1).max(300),
                amount: z.number().positive().max(1_000_000),
                dueAt: z.iso.datetime().optional(),
              })
              .parse(req.body),
          ),
    req.method === "POST" ? 201 : 200,
  );
export const markInvoicePaid = (req: Request, res: Response) =>
  run(res, () => {
    const body = z
      .object({
        method: z.enum(["CASH", "BANK_TRANSFER", "CARD", "UPI", "OTHER"]),
        reference: z.string().max(200).optional(),
      })
      .parse(req.body);
    return service.markInvoicePaid(
      req.auth!,
      id.parse(req.params.id),
      body.method,
      body.reference,
    );
  });
