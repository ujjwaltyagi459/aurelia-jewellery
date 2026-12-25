import { env } from "../config/env.js";
import { StoreSettings } from "../models/StoreSettings.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  generateAccessToken,
  generateRefreshToken,
  getRefreshCookieOptions,
  hashToken,
  parseDurationToMs,
} from "../utils/token.js";

export const adminLogin = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({ email: normalizedEmail }).select(
    "+passwordHash +refreshTokens"
  );

  if (!user || !(await user.comparePassword(password))) {
    throw new ApiError(401, "Invalid email or password");
  }

  if (user.role !== "admin") {
    throw new ApiError(403, "Access denied: admin account required");
  }

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);
  const now = new Date();
  const activeTokens = (user.refreshTokens || []).filter((t) => t.expiresAt > now);
  activeTokens.push({
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + parseDurationToMs(env.jwtRefreshExpiresIn)),
    createdAt: now,
  });
  user.refreshTokens = activeTokens.slice(-10);

  await user.save();

  res.cookie("refreshToken", refreshToken, getRefreshCookieOptions());

  res.status(200).json(
    new ApiResponse(
      200,
      {
        user: user.toJSON(),
        accessToken,
      },
      "Admin login successful"
    )
  );
});

export const getAdminMe = asyncHandler(async (req, res) => {
  res
    .status(200)
    .json(new ApiResponse(200, { user: req.user.toJSON() }, "Admin profile fetched"));
});

export const getStoreSettings = asyncHandler(async (_req, res) => {
  let settings = await StoreSettings.findOne({ key: "default" });
  if (!settings) {
    settings = new StoreSettings({ key: "default" });
    await settings.save();
  }
  res
    .status(200)
    .json(new ApiResponse(200, { settings }, "Store settings fetched"));
});

export const updateStoreSettings = asyncHandler(async (req, res) => {
  let settings = await StoreSettings.findOne({ key: "default" });
  if (!settings) {
    settings = new StoreSettings({ key: "default" });
  }

  const allowed = [
    "storeName",
    "supportEmail",
    "supportPhone",
    "gstNumber",
    "freeShippingThreshold",
    "standardShippingFee",
    "expressShippingFee",
    "codEnabled",
    "maintenanceMode",
  ];

  for (const field of allowed) {
    if (req.body[field] !== undefined) {
      settings[field] = req.body[field];
    }
  }
  settings.updatedBy = req.user._id;
  await settings.save();

  res
    .status(200)
    .json(new ApiResponse(200, { settings }, "Store settings updated"));
});
