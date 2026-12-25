import mongoose from "mongoose";
import { env } from "../src/config/env.js";

try {
  await mongoose.connect(env.mongoUri);

  console.log("DATABASE NAME:", mongoose.connection.name);
  console.log("DATABASE HOST:", mongoose.connection.host);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}

