import mongoose from "mongoose";
import app from "./src/app.js";
import { connectDB } from "./src/config/db.js";
import { env } from "./src/config/env.js";
import { startOrderExpiryWorker } from "./src/utils/orderExpiryWorker.js";

const startServer = async () => {
  if (env.mongoUri) {
    try {
      await connectDB();
      startOrderExpiryWorker();
    } catch (error) {
      console.error(`Initial MongoDB connection failed: ${error.message}`);
    }
  } else {
    console.warn("MONGODB_URI not set. Starting server without database connection.");
  }

  const server = app.listen(env.port, () => {
    console.log(`Server running in ${env.nodeEnv} mode on port ${env.port}`);
  });

  const shutdown = async (signal) => {
    console.log(`${signal} received. Shutting down gracefully...`);
    server.close(async () => {
      await mongoose.connection.close(false);
      process.exit(0);
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
};

startServer();

