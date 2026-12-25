import mongoose from "mongoose";

const bannerSchema = new mongoose.Schema({
  title: { type: String, trim: true, default: "" },
  subtitle: { type: String, trim: true, default: "" },
  image: { type: String, required: true, trim: true },
  mobileImage: { type: String, trim: true, default: "" },
  link: { type: String, trim: true, default: "" },
  placement: { type: String, enum: ["hero", "promo"], required: true },
  displayOrder: { type: Number, default: 0 },
  startsAt: { type: Date, default: null },
  expiresAt: { type: Date, default: null },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

bannerSchema.index({ placement: 1, isActive: 1, displayOrder: 1 });
export const Banner = mongoose.model("Banner", bannerSchema);
