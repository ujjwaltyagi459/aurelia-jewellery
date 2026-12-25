import crypto from "node:crypto";
import mongoose from "mongoose";
import { env } from "../src/config/env.js";
import { User } from "../src/models/User.js";
import { hashToken } from "../src/utils/token.js";

const email = "postmanuser2026@example.com";
const rawToken = crypto.randomBytes(32).toString("hex");

try {
  await mongoose.connect(env.mongoUri);

  const user = await User.findOne({ email }).select(
    "+passwordResetTokenHash +passwordResetExpiresAt"
  );

  if (!user) {
    throw new Error("Test customer not found in current database.");
  }

  user.passwordResetTokenHash = hashToken(rawToken);
  user.passwordResetExpiresAt = new Date(Date.now() + 15 * 60 * 1000);

  await user.save();

  console.log("\nRESET TOKEN GENERATED:");
  console.log(rawToken);
  console.log("\nValid for 15 minutes.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
