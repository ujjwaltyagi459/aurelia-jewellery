import mongoose from "mongoose";

const stripVersion = (_doc, ret) => {
  delete ret.__v;
  return ret;
};

const paymentSchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    provider: {
      type: String,
      enum: ["razorpay"],
      default: "razorpay",
    },
    razorpayOrderId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    razorpayPaymentId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    razorpaySignature: {
      type: String,
      default: null,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    amountInPaise: {
      type: Number,
      required: true,
      min: 1,
    },
    currency: {
      type: String,
      default: "INR",
    },
    status: {
      type: String,
      enum: ["created", "captured", "failed", "cancelled", "expired"],
      default: "created",
    },
    webhookEvents: {
      type: [String],
      default: [],
    },
    razorpayRefundId: {
      type: String,
      default: null,
      trim: true,
    },
    refundAmountInPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    refundStatus: {
      type: String,
      enum: ["none", "initiated", "completed", "failed"],
      default: "none",
    },
    refundFailureReason: {
      type: String,
      default: "",
    },
    refundedAt: {
      type: Date,
      default: null,
    },
    failureReason: {
      type: String,
      default: "",
    },
    paidAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { transform: stripVersion },
    toObject: { transform: stripVersion },
  }
);

export const Payment = mongoose.model("Payment", paymentSchema);

