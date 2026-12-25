import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { User } from "../models/User.js";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  generateAccessToken,
  generateRefreshToken,
  getClearRefreshCookieOptions,
  getRefreshCookieOptions,
  hashToken,
  parseDurationToMs,
  verifyRefreshToken,
} from "../utils/token.js";

const BCRYPT_SALT_ROUNDS = 12;
const MAX_ACTIVE_REFRESH_TOKENS = 10;

const pruneAndAppendRefreshToken = (user, rawRefreshToken) => {
  const now = new Date();
  const activeTokens = (user.refreshTokens || []).filter((t) => t.expiresAt > now);
  const expiresAt = new Date(Date.now() + parseDurationToMs(env.jwtRefreshExpiresIn));

  activeTokens.push({
    tokenHash: hashToken(rawRefreshToken),
    expiresAt,
    createdAt: now,
  });

  user.refreshTokens = activeTokens.slice(-MAX_ACTIVE_REFRESH_TOKENS);
};

export const register = asyncHandler(async (req, res) => {
  const { name, email, phone, password } = req.body;
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedPhone = phone ? phone.trim() : undefined;

  const existingEmail = await User.findOne({ email: normalizedEmail });
  if (existingEmail) {
    throw new ApiError(409, "An account with this email already exists");
  }

  if (normalizedPhone) {
    const existingPhone = await User.findOne({ phone: normalizedPhone });
    if (existingPhone) {
      throw new ApiError(409, "An account with this phone number already exists");
    }
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  const user = new User({
    name: name.trim(),
    email: normalizedEmail,
    ...(normalizedPhone && { phone: normalizedPhone }),
    passwordHash,
    role: "customer",
    isVerified: false,
  });

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);
  pruneAndAppendRefreshToken(user, refreshToken);

  await user.save();

  res.cookie("refreshToken", refreshToken, getRefreshCookieOptions());

  res.status(201).json(
    new ApiResponse(
      201,
      {
        user: user.toJSON(),
        accessToken,
      },
      "Registration successful"
    )
  );
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({ email: normalizedEmail }).select(
    "+passwordHash +refreshTokens"
  );

  if (!user || !(await user.comparePassword(password))) {
    throw new ApiError(401, "Invalid email or password");
  }

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);
  pruneAndAppendRefreshToken(user, refreshToken);

  await user.save();

  res.cookie("refreshToken", refreshToken, getRefreshCookieOptions());

  res.status(200).json(
    new ApiResponse(
      200,
      {
        user: user.toJSON(),
        accessToken,
      },
      "Login successful"
    )
  );
});

export const refresh = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies?.refreshToken;
  if (!incomingToken) {
    throw new ApiError(401, "Refresh token is required");
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(incomingToken);
  } catch (err) {
    res.clearCookie("refreshToken", getClearRefreshCookieOptions());
    if (err instanceof ApiError && err.statusCode === 500) {
      throw err;
    }
    throw new ApiError(401, "Invalid or expired refresh token");
  }

  const user = await User.findById(decoded.sub).select("+refreshTokens");
  if (!user) {
    res.clearCookie("refreshToken", getClearRefreshCookieOptions());
    throw new ApiError(401, "Invalid refresh token");
  }

  const incomingHash = hashToken(incomingToken);
  const now = new Date();
  const validTokens = (user.refreshTokens || []).filter((t) => t.expiresAt > now);
  const matchingIndex = validTokens.findIndex((t) => t.tokenHash === incomingHash);

  if (matchingIndex === -1) {
    user.refreshTokens = [];
    await user.save();
    res.clearCookie("refreshToken", getClearRefreshCookieOptions());
    throw new ApiError(401, "Refresh token has been invalidated");
  }

  validTokens.splice(matchingIndex, 1);
  user.refreshTokens = validTokens;

  const newAccessToken = generateAccessToken(user);
  const newRefreshToken = generateRefreshToken(user);
  pruneAndAppendRefreshToken(user, newRefreshToken);

  await user.save();

  res.cookie("refreshToken", newRefreshToken, getRefreshCookieOptions());

  res.status(200).json(
    new ApiResponse(
      200,
      {
        accessToken: newAccessToken,
      },
      "Token refreshed successfully"
    )
  );
});

export const logout = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies?.refreshToken;
  const allSessions = req.body?.allSessions === true || req.query?.all === "true";

  if (incomingToken) {
    try {
      const decoded = verifyRefreshToken(incomingToken);
      const user = await User.findById(decoded.sub).select("+refreshTokens");
      if (user) {
        if (allSessions) {
          user.refreshTokens = [];
        } else {
          const incomingHash = hashToken(incomingToken);
          user.refreshTokens = (user.refreshTokens || []).filter(
            (t) => t.tokenHash !== incomingHash
          );
        }
        await user.save();
      }
    } catch {
      // Clear cookie even if token is expired or invalid
    }
  }

  res.clearCookie("refreshToken", getClearRefreshCookieOptions());

  res.status(200).json(new ApiResponse(200, null, "Logged out successfully"));
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({ email: normalizedEmail });
  if (user) {
    const rawResetToken = crypto.randomBytes(32).toString("hex");
    user.passwordResetTokenHash = hashToken(rawResetToken);
    user.passwordResetExpiresAt = new Date(
      Date.now() + env.passwordResetExpiresMinutes * 60 * 1000
    );
    await user.save();
  }

  res.status(200).json(
    new ApiResponse(
      200,
      null,
      "If an account with that email exists, password reset instructions have been generated"
    )
  );
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const tokenHash = hashToken(token);

  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() },
  }).select("+passwordResetTokenHash +passwordResetExpiresAt +refreshTokens");

  if (!user) {
    throw new ApiError(400, "Invalid or expired password reset token");
  }

  user.passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  user.refreshTokens = [];

  await user.save();

  res.clearCookie("refreshToken", getClearRefreshCookieOptions());

  res.status(200).json(new ApiResponse(200, null, "Password reset successful"));
});
