export class HttpError extends Error {
  constructor(status, message, code = "REQUEST_FAILED") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error?.code === "23505") {
    return res.status(409).json({ error: "A record with those details already exists.", code: "DUPLICATE" });
  }
  if (error?.code === "23503") {
    return res.status(409).json({ error: "This record is still in use.", code: "IN_USE" });
  }
  const status = Number.isInteger(error?.status) ? error.status : 500;
  if (status >= 500) console.error("Request failed", { method: req.method, path: req.path, error });
  return res.status(status).json({
    error: status >= 500 ? "An unexpected server error occurred." : error.message,
    code: error?.code || "INTERNAL_ERROR",
  });
}
