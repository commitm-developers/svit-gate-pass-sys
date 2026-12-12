import mongoose from "mongoose";

const rateLimitEntrySchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    count: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    resetAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 0 },
    },
  },
  { versionKey: false },
);

export const RateLimitEntry =
  mongoose.models.RateLimitEntry ?? mongoose.model("RateLimitEntry", rateLimitEntrySchema);
