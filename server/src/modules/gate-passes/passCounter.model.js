import mongoose from "mongoose";

// One document per month (monthKey "YYMM"). The sequence is bumped with
// an atomic $inc (see gatePass.service.js), so pass numbers stay unique
// even when two requests create passes at the same time.
const passCounterSchema = new mongoose.Schema(
  {
    monthKey: {
      type: String,
      required: true,
      unique: true,
    },
    sequence: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true },
);

export const PassCounter =
  mongoose.models.PassCounter ?? mongoose.model("PassCounter", passCounterSchema);
