import type { Request, Response } from "express";
import { z } from "zod";
import { Prisma, RecordStatus } from "@prisma/client";
import {
  createAgency,
  createAgent,
  createBranch,
  deleteManagementRecord,
  restoreManagementRecord,
  getAgency,
  getAgent,
  getAgentPerformance,
  getBranch,
  getDashboardSummary,
  listAgencies,
  listAgents,
  listBranches,
  normalizeStatus,
  updateAgency,
  updateAgent,
  updateBranch,
} from "../services/management.service.js";
import { sendError } from "../utils/api-response.js";
import { createEmailVerificationToken } from "../services/auth.service.js";
import { sendRegistrationConfirmation } from "../services/email.service.js";
import { environment } from "../config/env.js";

const idParam = z.string().min(1);
const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().optional(),
  status: z.string().optional(),
  visibility: z.enum(["active", "deleted", "all"]).default("active"),
});

function handleServiceError(response: Response, error: unknown) {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  )
    return sendError(
      response,
      409,
      "CONFLICT",
      "A record with these details already exists",
    );
  const status =
    error && typeof error === "object" && "statusCode" in error
      ? Number((error as { statusCode?: number }).statusCode)
      : 500;
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code?: string }).code)
      : "INTERNAL_SERVER_ERROR";
  const message = error instanceof Error ? error.message : "Request failed";
  return sendError(
    response,
    status || 500,
    code || "INTERNAL_SERVER_ERROR",
    message,
  );
}

export async function getSummary(request: Request, response: Response) {
  try {
    const result = await getDashboardSummary(request.auth!);
    return response.json(result);
  } catch (error) {
    return handleServiceError(response, error);
  }
}

export async function listAgenciesController(
  request: Request,
  response: Response,
) {
  try {
    const query = querySchema.parse(request.query);
    const result = await listAgencies(request.auth!, {
      page: query.page,
      limit: query.limit,
      search: query.search,
      status: normalizeStatus(query.status),
      visibility: query.visibility,
    });
    return response.json({ success: true, ...result });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Invalid pagination or filter parameters",
      );
    return handleServiceError(response, error);
  }
}

export async function getAgencyController(
  request: Request,
  response: Response,
) {
  try {
    const agencyId = idParam.parse(request.params.id);
    const agency = await getAgency(request.auth!, agencyId);
    return response.json({ success: true, data: agency });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(response, 400, "INVALID_REQUEST", "Invalid agency id");
    return handleServiceError(response, error);
  }
}

export async function createAgencyController(
  request: Request,
  response: Response,
) {
  try {
    const payload = z
      .object({
        name: z.string().min(2),
        slug: z.string().min(2),
        email: z.string().email().optional().or(z.literal("")),
        phone: z.string().optional(),
        address: z.string().optional(),
        city: z.string().optional(),
        state: z.string().optional(),
        country: z.string().optional(),
        status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
      })
      .parse(request.body);
    const agency = await createAgency(request.auth!, {
      name: payload.name,
      slug: payload.slug,
      email: payload.email || null,
      phone: payload.phone || null,
      address: payload.address || null,
      city: payload.city || null,
      state: payload.state || null,
      country: payload.country || null,
      status: payload.status
        ? RecordStatus[payload.status as keyof typeof RecordStatus]
        : undefined,
    });
    return response.status(201).json({ success: true, data: agency });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Agency inputs are invalid",
      );
    return handleServiceError(response, error);
  }
}

export async function updateAgencyController(
  request: Request,
  response: Response,
) {
  try {
    const agencyId = idParam.parse(request.params.id);
    const payload = z
      .object({
        name: z.string().min(2).optional(),
        slug: z.string().min(2).optional(),
        email: z.string().email().optional().or(z.literal("")),
        phone: z.string().optional(),
        address: z.string().optional(),
        city: z.string().optional(),
        state: z.string().optional(),
        country: z.string().optional(),
        status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
      })
      .parse(request.body);
    const agency = await updateAgency(request.auth!, agencyId, {
      name: payload.name,
      slug: payload.slug,
      email: payload.email || null,
      phone: payload.phone || null,
      address: payload.address || null,
      city: payload.city || null,
      state: payload.state || null,
      country: payload.country || null,
      status: payload.status
        ? RecordStatus[payload.status as keyof typeof RecordStatus]
        : undefined,
    });
    return response.json({ success: true, data: agency });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Agency update payload is invalid",
      );
    return handleServiceError(response, error);
  }
}

