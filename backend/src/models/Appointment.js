import mongoose from "mongoose";

const stripVersion = (_doc, ret) => {
  delete ret.__v;
  return ret;
};

const appointmentSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: {
      type: String,
      enum: ["in_store", "virtual_consultation"],
      default: "in_store",
    },
    preferredDate: {
      type: Date,
      required: true,
    },
    timeSlot: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    storeLocation: {
      type: String,
      trim: true,
      maxlength: 150,
      default: "Flagship Boutique",
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    status: {
      type: String,
      enum: ["scheduled", "confirmed", "completed", "cancelled"],
      default: "scheduled",
    },
    adminNote: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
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

export const Appointment = mongoose.model("Appointment", appointmentSchema);
