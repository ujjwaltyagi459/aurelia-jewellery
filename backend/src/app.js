import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import routes from "./routes/index.js";
import { notFoundHandler } from "./middleware/notFound.middleware.js";
import { errorHandler } from "./middleware/error.middleware.js";

const app = express();

const DEFAULT_ALLOWED_ORIGINS = [
  "https://jwellery-admin-woad.vercel.app",
  "https://jewellery-b7ci.onrender.com",
];

const allowedOrigins = new Set([
  ...DEFAULT_ALLOWED_ORIGINS,
  ...(env.corsOrigin === "*"
    ? []
    : env.corsOrigin
        .split(",")
        .map((o) => o.trim().replace(/\/+$/, ""))
        .filter(Boolean)),
]);

app.use(helmet());
app.use(
  cors({
    origin:
      env.corsOrigin === "*"
        ? true
        : (origin, callback) => {
            if (!origin || allowedOrigins.has(origin.replace(/\/+$/, ""))) {
              return callback(null, true);
            }
            return callback(new Error(`CORS blocked for origin: ${origin}`));
          },
    credentials: true,
  })
);
app.use(
  express.json({
    limit: "1mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser());

app.use("/api/v1", routes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
