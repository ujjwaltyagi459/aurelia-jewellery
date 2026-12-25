import mongoose from "mongoose";

const returnRequestSchema = new mongoose.Schema(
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
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    status: {
      type: String,
      enum: ["requested", "approved", "rejected", "picked_up", "refunded"],
      default: "requested",
    },
    refundStatus: {
      type: String,
      enum: ["pending", "initiated", "completed", "failed"],
      default: "pending",
    },
    razorpayRefundId: {
      type: String,
      default: null,
      trim: true,
    },
    refundAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    adminNote: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

export const ReturnRequest = mongoose.model("ReturnRequest", returnRequestSchema);

