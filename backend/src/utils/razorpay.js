import crypto from "node:crypto";
import { env } from "../config/env.js";
import { ApiError } from "./ApiError.js";

const timingSafeEqualHex = (a, b) => {
  if (!a || !b || typeof a !== "string" || typeof b !== "string") {
    return false;
  }
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
};

export const verifyRazorpayPaymentSignature = ({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
}) => {
  if (!env.razorpayKeySecret) {
    throw new ApiError(500, "RAZORPAY_KEY_SECRET is not configured");
  }
  const payload = `${razorpayOrderId}|${razorpayPaymentId}`;
  const expected = crypto
    .createHmac("sha256", env.razorpayKeySecret)
    .update(payload)
    .digest("hex");

  return timingSafeEqualHex(expected, razorpaySignature);
};

export const verifyRazorpayWebhookSignature = ({ rawBody, signature }) => {
  if (!env.razorpayWebhookSecret) {
    throw new ApiError(500, "RAZORPAY_WEBHOOK_SECRET is not configured");
  }
  if (!rawBody || !signature) {
    return false;
  }
  const expected = crypto
    .createHmac("sha256", env.razorpayWebhookSecret)
    .update(rawBody)
    .digest("hex");

  return timingSafeEqualHex(expected, signature);
};

export const razorpayClient = {
  async createOrder({ amountInPaise, currency = "INR", receipt, notes = {} }) {
    if (!env.razorpayKeyId || !env.razorpayKeySecret) {
      throw new ApiError(500, "Razorpay credentials are not configured");
    }

    const auth = Buffer.from(
      `${env.razorpayKeyId}:${env.razorpayKeySecret}`
    ).toString("base64");

    const response = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountInPaise,
        currency,
        receipt,
        notes,
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new ApiError(502, `Razorpay order creation failed: ${text}`);
    }

    return response.json();
  },

  async createRefund({ razorpayPaymentId, amountInPaise, notes = {} }) {
    if (!env.razorpayKeyId || !env.razorpayKeySecret) {
      throw new ApiError(500, "Razorpay credentials are not configured");
    }

    if (
      !razorpayPaymentId ||
      !Number.isSafeInteger(amountInPaise) ||
      amountInPaise <= 0
    ) {
      throw new ApiError(400, "Invalid Razorpay refund details");
    }

    const auth = Buffer.from(
      `${env.razorpayKeyId}:${env.razorpayKeySecret}`
    ).toString("base64");

    const response = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}/refund`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: amountInPaise,
          notes,
        }),
      }
    );

    if (!response.ok) {
      const text = await response.text();
      throw new ApiError(502, `Razorpay refund failed: ${text}`);
    }

    return response.json();
  },
};

