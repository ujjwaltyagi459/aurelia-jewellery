import mongoose from "mongoose";

export const CMS_TYPES = [
  "hero-banners",
  "promo-banners",
  "occasions",
  "style-stories",
  "trust-cards",
  "announcements",
  "social-links",
];

const stripVersion = (_doc, ret) => {
  delete ret.__v;
  return ret;
};

const cmsItemSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      enum: CMS_TYPES,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    subtitle: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    imageUrl: {
      type: String,
      trim: true,
      default: "",
    },
    videoUrl: {
      type: String,
      trim: true,
      default: "",
    },
    linkUrl: {
      type: String,
      trim: true,
      default: "",
    },
    ctaText: {
      type: String,
      trim: true,
      maxlength: 60,
      default: "",
    },
    badge: {
      type: String,
      trim: true,
      maxlength: 60,
      default: "",
    },
    icon: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    displayOrder: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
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

cmsItemSchema.index({ type: 1, isActive: 1, displayOrder: 1 });

export const CmsItem = mongoose.model("CmsItem", cmsItemSchema);
