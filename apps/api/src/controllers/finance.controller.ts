import type { Request, Response } from "express";
import { z } from "zod";
import ExcelJS from "exceljs";
import * as service from "../services/finance.service.js";
import * as commission from "../services/commission.service.js";
import { sendError } from "../utils/api-response.js";
export const people = (req: Request, res: Response) =>
  run(res, () =>
    service.listFinancePeople(
      req.auth!,
      typeof req.query.agencyId === "string" ? req.query.agencyId : undefined,
    ),
  );
import { sendBookingNotifications } from "../services/stage4.service.js";

async function run(res: Response, action: () => Promise<unknown>) {
  try {
    return res.json({ success: true, data: await action() });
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
const method = z.enum(["CASH", "BANK_TRANSFER", "CARD", "UPI", "OTHER"]);
const money = z.number().positive().multipleOf(0.01);
const commissionDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => { const date = new Date(`${value}T00:00:00.000Z`); return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value; });
const commissionTimezone = z.string().default("Asia/Kolkata").refine((value) => { try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; } });
const commissionFilters = z.object({ agencyId: z.string().optional(), branchId: z.string().optional(), agentId: z.string().optional(), from: commissionDate.optional(), to: commissionDate.optional(), status: z.enum(["CONFIRMED", "CANCELLED"]).optional(), search: z.string().max(100).optional(), sort: z.enum(["date", "booking", "branch", "employee", "status", "total", "tax", "refunds", "eligibleBase", "earned", "paid", "remaining"]).optional(), direction: z.enum(["asc", "desc"]).optional(), page: z.coerce.number().int().positive().optional(), limit: z.coerce.number().int().positive().optional(), timezone: commissionTimezone });
const commissionInput = z.object({ agencyId: z.string().optional(), branchId: z.string().optional(), agentId: z.string().min(1), from: commissionDate, to: commissionDate, timezone: commissionTimezone, mode: z.enum(["PERCENTAGE", "AMOUNT"]), value: z.number().min(0).multipleOf(0.01) });
export const commissionReport = (req: Request, res: Response) => run(res, () => commission.report(req.auth!, commissionFilters.parse(req.query)));
export const commissionHistory = (req: Request, res: Response) => run(res, () => commission.history(req.auth!, commissionFilters.parse(req.query)));
export const commissionPreview = (req: Request, res: Response) => run(res, () => commission.preview(req.auth!, commissionInput.parse(req.body)));
export const commissionSettle = (req: Request, res: Response) => run(res, () => commission.settle(req.auth!, commissionInput.extend({ payoutAmount: z.number().min(0).multipleOf(0.01), method, reference: z.string().max(200).optional(), idempotencyKey: z.string().uuid() }).parse(req.body)));
export const settings = (req: Request, res: Response) =>
  run(res, () =>
    req.method === "GET"
      ? service.getSettings(
          req.auth!,
          typeof req.query.agencyId === "string"
            ? req.query.agencyId
            : undefined,
        )
      : service.saveSettings(
          req.auth!,
          z
            .object({
              agencyId: z.string().min(1).optional(),
              gstRate: z.number().min(0).max(100),
              gstAfterDiscount: z.boolean(),
              commissionType: z.enum(["FIXED", "PERCENTAGE"]),
              commissionValue: z.number().min(0),
              tiers: z.array(
                z.object({
                  hoursBeforeDeparture: z.number().min(0),
                  feePercent: z.number().min(0).max(100),
                }),
              ),
            })
            .parse(req.body),
        ),
  );
export const bookingFinance = (req: Request, res: Response) =>
  run(res, () =>
    service.getBookingFinanceByPnr(
      req.auth!,
      z.string().min(1).parse(req.params.pnr),
    ),
  );
export const cancellationQuote = (req: Request, res: Response) =>
  run(res, () =>
    service.getCancellationQuote(
      req.auth!,
      z.string().min(1).parse(req.params.id),
      {
        mode: z
          .enum(["NONE", "FIXED"])
          .default("NONE")
          .parse(req.query.chargeMode),
        amount: z.coerce
          .number()
          .min(0)
          .multipleOf(0.01)
          .optional()
          .parse(req.query.chargeAmount),
      },
    ),
  );
