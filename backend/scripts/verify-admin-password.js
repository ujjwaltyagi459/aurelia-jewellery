import mongoose from "mongoose";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { env } from "../src/config/env.js";
import { User } from "../src/models/User.js";

const rl = readline.createInterface({ input, output });

try {
  const email = (await rl.question("Admin email: ")).trim().toLowerCase();
  const password = await rl.question("New admin password: ");

  await mongoose.connect(env.mongoUri);

  const user = await User.findOne({ email }).select("+passwordHash");

  if (!user) {
    console.log("USER FOUND: false");
  } else {
    console.log("USER FOUND: true");
    console.log("ROLE:", user.role);
    console.log("VERIFIED:", user.isVerified);
    console.log("ACTIVE:", user.isActive);
    console.log("PASSWORD HASH EXISTS:", Boolean(user.passwordHash));
    console.log("PASSWORD MATCH:", await user.comparePassword(password));
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await mongoose.disconnect();
}
