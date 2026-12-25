import mongoose from "mongoose";

const reelSchema = new mongoose.Schema({
  title: { type: String, trim: true, default: "" },
  thumbnail: { type: String, required: true, trim: true },
  videoUrl: { type: String, required: true, trim: true },
  product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", default: null },
  link: { type: String, trim: true, default: "" },
  displayOrder: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

reelSchema.index({ isActive: 1, displayOrder: 1 });
export const Reel = mongoose.model("Reel", reelSchema);