export const payment = (req: Request, res: Response) =>
  run(res, () =>
    service.recordPayment(
      req.auth!,
      z.string().min(1).parse(req.params.id),
      z
        .object({
          amount: money,
          method,
          reference: z.string().max(200).optional(),
        })
        .parse(req.body),
    ),
  );
export const cancellation = (req: Request, res: Response) =>
  run(res, async () => {
    const input = z
      .object({
        reason: z.string().max(500).optional(),
        chargeMode: z.enum(["NONE", "FIXED"]).default("NONE"),
        chargeAmount: z.number().min(0).multipleOf(0.01).optional(),
        refundMethod: method.optional(),
        refundReference: z.string().max(200).optional(),
      })
      .parse(req.body);
    const result = await service.cancelBooking(
      req.auth!,
      z.string().min(1).parse(req.params.id),
      input.reason,
      { mode: input.chargeMode, amount: input.chargeAmount },
      undefined,
      input.refundMethod
        ? { method: input.refundMethod, reference: input.refundReference }
        : undefined,
    );
    await sendBookingNotifications(
      result.bookingId,
      "CANCELLATION_APPROVED",
    ).catch((error) =>
      console.error("Cancellation notification failed", error),
    );
    return result;
  });
export const refund = (req: Request, res: Response) =>
  run(res, () =>
    service.recordRefund(
      req.auth!,
      z.string().min(1).parse(req.params.id),
      z
        .object({
          amount: money,
          method,
          reference: z.string().max(200).optional(),
        })
        .parse(req.body),
    ),
  );
export const settlement = (req: Request, res: Response) =>
  run(res, () =>
    service.postSettlement(
      req.auth!,
      z
        .object({
          party: z.enum(["AGENT", "OPERATOR"]),
          partyId: z.string().min(1),
          amount: money,
          method,
          reference: z.string().max(200).optional(),
        })
        .parse(req.body),
    ),
  );
export const ledger = (req: Request, res: Response) =>
  run(res, () =>
    service.listLedger(
      req.auth!,
      reportDate(req, "from"),
      reportDate(req, "to"),
      reportFilters(req),
    ),
  );
export const ledgerRecord = (req: Request, res: Response) => run(res, () => service.getLedgerEntry(req.auth!, z.string().min(1).parse(req.params.id)));
export const cancellationActivity = (req: Request, res: Response) =>
  run(res, () =>
    service.getCancellationActivity(
      req.auth!,
      reportDate(req, "from"),
      reportDate(req, "to"),
      reportFilters(req),
    ),
  );
function reportFilters(req: Request) {
  return {
    agencyId:
      typeof req.query.agencyId === "string" ? req.query.agencyId : undefined,
    branchId:
      typeof req.query.branchId === "string" ? req.query.branchId : undefined,
    agentId:
      typeof req.query.agentId === "string" ? req.query.agentId : undefined,
    tripId: typeof req.query.tripId === "string" ? req.query.tripId : undefined,
  };
}
function reportDate(req: Request, name: "from" | "to") {
  const value = req.query[name];
  return value === undefined ? undefined : z.iso.date().parse(value);
}
export const reports = (req: Request, res: Response) =>
  run(res, () =>
    service.getReports(
      req.auth!,
      reportDate(req, "from"),
      reportDate(req, "to"),
      reportFilters(req),
      z
        .object({
          page: z.coerce.number().int().min(1).max(100000).optional(),
          limit: z.coerce.number().int().min(1).max(100).optional(),
          search: z.string().trim().max(100).optional(),
          timezone: z
            .string()
            .max(100)
            .refine((value) => {
              try {
                new Intl.DateTimeFormat("en", { timeZone: value });
                return true;
              } catch {
                return false;
              }
            }, "Invalid timezone")
            .optional(),
          status: z.enum(["CONFIRMED", "CANCELLED"]).optional(),
        })
        .parse(req.query),
    ),
  );
