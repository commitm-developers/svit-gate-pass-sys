import mongoose from "mongoose";

function sanitizeStudentProfile(_doc, ret) {
  ret.id = String(ret._id);
  delete ret._id;
  delete ret.__v;
  if (ret.user instanceof mongoose.Types.ObjectId) {
    ret.user = String(ret.user);
  }
  if (ret.verifiedBy instanceof mongoose.Types.ObjectId) {
    ret.verifiedBy = String(ret.verifiedBy);
  }
  return ret;
}

const livePhotoSchema = new mongoose.Schema(
  {
    url: { type: String, trim: true, default: "" },
    publicId: { type: String, trim: true, default: "" },
    format: { type: String, trim: true, default: "" },
    capturedAt: { type: Date, default: null },
  },
  { _id: false },
);

const hostelCertificateSchema = new mongoose.Schema(
  {
    url: { type: String, trim: true, default: "" },
    publicId: { type: String, trim: true, default: "" },
    format: { type: String, trim: true, default: "" },
    mimeType: { type: String, trim: true, default: "" },
    uploadedAt: { type: Date, default: null },
  },
  { _id: false },
);

const studentProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    fullName: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 10,
      default: undefined,
    },
    parentPhone: {
      type: String,
      trim: true,
      maxlength: 10,
      default: "",
    },
    permanentAddress: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    enrollmentNumber: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 30,
      default: undefined,
    },
    department: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    year: {
      type: Number,
      min: 1,
      max: 4,
      default: null,
    },
    hostelBlock: {
      type: String,
      trim: true,
      maxlength: 50,
      default: "",
    },
    roomNumber: {
      type: String,
      trim: true,
      maxlength: 20,
      default: "",
    },
    parentName: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    livePhoto: {
      type: livePhotoSchema,
      default: () => ({ url: "", publicId: "", capturedAt: null }),
    },
    hostelCertificate: {
      type: hostelCertificateSchema,
      default: () => ({ url: "", publicId: "", mimeType: "", uploadedAt: null }),
    },
    feeReceipt: {
      type: hostelCertificateSchema,
      default: () => ({ url: "", publicId: "", mimeType: "", uploadedAt: null }),
    },
    isComplete: {
      type: Boolean,
      default: false,
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: ["PENDING", "VERIFIED", "REJECTED"],
      default: "PENDING",
      index: true,
    },
    verificationRemarks: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    verificationRequestedAt: {
      type: Date,
      default: null,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { transform: sanitizeStudentProfile },
    toObject: { transform: sanitizeStudentProfile },
  },
);

// Sparse unique index so incomplete profiles without enrollmentNumber or phone do not collide.
studentProfileSchema.index({ enrollmentNumber: 1 }, { unique: true, sparse: true });
studentProfileSchema.index({ phone: 1 }, { unique: true, sparse: true });

export const StudentProfile =
  mongoose.models.StudentProfile ?? mongoose.model("StudentProfile", studentProfileSchema);
