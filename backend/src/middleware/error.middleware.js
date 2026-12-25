import { ApiError } from "../utils/ApiError.js";
import { env } from "../config/env.js";

export const errorHandler = (err, req, res, _next) => {
  let error = err;

  if (!(error instanceof ApiError)) {
    if (err.name === "CastError") {
      error = new ApiError(400, `Invalid ${err.path}: ${err.value}`);
    } else if (err.code === 11000) {
      const fields = Object.keys(err.keyValue || {});
      const fieldList = fields.length > 0 ? fields.join(", ") : "field";
      error = new ApiError(409, `Duplicate value for ${fieldList}`);
    } else if (err.name === "ValidationError") {
      const formatted = Object.values(err.errors || {}).map((e) => ({
        field: e.path,
        message: e.message,
      }));
      error = new ApiError(422, "Validation failed", formatted);
    } else if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
      error = new ApiError(401, "Invalid or expired token");
    } else {
      const statusCode = error.statusCode || 500;
      const message = error.message || "Internal Server Error";
      error = new ApiError(statusCode, message, error.errors || []);
    }
  }

  const response = {
    success: false,
    statusCode: error.statusCode,
    message: error.message,
    ...(error.errors.length > 0 && { errors: error.errors }),
    ...(env.nodeEnv === "development" && { stack: error.stack }),
  };

  res.status(error.statusCode).json(response);
};
