import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { env } from "../src/config/env.js";
import { User } from "../src/models/User.js";

const rl = readline.createInterface({ input, output });

try {
  await mongoose.connect(env.mongoUri);

  console.log("DATABASE:", mongoose.connection.name);

  const email = "ujjwaltyagi459@gmail.com";

  const existing = await User.findOne({ email });

  if (existing) {
    throw new Error("Admin already exists. No changes made.");
  }

  const name = await rl.question("Admin name: ");
  const password = await rl.question("Enter NEW strong admin password: ");

  if (password.length < 12) {
    throw new Error("Password must be at least 12 characters.");
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const admin = await User.create({
    name: name.trim(),
    email,
    passwordHash,
    role: "admin",
    isVerified: true,
    isActive: true,
  });

  console.log("\nADMIN CREATED SUCCESSFULLY");
  console.log("Email:", admin.email);
  console.log("Role:", admin.role);
  console.log("Verified:", admin.isVerified);
  console.log("Active:", admin.isActive);

} catch (error) {
  console.error("\nERROR:", error.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await mongoose.disconnect();
}
