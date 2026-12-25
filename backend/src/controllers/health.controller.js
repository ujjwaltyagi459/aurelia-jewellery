import { ApiResponse } from "../utils/ApiResponse.js";
import { getDBStatus } from "../config/db.js";
import { env } from "../config/env.js";

export const healthCheck = (_req, res) => {
  const dbStatus = getDBStatus();
  const payload = {
    status: "ok",
    environment: env.nodeEnv,
    database: dbStatus,
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  };

  res.status(200).json(new ApiResponse(200, payload, "API is running"));
};
