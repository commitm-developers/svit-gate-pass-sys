import mongoose from "mongoose";
import { PASS_STATUSES, PASS_STATUS_VALUES } from "../../constants/passStatus.js";

function sanitizeGatePass(_doc, ret) {
  ret.id = String(ret._id);
  delete ret._id;
  delete ret.__v;
  // Unpopulated ObjectId -> string id. A populated student is already
  // a serialized object (User's own transform strips passwordHash);
  // String() on it would produce "[object Object]".
  if (ret.student instanceof mongoose.Types.ObjectId) {
    ret.student = String(ret.student);
  }
  return ret;
}

const gatePassSchema = new mongoose.Schema(
  {
    passNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 32,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    // Only ever changed through the state machine service
    // (passStateMachine.service.js), never set directly by callers.
    status: {
      type: String,
      enum: PASS_STATUS_VALUES,
      default: PASS_STATUSES.GENERATED,
      required: true,
      index: true,
    },
    purpose: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    validFrom: {
      type: Date,
      default: null,
    },
    validTo: {
      type: Date,
      default: null,
    },
    // Lifecycle timestamps, stamped by the state machine on transition.
    outAt: {
      type: Date,
      default: null,
    },
    overdueAt: {
      type: Date,
      default: null,
    },
    returnedAt: {
      type: Date,
      default: null,
    },
    expiredAt: {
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
    toJSON: { transform: sanitizeGatePass },
    toObject: { transform: sanitizeGatePass },
  },
);

// Supports the future "one active pass per student" rule (GP-BE-02)
// and per-student history/dashboard queries.
gatePassSchema.index({ student: 1, status: 1 });

export const GatePass = mongoose.models.GatePass ?? mongoose.model("GatePass", gatePassSchema);
