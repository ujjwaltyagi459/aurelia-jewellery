import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { User } from "../models/User.js";

const run = async () => {
  const name = (process.env.ADMIN_NAME || "Aurelia Admin").trim();
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";

  if (!email || !password || password.length < 8) {
    console.error(
      "ADMIN_EMAIL and ADMIN_PASSWORD (min 8 chars) environment variables are required."
    );
    process.exit(1);
  }

  await connectDB();

  try {
    const existingAdmin = await User.findOne({ role: "admin" });
    if (existingAdmin) {
      console.log(`Admin account already exists (${existingAdmin.email}). Skipping.`);
      process.exit(0);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const admin = await User.create({
      name,
      email,
      passwordHash,
      role: "admin",
      isVerified: true,
      isActive: true,
    });

    console.log(`Admin account created: ${admin.email}`);
  } finally {
    await mongoose.connection.close(false);
  }
};

run().catch((err) => {
  console.error("Failed to create admin:", err.message);
  process.exit(1);
});
