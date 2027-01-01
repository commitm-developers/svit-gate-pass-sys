import mongoose from "mongoose";
import { PASS_STATUSES, PASS_STATUS_VALUES } from "../../constants/passStatus.js";

function sanitizeGatePass(_doc, ret) {
  ret.id = String(ret._id);
  delete ret._id;
  delete ret.__v;
  delete ret.qrToken;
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
    // Set only by createPassForStudent while the pass is active
    // (GENERATED/OUT/OVERDUE), and unset by the state machine once the
    // pass reaches a terminal status. The partial unique index below
    // is the database-level guard against double-submit races creating
    // two active passes for one student.
    activeKey: {
      type: String,
      default: undefined,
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
    destination: {
      type: String,
      trim: true,
      maxlength: 200,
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
    plannedOutAt: {
      type: Date,
      default: null,
    },
    // When the student is expected back ("in-time" for the scan flow).
    // Set at pass creation (GP-BE-02); the expiry cron flags OUT passes
    // OVERDUE once this time plus the grace period has passed (GP-BE-05).
    expectedReturnAt: {
      type: Date,
      default: null,
    },
    // Lifecycle timestamps, stamped by the state machine on transition.
    outAt: {
      type: Date,
      default: null,
    },
    // Actual exit moment and confirming guard, stamped together by the
    // confirm-exit scan (SCAN-BE-02). outAt (above) is the state
    // machine's generic transition stamp for the same moment.
    actualOutAt: {
      type: Date,
      default: null,
    },
    exitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    // Actual entry moment, confirming guard, and lateness stamped
    // together by the confirm-entry scan (SCAN-BE-03). returnedAt
    // (below) is the state machine's generic transition stamp for
    // the same moment.
    actualInAt: {
      type: Date,
      default: null,
    },
    enteredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    isLate: {
      type: Boolean,
      default: false,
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
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    // Original signed QR token persisted at pass creation for historical
    // display. Hidden from default queries and pass.toJSON() so it is
    // returned only on explicit authorized detail reads.
    qrToken: {
      type: String,
      default: "",
      select: false,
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
gatePassSchema.index(
  { activeKey: 1 },
  {
    name: "unique_active_pass_per_student",
    unique: true,
    partialFilterExpression: { activeKey: { $type: "string" } },
  },
);

// Supports the pass expiry cron's per-status deadline scans (GP-BE-05).
gatePassSchema.index({ status: 1, validTo: 1 });
gatePassSchema.index({ status: 1, expectedReturnAt: 1 });

export const GatePass = mongoose.models.GatePass ?? mongoose.model("GatePass", gatePassSchema);
