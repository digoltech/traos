import { describe, expect, test } from "bun:test";
import type { Response } from "express";
import { sendError } from "./api-response.js";

function response() {
  let status = 200;
  let payload: unknown;
  const reply = {
    status(value: number) {
      status = value;
      return this;
    },
    json(value: unknown) {
      payload = value;
      return this;
    },
  } as Response;
  return { reply, result: () => ({ status, payload }) };
}

describe("API error responses", () => {
  test("preserves an actionable access error", () => {
    const target = response();
    sendError(
      target.reply,
      403,
      "FORBIDDEN",
      "You do not have access to this branch",
    );
    expect(target.result()).toEqual({
      status: 403,
      payload: {
        success: false,
        error: {
          code: "FORBIDDEN",
          message: "You do not have access to this branch",
        },
      },
    });
  });

  test("does not disclose internal database details", () => {
    const target = response();
    sendError(
      target.reply,
      500,
      "P2022",
      "D:\\app\\booking.service.ts:915 Trip.type is missing",
    );
    expect(target.result()).toEqual({
      status: 500,
      payload: {
        success: false,
        error: {
          code: "INTERNAL_SERVER_ERROR",
          message: "Internal server error",
        },
      },
    });
  });

  test("preserves the deliberate registration availability message", () => {
    const target = response();
    sendError(
      target.reply,
      503,
      "BILLING_UNAVAILABLE",
      "Registration is unavailable while billing is being configured",
    );
    expect(target.result()).toEqual({
      status: 503,
      payload: {
        success: false,
        error: {
          code: "BILLING_UNAVAILABLE",
          message:
            "Registration is unavailable while billing is being configured",
        },
      },
    });
  });
});
