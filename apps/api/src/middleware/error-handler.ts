import type { ErrorRequestHandler, RequestHandler } from "express";

export const notFoundHandler: RequestHandler = (_request, response) => {
  response.status(404).json({
    success: false,
    error: { code: "NOT_FOUND", message: "Route not found" },
  });
};

export const errorHandler: ErrorRequestHandler = (
  error,
  _request,
  response,
  next,
) => {
  void next;
  // body-parser errors contain the submitted body; never log that object.
  const kind = (error as { type?: string })?.type;
  if (kind === "entity.parse.failed" || kind === "entity.too.large") {
    const tooLarge = kind === "entity.too.large";
    response.status(tooLarge ? 413 : 400).json({
      success: false,
      error: {
        code: tooLarge ? "PAYLOAD_TOO_LARGE" : "INVALID_JSON",
        message: tooLarge ? "Request body is too large" : "Malformed JSON body",
      },
    });
    return;
  }
  console.error("[api] Unexpected request failure", {
    type: error instanceof Error ? error.name : "UnknownError",
  });
  response.status(500).json({
    success: false,
    error: { code: "INTERNAL_SERVER_ERROR", message: "Internal server error" },
  });
};
