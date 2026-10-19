import type { Response } from "express";

export function sendError(
  response: Response,
  status: number,
  code: string,
  message: string,
) {
  if (status >= 500 && !(status === 503 && code === "BILLING_UNAVAILABLE")) {
    console.error(`[api] ${code}: ${message}`);
    return response.status(status).json({
      success: false,
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Internal server error",
      },
    });
  }
  return response.status(status).json({
    success: false,
    error: { code, message },
  });
}
