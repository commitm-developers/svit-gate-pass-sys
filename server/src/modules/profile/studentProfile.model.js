import mongoose from "mongoose";

function sanitizeProfile(_doc, ret) {
  ret.id = String(ret._id);
  delete ret._id;
  delete ret.__v;
  if (ret.user) {
    ret.user = String(ret.user);
  }
  return ret;
}

const studentProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    // Personal details (profile wizard step 1)
    fullName: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    dateOfBirth: {
      type: Date,
      default: null,
    },
    gender: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 20,
      enum: ["", "male", "female", "other"],
      default: "",
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 15,
      default: "",
    },
    permanentAddress: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },
    city: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    state: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    pincode: {
      type: String,
      trim: true,
      maxlength: 6,
      default: "",
    },
    // Student information (profile wizard step 2)
    enrollmentNo: {
      type: String,
      trim: true,
      maxlength: 30,
      default: "",
    },
    branch: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    academicYear: {
      type: String,
      trim: true,
      maxlength: 20,
      default: "",
    },
    semester: {
      type: Number,
      min: 1,
      max: 8,
    },
    hostelName: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    roomNo: {
      type: String,
      trim: true,
      maxlength: 20,
      default: "",
    },
    // Documents (profile wizard step 3). The upload endpoints in
    // PROF-BE-02 are the intended way to set these; they are accepted
    // here so completion can be tracked before that work lands.
    photoUrl: {
      type: String,
      trim: true,
      maxlength: 2048,
      default: "",
    },
    certificateUrl: {
      type: String,
      trim: true,
      maxlength: 2048,
      default: "",
    },
    // Server-computed only (see profile.service.js). Never client-set.
    isComplete: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: { transform: sanitizeProfile },
    toObject: { transform: sanitizeProfile },
  },
);

export const StudentProfile =
  mongoose.models.StudentProfile ?? mongoose.model("StudentProfile", studentProfileSchema);
