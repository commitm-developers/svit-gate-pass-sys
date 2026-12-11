import mongoose from "mongoose";

export const SCAN_ACTIONS = Object.freeze(["verify", "exit", "entry", "search"]);
export const SCAN_RESULTS = Object.freeze(["success", "rejected"]);

// Append-only audit trail for every scan action (SCAN-BE-04): one row
// per verify/exit/entry attempt, including rejections. There is no
// update path in code and the schema has no updatedAt, so rows are
// immutable once written. `pass` is null when the token could not be
// authenticated far enough to identify a pass (e.g. QR_INVALID).
const scanLogSchema = new mongoose.Schema(
  {
    pass: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GatePass",
      default: null,
      index: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    action: {
      type: String,
      enum: SCAN_ACTIONS,
      required: true,
    },
    result: {
      type: String,
      enum: SCAN_RESULTS,
      required: true,
    },
    // Machine-readable reason for rejections (error code); "" on success.
    reason: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    // Pass status observed for this attempt ("" when unknown).
    passStatus: {
      type: String,
      trim: true,
      maxlength: 30,
      default: "",
    },
    ipAddress: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

scanLogSchema.index({ actor: 1, createdAt: -1 });
scanLogSchema.index({ pass: 1, createdAt: -1 });
scanLogSchema.index({ createdAt: -1 });

export const ScanLog = mongoose.models.ScanLog ?? mongoose.model("ScanLog", scanLogSchema);
