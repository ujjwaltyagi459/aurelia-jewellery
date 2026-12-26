import dotenv from "dotenv";

dotenv.config();

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI || "",
  corsOrigin: process.env.CORS_ORIGIN || "*",
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || "",
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || "",
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "1d",
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "30d",
  cookieSecure:
    process.env.COOKIE_SECURE === "true" ||
    (process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false"),
  cookieSameSite: process.env.COOKIE_SAME_SITE || "lax",
  passwordResetExpiresMinutes: Number(process.env.PASSWORD_RESET_EXPIRES_IN_MINUTES) || 15,
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || "",
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || "",
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || "",
  paymentExpiryMinutes: Number(process.env.PAYMENT_EXPIRY_MINUTES) || 15,
  standardDeliveryFee: process.env.STANDARD_DELIVERY_FEE !== undefined ? Math.max(0, Number(process.env.STANDARD_DELIVERY_FEE) || 0) : 0,
  expressDeliveryFee: process.env.EXPRESS_DELIVERY_FEE !== undefined ? Math.max(0, Number(process.env.EXPRESS_DELIVERY_FEE) || 0) : 199,
  codEnabled: process.env.COD_ENABLED !== "false",
  serviceablePincodes: process.env.SERVICEABLE_PINCODES || "",
  blockedPincodes: process.env.BLOCKED_PINCODES || "",
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || "",
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || "",
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || "",
};



