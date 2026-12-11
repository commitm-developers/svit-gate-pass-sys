import mongoose from "mongoose";

function sanitizeStaffProfile(_doc, ret) {
  ret.id = String(ret._id);
  delete ret._id;
  delete ret.__v;
  if (ret.user instanceof mongoose.Types.ObjectId) {
    ret.user = String(ret.user);
  }
  return ret;
}

const idCardPhotoSchema = new mongoose.Schema(
  {
    url: { type: String, trim: true, default: "" },
    publicId: { type: String, trim: true, default: "" },
    format: { type: String, trim: true, default: "" },
    uploadedAt: { type: Date, default: null },
  },
  { _id: false },
);

const staffProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 20,
      default: "",
    },
    // Security staff only. Undefined (not "") when unset so the sparse
    // unique index below does not collide across admin profiles.
    securityIdNumber: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 30,
      default: undefined,
    },
    // Admin staff only.
    designation: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    idCardPhoto: {
      type: idCardPhotoSchema,
      default: () => ({ url: "", publicId: "", format: "", uploadedAt: null }),
    },
  },
  {
    timestamps: true,
    toJSON: { transform: sanitizeStaffProfile },
    toObject: { transform: sanitizeStaffProfile },
  },
);

staffProfileSchema.index({ securityIdNumber: 1 }, { unique: true, sparse: true });

export const StaffProfile =
  mongoose.models.StaffProfile ?? mongoose.model("StaffProfile", staffProfileSchema);
