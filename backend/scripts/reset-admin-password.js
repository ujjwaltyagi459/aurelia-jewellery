import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { env } from "../src/config/env.js";
import { User } from "../src/models/User.js";

const rl = readline.createInterface({ input, output });

try {
  const email = (await rl.question("Admin email: ")).trim().toLowerCase();
  const password = await rl.question("Enter NEW admin password: ");

  if (password.length < 12) {
    throw new Error("Use a password with at least 12 characters.");
  }

  await mongoose.connect(env.mongoUri);

  const user = await User.findOne({ email }).select("+passwordHash");

  if (!user || user.role !== "admin") {
    throw new Error("Admin account not found.");
  }

  user.passwordHash = await bcrypt.hash(password, 12);
  user.isVerified = true;
  user.isActive = true;

  await user.save();

  const savedUser = await User.findOne({ email }).select("+passwordHash");
  const matched = await bcrypt.compare(password, savedUser.passwordHash);

  console.log("PASSWORD SAVED:", Boolean(savedUser.passwordHash));
  console.log("PASSWORD MATCH:", matched);
  console.log("ADMIN ROLE:", savedUser.role);

  if (!matched) {
    throw new Error("Password verification failed after database save.");
  }

  console.log("SUCCESS: Admin password is working.");
} catch (error) {
  console.error("ERROR:", error.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await mongoose.disconnect();
}
