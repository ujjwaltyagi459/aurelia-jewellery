import mongoose from "mongoose";

const rateHistoryEntrySchema = new mongoose.Schema(
  {
    ratePerGram: {
      type: Number,
      required: true,
      min: 0.01,
    },
    source: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "manual",
    },
    effectiveDate: {
      type: Date,
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const stripVersion = (_doc, ret) => {
  delete ret.__v;
  return ret;
};

const metalRateSchema = new mongoose.Schema(
  {
    metal: {
      type: String,
      required: true,
      enum: ["gold", "silver", "platinum", "rose_gold", "white_gold", "mixed"],
      lowercase: true,
      trim: true,
    },
    purity: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },
    ratePerGram: {
      type: Number,
      required: true,
      min: 0.01,
    },
    source: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "manual",
    },
    effectiveDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    history: {
      type: [rateHistoryEntrySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: { transform: stripVersion },
    toObject: { transform: stripVersion },
  }
);

metalRateSchema.index({ metal: 1, purity: 1 }, { unique: true });

export const MetalRate = mongoose.model("MetalRate", metalRateSchema);
