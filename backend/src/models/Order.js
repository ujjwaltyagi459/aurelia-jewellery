import mongoose from "mongoose";

const orderItemSnapshotSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    variantId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    sku: { type: String, required: true },
    name: { type: String, required: true },
    slug: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineSubtotal: { type: Number, required: true, min: 0 },
    breakdown: { type: mongoose.Schema.Types.Mixed, required: true },
    hallmark: {
      isBisHallmarked: { type: Boolean, default: false },
      huid: { type: String, default: "" },
      bisLicenseNumber: { type: String, default: "" },
      assayCenter: { type: String, default: "" },
    },
  },
  { _id: false }
);

const addressSnapshotSchema = new mongoose.Schema(
  {
    label: { type: String, default: "Home" },
    fullName: { type: String, required: true },
    phone: { type: String, required: true },
    line1: { type: String, required: true },
    line2: { type: String, default: "" },
    city: { type: String, required: true },
    state: { type: String, required: true },
    postalCode: { type: String, required: true },
    country: { type: String, default: "India" },
  },
  { _id: false }
);

const stripVersion = (_doc, ret) => {
  delete ret.__v;
  return ret;
};

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    paymentMethod: {
      type: String,
      enum: ["razorpay", "cod"],
      default: "razorpay",
    },
    deliverySpeed: {
      type: String,
      enum: ["standard", "express"],
      default: "standard",
    },
    giftNote: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    idempotencyKey: {
      type: String,
      trim: true,
      default: null,
    },
    items: {
      type: [orderItemSnapshotSchema],
      required: true,
    },
    shippingAddress: {
      type: addressSnapshotSchema,
      required: true,
    },
    pricing: {
      currency: { type: String, default: "INR" },
      subtotal: { type: Number, required: true, min: 0 },
      discount: { type: Number, required: true, min: 0 },
      taxableAmount: { type: Number, required: true, min: 0 },
      gst: { type: mongoose.Schema.Types.Mixed, required: true },
      shipping: { type: Number, required: true, min: 0 },
      total: { type: Number, required: true, min: 0 },
      appliedCoupon: { type: mongoose.Schema.Types.Mixed, default: null },
    },
    status: {
      type: String,
      enum: [
        "pending_payment",
        "confirmed",
        "processing",
        "shipped",
        "delivered",
        "failed",
        "cancelled",
        "expired",
      ],
      default: "pending_payment",
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "cancelled", "expired", "refunded"],
      default: "pending",
    },
    paymentMethod: {
      type: String,
      enum: ["razorpay", "cod"],
      default: "razorpay",
    },
    deliverySpeed: {
      type: String,
      enum: ["standard", "express"],
      default: "standard",
    },
    giftNote: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },
    refundStatus: {
      type: String,
      enum: ["none", "pending", "initiated", "completed", "failed"],
      default: "none",
    },
    stockReserved: {
      type: Boolean,
      default: false,
    },
    stockReleased: {
      type: Boolean,
      default: false,
    },
    couponUsageReserved: {
      type: Boolean,
      default: false,
    },
    tracking: {
      carrier: { type: String, default: "" },
      trackingNumber: { type: String, default: "" },
      trackingUrl: { type: String, default: "" },
      estimatedDelivery: { type: Date, default: null },
    },
    statusHistory: {
      type: [
        {
          status: { type: String, required: true },
          note: { type: String, default: "" },
          changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
          changedAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    confirmedAt: {
      type: Date,
      default: null,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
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

orderSchema.index(
  { user: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);

export const Order = mongoose.model("Order", orderSchema);


