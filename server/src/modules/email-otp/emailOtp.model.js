import mongoose from "mongoose";

const emailOtpSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    otpHash: {
      type: String,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 0 },
    },
    lastSentAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    pendingUser: {
      type: {
        username: { type: String, required: true, trim: true, lowercase: true },
        name: { type: String, trim: true, default: "" },
        passwordHash: { type: String, required: true },
        role: { type: String, default: "student" },
      },
      default: null,
      _id: false,
    },
  },
  {
    timestamps: true,
  },
);

export const EmailOtp = mongoose.models.EmailOtp ?? mongoose.model("EmailOtp", emailOtpSchema);
