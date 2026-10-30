import type { Request, Response } from "express";
import { z } from "zod";
import { sendError } from "../utils/api-response.js";
import {
  csvCell,
  getPlatformReport,
  getPlatformReportRows,
  getReportOptions,
  reportSections,
  validateReportScope,
  type ReportFilters,
} from "../services/platform-reports.service.js";

const querySchema = z
  .object({
    section: z.enum(reportSections),
    from: z.iso.date(),
    to: z.iso.date(),
    timezone: z
      .string()
      .max(100)
      .default("UTC")
      .refine((value) => {
        try {
          new Intl.DateTimeFormat("en", { timeZone: value });
          return true;
        } catch {
          return false;
        }
      }),
    agencyId: z.string().min(1).optional(),
    branchId: z.string().min(1).optional(),
    tripType: z.enum(["TRANSPORT", "TOUR"]).optional(),
    page: z.coerce.number().int().min(1).max(100000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine(
    (value) => value.from <= value.to,
    "From date must be on or before to date",
  );

function parseQuery(request: Request): ReportFilters {
  return querySchema.parse(request.query);
}

function failure(response: Response, error: unknown) {
  if (error instanceof z.ZodError)
    return sendError(
      response,
      400,
      "INVALID_REQUEST",
      error.issues[0]?.message ?? "Invalid report filters",
    );
  const known = error as {
    statusCode?: number;
    code?: string;
    message?: string;
  };
  if (known.statusCode)
    return sendError(
      response,
      known.statusCode,
      known.code ?? "INVALID_REQUEST",
      known.message ?? "Invalid report scope",
    );
  console.error(error);
  return sendError(
    response,
    500,
    "INTERNAL_SERVER_ERROR",
    "Unable to load report",
  );
}

export async function platformReport(request: Request, response: Response) {
  try {
    const result = await getPlatformReport(parseQuery(request));
    return response.json({ success: true, data: result });
  } catch (error) {
    return failure(response, error);
  }
}

export async function platformReportOptions(
  request: Request,
  response: Response,
) {
  try {
    const agencyId = z.string().min(1).optional().parse(request.query.agencyId);
    return response.json({
      success: true,
      data: await getReportOptions(agencyId),
    });
  } catch (error) {
    return failure(response, error);
  }
}

export async function platformReportCsv(request: Request, response: Response) {
  try {
    const filters = parseQuery(request);
    await validateReportScope(filters);
    const headers = [
      "Section",
      "From",
      "To",
      "Timezone",
      "Date basis",
      "Name",
      "Agency",
      "Branch",
      "Status",
      "Bookings",
      "Confirmed",
      "Cancellations",
      "Trips",
      "Sold places",
      "Capacity",
      "Occupancy %",
      "Currency",
      "Gross booked",
      "Payments",
      "Refunds",
      "Net collections",
    ];
    response.setHeader("Content-Type", "text/csv; charset=utf-8");
    response.setHeader(
      "Content-Disposition",
      `attachment; filename="platform-${filters.section}-${filters.from}-${filters.to}.csv"`,
    );
    response.write(`\uFEFF${headers.map(csvCell).join(",")}\r\n`);
    let page = 1;
    let total: number | undefined;
    while (true) {
      const report = await getPlatformReportRows(
        {
          ...filters,
          page,
          limit: 100,
        },
        { validatedScope: true, knownTotal: total },
      );
      total = report.meta.total;
      for (const row of report.rows) {
        for (const money of row.currencies.length ? row.currencies : [null]) {
          const values = [
            filters.section,
            filters.from,
            filters.to,
            filters.timezone,
            "Bookings: creation; collections: transaction; trips/occupancy: travel",
            row.name,
            row.agencyName,
            row.branchName,
            row.status,
            row.bookings,
            row.confirmed,
            row.cancellations,
            row.trips,
            row.sold,
            row.capacity,
            row.occupancyPercent,
            money?.currency,
            money?.grossBooked,
            money?.payments,
            money?.refunds,
            money?.netCollections,
          ];
          response.write(`${values.map(csvCell).join(",")}\r\n`);
        }
      }
      if (page * 100 >= report.meta.total) break;
      page++;
    }
    return response.end();
  } catch (error) {
    if (response.headersSent)
      return response.destroy(error instanceof Error ? error : undefined);
    return failure(response, error);
  }
}
