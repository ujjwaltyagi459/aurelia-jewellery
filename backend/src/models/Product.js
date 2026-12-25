import mongoose from "mongoose";

const stoneSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    type: { type: String, trim: true, maxlength: 100, default: "" },
    carat: { type: Number, min: 0, default: 0 },
    count: { type: Number, min: 0, default: 1 },
    clarity: { type: String, trim: true, maxlength: 50, default: "" },
    color: { type: String, trim: true, maxlength: 50, default: "" },
    cut: { type: String, trim: true, maxlength: 50, default: "" },
    price: { type: Number, min: 0, default: 0 },
  },
  { _id: true }
);

const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    alt: { type: String, trim: true, maxlength: 200, default: "" },
    isPrimary: { type: Boolean, default: false },
  },
  { _id: true }
);

const variantSchema = new mongoose.Schema(
  {
    sku: { type: String, required: true, uppercase: true, trim: true },
    label: { type: String, required: true, trim: true, maxlength: 100 },
    size: { type: String, trim: true, maxlength: 50, default: "" },
    netWeightGrams: { type: Number, min: 0 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { _id: true }
);

const stripVersion = (_doc, ret) => {
  delete ret.__v;
  return ret;
};

const productSchema = new mongoose.Schema(
  {
    sku: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 200,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: "",
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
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
    weights: {
      grossWeightGrams: { type: Number, required: true, min: 0 },
      netWeightGrams: { type: Number, required: true, min: 0 },
      stoneWeightGrams: { type: Number, min: 0, default: 0 },
    },
    makingCharges: {
      type: {
        type: String,
        enum: ["flat", "per_gram", "percentage"],
        default: "per_gram",
      },
      value: { type: Number, required: true, min: 0 },
    },
    stones: {
      type: [stoneSchema],
      default: [],
    },
    hallmark: {
      isBisHallmarked: { type: Boolean, default: false },
      huid: { type: String, trim: true, uppercase: true, maxlength: 30, default: "" },
      bisLicenseNumber: { type: String, trim: true, maxlength: 50, default: "" },
      assayCenter: { type: String, trim: true, maxlength: 150, default: "" },
    },
    images: {
      type: [imageSchema],
      default: [],
    },
    variants: {
      type: [variantSchema],
      default: [],
    },
    stock: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    status: {
      type: String,
      enum: ["draft", "active", "inactive", "archived"],
      default: "active",
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    isBestSeller: {
      type: Boolean,
      default: false,
    },
    isBridal: {
      type: Boolean,
      default: false,
    },
    isNew: {
      type: Boolean,
      default: false,
    },
    occasion: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
    suppressReservedKeysWarning: true,
    toJSON: { transform: stripVersion },
    toObject: { transform: stripVersion },
  }
);

productSchema.index({ status: 1, category: 1, metal: 1, purity: 1 });
productSchema.index({ status: 1, createdAt: -1 });
productSchema.index({ name: "text", description: "text", sku: "text" });

export const Product = mongoose.model("Product", productSchema);


