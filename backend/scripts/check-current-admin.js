import mongoose from "mongoose";
import { env } from "../src/config/env.js";
import { User } from "../src/models/User.js";

try {
  await mongoose.connect(env.mongoUri);

  console.log("DATABASE:", mongoose.connection.name);

  const admin = await User.findOne({
    email: "ujjwaltyagi459@gmail.com"
  }).select("name email role isVerified isActive");

  if (!admin) {
    console.log("ADMIN NOT FOUND IN CURRENT DATABASE");
  } else {
    console.log("ADMIN FOUND:");
    console.log(admin.toObject());
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
