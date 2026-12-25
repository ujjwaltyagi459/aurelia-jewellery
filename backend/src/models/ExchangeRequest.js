import mongoose from "mongoose";

const exchangeRequestSchema = new mongoose.Schema(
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
      enum: ["requested", "valued", "approved", "rejected", "completed"],
      default: "requested",
    },
    valuation: {
      metalRatePerGram: { type: Number, min: 0, default: null },
      netWeightGrams: { type: Number, min: 0, default: null },
      deductionPercent: { type: Number, min: 0, max: 100, default: 0 },
      exchangeValue: { type: Number, min: 0, default: null },
      valuedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      valuedAt: { type: Date, default: null },
      note: { type: String, trim: true, maxlength: 500, default: "" },
    },
  },
  { timestamps: true }
);

export const ExchangeRequest = mongoose.model(
  "ExchangeRequest",
  exchangeRequestSchema
);
