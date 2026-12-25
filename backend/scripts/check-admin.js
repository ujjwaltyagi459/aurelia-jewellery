import mongoose from "mongoose";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { env } from "../src/config/env.js";
import { User } from "../src/models/User.js";

const rl = readline.createInterface({ input, output });

try {
  const email = (await rl.question("Admin email: ")).trim().toLowerCase();

  await mongoose.connect(env.mongoUri);

  const user = await User.findOne({ email }).select("name email role isVerified isActive");

  if (!user) {
    console.log("RESULT: User not found in database.");
  } else {
    console.log({
      name: user.name,
      email: user.email,
      role: user.role,
      isVerified: user.isVerified,
      isActive: user.isActive
    });
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await mongoose.disconnect();
}