export async function deleteAgencyController(
  request: Request,
  response: Response,
) {
  try {
    const agencyId = idParam.parse(request.params.id);
    const agency = await deleteManagementRecord(request.auth!, "agencies", agencyId);
    return response.json({ success: true, data: agency });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(response, 400, "INVALID_REQUEST", "Invalid agency id");
    return handleServiceError(response, error);
  }
}

export async function listBranchesController(
  request: Request,
  response: Response,
) {
  try {
    const agencyId = idParam.parse(request.params.agencyId);
    const query = querySchema
      .extend({ status: z.string().optional() })
      .parse(request.query);
    const result = await listBranches(request.auth!, agencyId, {
      page: query.page,
      limit: query.limit,
      search: query.search,
      status: normalizeStatus(query.status),
      visibility: query.visibility,
    });
    return response.json({ success: true, ...result });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Invalid branch list parameters",
      );
    return handleServiceError(response, error);
  }
}

export async function getBranchController(
  request: Request,
  response: Response,
) {
  try {
    const branchId = idParam.parse(request.params.id);
    const branch = await getBranch(request.auth!, branchId);
    return response.json({ success: true, data: branch });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(response, 400, "INVALID_REQUEST", "Invalid branch id");
    return handleServiceError(response, error);
  }
}

export async function createBranchController(
  request: Request,
  response: Response,
) {
  try {
    const agencyId = idParam.parse(request.params.agencyId);
    const payload = z
      .object({
        name: z.string().min(2),
        code: z.string().min(2),
        email: z.string().email().optional().or(z.literal("")),
        phone: z.string().optional(),
        address: z.string().optional(),
        city: z.string().optional(),
        state: z.string().optional(),
        country: z.string().optional(),
        status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
      })
      .parse(request.body);
    const branch = await createBranch(request.auth!, agencyId, {
      name: payload.name,
      code: payload.code,
      email: payload.email || null,
      phone: payload.phone || null,
      address: payload.address || null,
      city: payload.city || null,
      state: payload.state || null,
      country: payload.country || null,
      status: payload.status
        ? RecordStatus[payload.status as keyof typeof RecordStatus]
        : undefined,
    });
    return response.status(201).json({ success: true, data: branch });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Branch inputs are invalid",
      );
    return handleServiceError(response, error);
  }
}

export async function updateBranchController(
  request: Request,
  response: Response,
) {
  try {
    const branchId = idParam.parse(request.params.id);
    const payload = z
      .object({
        name: z.string().min(2).optional(),
        code: z.string().min(2).optional(),
        email: z.string().email().optional().or(z.literal("")),
        phone: z.string().optional(),
        address: z.string().optional(),
        city: z.string().optional(),
        state: z.string().optional(),
        country: z.string().optional(),
        status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
      })
      .parse(request.body);
    const branch = await updateBranch(request.auth!, branchId, {
      name: payload.name,
      code: payload.code,
      email: payload.email || null,
      phone: payload.phone || null,
      address: payload.address || null,
      city: payload.city || null,
      state: payload.state || null,
      country: payload.country || null,
      status: payload.status
        ? RecordStatus[payload.status as keyof typeof RecordStatus]
        : undefined,
    });
    return response.json({ success: true, data: branch });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Branch update payload is invalid",
      );
    return handleServiceError(response, error);
  }
}

export async function deleteBranchController(
  request: Request,
  response: Response,
) {
  try {
    const branchId = idParam.parse(request.params.id);
    const branch = await deleteManagementRecord(request.auth!, "branches", branchId);
    return response.json({ success: true, data: branch });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(response, 400, "INVALID_REQUEST", "Invalid branch id");
    return handleServiceError(response, error);
  }
}

export async function listAgentsController(
  request: Request,
  response: Response,
) {
  try {
    const agencyId = idParam.parse(request.params.agencyId);
    const query = querySchema
      .extend({
        branchId: z.string().optional(),
        status: z.string().optional(),
      })
      .parse(request.query);
    const result = await listAgents(request.auth!, agencyId, {
      page: query.page,
      limit: query.limit,
      search: query.search,
      status: normalizeStatus(query.status),
      visibility: query.visibility,
      branchId: query.branchId,
    });
    return response.json({ success: true, ...result });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Invalid agent list parameters",
      );
    return handleServiceError(response, error);
  }
}