export async function exportReport(req: Request, res: Response) {
  try {
    const from = reportDate(req, "from");
    const to = reportDate(req, "to");
    const filters = reportFilters(req);
    const activity =
      req.query.reportType === "cancellations"
        ? await service.getCancellationActivity(req.auth!, from, to, filters)
        : null;
    const report = activity
      ? null
      : await service.getReports(req.auth!, from, to, filters, {
          allBookings: true,
          search: z.string().trim().max(100).optional().parse(req.query.search),
          status: z
            .enum(["CONFIRMED", "CANCELLED"])
            .optional()
            .parse(req.query.status),
        });
    const rows = activity
      ? [
          [
            "PNR",
            "Event date",
            "Type",
            "Booking total",
            "Cancellation fee",
            "Refund eligible",
            "Amount",
            "Method",
            "Reference",
          ],
          ...activity.map((item) => [
            item.pnr,
            item.date.toISOString(),
            item.type,
            Number(item.bookingTotal).toFixed(2),
            Number(item.feeAmount ?? 0).toFixed(2),
            Number(item.eligibleRefund ?? 0).toFixed(2),
            Number(item.amount).toFixed(2),
            item.method ?? "",
            item.reference ?? "",
          ]),
        ]
      : [
          [
            "PNR",
            "Created",
            "Status",
            "Amount",
            "GST",
            "Commission",
            "Cancellation fee",
            "Refund eligible",
            "Refund recorded",
          ],
          ...report!.bookings.map((b) => [
            b.pnr,
            b.createdAt.toISOString(),
            b.status,
            Number(b.totalAmount).toFixed(2),
            Number(b.taxAmount).toFixed(2),
            Number(b.commissionAmount).toFixed(2),
            Number(b.cancellation?.feeAmount ?? 0).toFixed(2),
            Number(b.cancellation?.eligibleRefund ?? 0).toFixed(2),
            b.refunds
              .reduce((sum, item) => sum + Number(item.amount), 0)
              .toFixed(2),
          ]),
        ];
    const kind = req.params.format;
    if (kind === "excel") {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet(
        activity ? "Cancellations" : "Bookings",
        {
          views: [{ state: "frozen", ySplit: 1 }],
        },
      );
      sheet.addRows(rows);
      sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      sheet.getRow(1).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF17334A" },
      };
      sheet.getRow(1).height = 24;
      sheet.columns.forEach((column, index) => {
        column.width = Math.min(
          32,
          Math.max(
            14,
            ...rows.map((row) => String(row[index] ?? "").length + 2),
          ),
        );
      });
      sheet.autoFilter = `A1:${String.fromCharCode(64 + rows[0]!.length)}1`;
      const body = await workbook.xlsx.writeBuffer();
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename=${activity ? "cancellation-refund" : "finance"}-report.xlsx`,
      );
      return res.send(Buffer.from(body));
    }
    if (kind !== "pdf")
      return sendError(
        res,
        400,
        "INVALID_FORMAT",
        "Export format must be excel or pdf",
      );
    const lines = rows.flatMap(
      (row) =>
        row
          .join("  |  ")
          .replace(/\s+/g, " ")
          .match(/.{1,100}/g) ?? [""],
    );
    const pages = Array.from(
      { length: Math.max(1, Math.ceil(lines.length / 48)) },
      (_, page) => lines.slice(page * 48, (page + 1) * 48),
    );
    const pageIds = pages.map((_, i) => 4 + i * 2);
    const objects = [
      `<< /Type /Catalog /Pages 2 0 R >>`,
      `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`,
      `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`,
    ];
    for (let page = 0; page < pages.length; page++) {
      const pageId = 4 + page * 2;
      const streamId = pageId + 1;
      objects.push(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${streamId} 0 R >>`,
      );
      const stream = `${pages[page]!.map((line, index) => `BT /F1 8 Tf 36 ${800 - index * 16} Td (${line.replace(/[\\()]/g, "\\$&").replace(/[^\x20-\x7E]/g, " ")}) Tj ET`).join("\n")}\n`;
      objects.push(
        `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
      );
    }
    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    for (let i = 0; i < objects.length; i++) {
      offsets.push(Buffer.byteLength(pdf));
      pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    }
    const xref = Buffer.byteLength(pdf);
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets
      .slice(1)
      .map((o) => `${String(o).padStart(10, "0")} 00000 n \n`)
      .join(
        "",
      )}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=${activity ? "cancellation-refund" : "finance"}-report.pdf`,
    );
    return res.send(Buffer.from(pdf));
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(
        res,
        400,
        "INVALID_REQUEST",
        "Report dates must use YYYY-MM-DD",
      );
    const e = error as { statusCode?: number; code?: string };
    return sendError(
      res,
      e.statusCode ?? 500,
      e.code ?? "INTERNAL_SERVER_ERROR",
      error instanceof Error ? error.message : "Export failed",
    );
  }
}
