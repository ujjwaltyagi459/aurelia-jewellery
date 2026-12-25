import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { ApiError } from "./ApiError.js";

const DURATION_UNITS_MS = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

export const parseDurationToMs = (value) => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value * 1000;
  }

  const match = String(value).trim().match(/^(\d+)([smhd])$/i);
  if (!match) {
    return 7 * 24 * 60 * 60 * 1000;
  }

  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  return amount * DURATION_UNITS_MS[unit];
};

const requireSecret = (secret, name) => {
  if (!secret) {
    throw new ApiError(500, `${name} is not configured`);
  }
  return secret;
};

export const hashToken = (token) =>
  crypto.createHash("sha256").update(String(token)).digest("hex");

export const generateAccessToken = (user) => {
  const secret = requireSecret(env.jwtAccessSecret, "JWT_ACCESS_SECRET");
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      type: "access",
    },
    secret,
    { expiresIn: env.jwtAccessExpiresIn }
  );
};

export const generateRefreshToken = (user) => {
  const secret = requireSecret(env.jwtRefreshSecret, "JWT_REFRESH_SECRET");
  return jwt.sign(
    {
      sub: user._id.toString(),
      jti: crypto.randomUUID(),
      type: "refresh",
    },
    secret,
    { expiresIn: env.jwtRefreshExpiresIn }
  );
};

export const verifyAccessToken = (token) => {
  const secret = requireSecret(env.jwtAccessSecret, "JWT_ACCESS_SECRET");
  const decoded = jwt.verify(token, secret);
  if (decoded.type !== "access" || !decoded.sub) {
    throw new ApiError(401, "Invalid access token");
  }
  return decoded;
};

export const verifyRefreshToken = (token) => {
  const secret = requireSecret(env.jwtRefreshSecret, "JWT_REFRESH_SECRET");
  const decoded = jwt.verify(token, secret);
  if (decoded.type !== "refresh" || !decoded.sub) {
    throw new ApiError(401, "Invalid refresh token");
  }
  return decoded;
};

export const getRefreshCookieOptions = () => ({
  httpOnly: true,
  secure: env.cookieSecure,
  sameSite: env.cookieSameSite,
  path: "/api/v1/auth",
  maxAge: parseDurationToMs(env.jwtRefreshExpiresIn),
});

export const getClearRefreshCookieOptions = () => ({
  httpOnly: true,
  secure: env.cookieSecure,
  sameSite: env.cookieSameSite,
  path: "/api/v1/auth",
});
