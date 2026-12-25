import mongoose from "mongoose";

const occasionSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  description: { type: String, trim: true, default: "" },
  image: { type: String, required: true, trim: true },
  link: { type: String, trim: true, default: "" },
  displayOrder: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

occasionSchema.index({ isActive: 1, displayOrder: 1 });
export const Occasion = mongoose.model("Occasion", occasionSchema);
