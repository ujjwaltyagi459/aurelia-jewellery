import mongoose from "mongoose";

const stripVersion = (_doc, ret) => {
  delete ret.__v;
  return ret;
};

const storeSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: "default",
      unique: true,
    },
    storeName: {
      type: String,
      trim: true,
      default: "Aurelia Jewellery",
    },
    supportEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },
    supportPhone: {
      type: String,
      trim: true,
      default: "",
    },
    gstNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },
    freeShippingThreshold: {
      type: Number,
      min: 0,
      default: 0,
    },
    standardShippingFee: {
      type: Number,
      min: 0,
      default: 0,
    },
    expressShippingFee: {
      type: Number,
      min: 0,
      default: 250,
    },
    codEnabled: {
      type: Boolean,
      default: true,
    },
    maintenanceMode: {
      type: Boolean,
      default: false,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { transform: stripVersion },
    toObject: { transform: stripVersion },
  }
);

export const StoreSettings = mongoose.model(
  "StoreSettings",
  storeSettingsSchema
);