export async function getAgentController(request: Request, response: Response) {
  try {
    const agentId = idParam.parse(request.params.id);
    const agent = await getAgent(request.auth!, agentId);
    return response.json({ success: true, data: agent });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(response, 400, "INVALID_REQUEST", "Invalid agent id");
    return handleServiceError(response, error);
  }
}

export async function getAgentPerformanceController(request: Request, response: Response) {
  try {
    const agentId = idParam.parse(request.params.id);
    const performance = await getAgentPerformance(request.auth!, agentId);
    return response.json({ success: true, data: performance });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(response, 400, "INVALID_REQUEST", "Invalid agent id");
    return handleServiceError(response, error);
  }
}

export async function createAgentController(
  request: Request,
  response: Response,
) {
  try {
    const agencyId = idParam.parse(request.params.agencyId);
    const payload = z
      .object({
        firstName: z.string().min(1),
        lastName: z.string().min(1),
        email: z.string().email(),
        phone: z.string().optional(),
        branchId: z.string().optional(),
        branchIds: z.array(z.string().min(1)).max(100).optional(),
        password: z.string().min(8).optional(),
        roleId: z.string().min(1).optional(),
        status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
      })
      .parse(request.body);
    const agent = await createAgent(request.auth!, agencyId, {
      firstName: payload.firstName,
      lastName: payload.lastName,
      email: payload.email,
      phone: payload.phone || null,
      branchId: payload.branchId || null,
      password: payload.password,
      status: payload.status
        ? RecordStatus[payload.status as keyof typeof RecordStatus]
        : undefined,
      roleId: payload.roleId,
    });
    return response.status(201).json({ success: true, data: agent });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Agent details are invalid",
      );
    return handleServiceError(response, error);
  }
}

export async function updateAgentController(
  request: Request,
  response: Response,
) {
  try {
    const agentId = idParam.parse(request.params.id);
    const payload = z
      .object({
        firstName: z.string().min(1).optional(),
        lastName: z.string().min(1).optional(),
        email: z.email().optional(),
        phone: z.string().optional(),
        branchId: z.string().nullable().optional(),
        branchIds: z.array(z.string().min(1)).max(100).optional(),
        status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
        roleId: z.string().min(1).optional(),
      })
      .parse(request.body);
    const agent = await updateAgent(request.auth!, agentId, {
      firstName: payload.firstName,
      lastName: payload.lastName,
      email: payload.email,
      phone: payload.phone || null,
      branchId: payload.branchId,
      status: payload.status
        ? RecordStatus[payload.status as keyof typeof RecordStatus]
        : undefined,
      roleId: payload.roleId,
    });
    if (
      payload.email &&
      payload.email.trim().toLowerCase() === agent.email &&
      !agent.emailVerifiedAt
    ) {
      void createEmailVerificationToken(agent.id)
        .then((token) =>
          sendRegistrationConfirmation({
            email: agent.email,
            firstName: agent.firstName,
            verificationUrl: `${environment.WEB_URL}/auth/verify-email?token=${encodeURIComponent(token)}`,
          }),
        )
        .catch((error) =>
          console.error("Team member verification email failed", error),
        );
    }
    return response.json({ success: true, data: agent });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(
        response,
        400,
        "INVALID_REQUEST",
        "Agent update payload is invalid",
      );
    return handleServiceError(response, error);
  }
}

export async function deleteAgentController(
  request: Request,
  response: Response,
) {
  try {
    const agentId = idParam.parse(request.params.id);
    const agent = await deleteManagementRecord(request.auth!, "agents", agentId);
    return response.json({ success: true, data: agent });
  } catch (error) {
    if (error instanceof z.ZodError)
      return sendError(response, 400, "INVALID_REQUEST", "Invalid agent id");
    return handleServiceError(response, error);
  }
}

export async function restoreManagementController(request: Request, response: Response) {
  try {
    const resource = z.enum(["agencies", "branches", "agents"]).parse(request.params.resource);
    const id = idParam.parse(request.params.id);
    const permission = { agencies: "agency:delete", branches: "branch:delete", agents: "agent:delete" }[resource];
    if (request.auth!.role !== "SUPER_ADMIN" && !request.auth!.permissions.includes(permission))
      return sendError(response, 403, "FORBIDDEN", "You do not have permission to restore this record");
    return response.json({ success: true, data: await restoreManagementRecord(request.auth!, resource, id) });
  } catch (error) {
    if (error instanceof z.ZodError) return sendError(response, 400, "INVALID_REQUEST", "Invalid restore request");
    return handleServiceError(response, error);
  }
}
