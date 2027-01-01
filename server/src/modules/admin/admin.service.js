import bcrypt from "bcrypt";
import { ERROR_CODES } from "../../constants/errorCodes.js";
import { ROLES } from "../../constants/roles.js";
import { AppError } from "../../utils/AppError.js";
import { BCRYPT_SALT_ROUNDS } from "../auth/auth.service.js";
import { User } from "../auth/user.model.js";
import { getOwnProfile } from "../students/student.service.js";
import { StudentProfile } from "../students/studentProfile.model.js";
import { StaffProfile } from "../staff-profile/staffProfile.model.js";
import { GatePass } from "../gate-passes/gatePass.model.js";
import { decideGatePassRequest } from "../gate-passes/gatePass.service.js";

export async function createSecurityAccount({ username, email, password, name }) {
  const existing = await User.findOne({ $or: [{ email }, { username }] })
    .select("email username")
    .lean();

  if (existing) {
    if (existing.email === email) {
      throw new AppError(409, ERROR_CODES.DUPLICATE_VALUE, "Email already exists", [
        { path: "email", message: "Email already exists" },
      ]);
    }

    throw new AppError(409, ERROR_CODES.DUPLICATE_VALUE, "Username already exists", [
      { path: "username", message: "Username already exists" },
    ]);
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  const user = await User.create({
    username,
    email,
    passwordHash,
    ...(name !== undefined ? { name } : {}),
    role: ROLES.SECURITY,
    isActive: true,
    isEmailVerified: true,
  });

  return user.toJSON();
}

export async function listSecurityAccounts({ page, limit, isActive }) {
  const filter = {
    role: ROLES.SECURITY,
    ...(isActive !== undefined ? { isActive } : {}),
  };

  const skip = (page - 1) * limit;

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  return {
    accounts: users.map((user) => user.toJSON()),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function deactivateSecurityAccount(id) {
  const user = await User.findOneAndUpdate(
    { _id: id, role: ROLES.SECURITY },
    { $set: { isActive: false }, $inc: { tokenVersion: 1 } },
    { returnDocument: "after" },
  );

  if (!user) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, "Security account not found");
  }

  return user.toJSON();
}

export async function getSecurityDetailById(id) {
  const user = await User.findOne({ _id: id, role: ROLES.SECURITY });
  if (!user) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, "Security account not found");
  }

  const profile = await StaffProfile.findOne({ user: id });
  return {
    user: user.toJSON(),
    profile: profile ? profile.toJSON() : null,
  };
}

export async function resetSecurityPassword(id, { password }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
  const user = await User.findOneAndUpdate(
    { _id: id, role: ROLES.SECURITY },
    { $set: { passwordHash }, $inc: { tokenVersion: 1 } },
    { returnDocument: "after" },
  );

  if (!user) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, "Security account not found");
  }

  return user.toJSON();
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listStudentAccounts({ page, limit, search, verificationStatus }) {
  const skip = (page - 1) * limit;
  const profileCollection = StudentProfile.collection.name;

  const pipeline = [
    { $match: { role: ROLES.STUDENT } },
    {
      $lookup: {
        from: profileCollection,
        localField: "_id",
        foreignField: "user",
        as: "profile",
      },
    },
    {
      $unwind: {
        path: "$profile",
        preserveNullAndEmptyArrays: true,
      },
    },
    {
      $addFields: {
        effectiveVerificationStatus: {
          $ifNull: ["$profile.verificationStatus", "PENDING"],
        },
      },
    },
  ];

  if (verificationStatus) {
    pipeline.push({
      $match: { effectiveVerificationStatus: verificationStatus },
    });
  }

  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    pipeline.push({
      $match: {
        $or: [
          { name: pattern },
          { username: pattern },
          { "profile.fullName": pattern },
          { "profile.roomNumber": pattern },
          { "profile.enrollmentNumber": pattern },
        ],
      },
    });
  }

  pipeline.push(
    { $sort: { createdAt: -1 } },
    {
      $facet: {
        items: [
          { $skip: skip },
          { $limit: limit },
          {
            $project: {
              _id: 0,
              id: { $toString: "$_id" },
              username: 1,
              email: 1,
              name: { $ifNull: ["$name", ""] },
              isActive: 1,
              fullName: { $ifNull: ["$profile.fullName", { $ifNull: ["$name", ""] }] },
              enrollmentNumber: { $ifNull: ["$profile.enrollmentNumber", null] },
              department: { $ifNull: ["$profile.department", ""] },
              year: { $ifNull: ["$profile.year", null] },
              hostelBlock: { $ifNull: ["$profile.hostelBlock", ""] },
              roomNumber: { $ifNull: ["$profile.roomNumber", ""] },
              isComplete: { $ifNull: ["$profile.isComplete", false] },
              verificationStatus: "$effectiveVerificationStatus",
              verificationRemarks: { $ifNull: ["$profile.verificationRemarks", ""] },
              verificationRequestedAt: { $ifNull: ["$profile.verificationRequestedAt", null] },
              verifiedAt: { $ifNull: ["$profile.verifiedAt", null] },
            },
          },
        ],
        meta: [{ $count: "total" }],
      },
    },
  );

  const [result] = await User.aggregate(pipeline);
  const students = result?.items || [];
  const total = result?.meta?.[0]?.total || 0;

  return {
    students,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

async function findStudentUserOrThrow(studentUserId) {
  const user = await User.findOne({ _id: studentUserId, role: ROLES.STUDENT })
    .select("username email name role isActive")
    .lean();

  if (!user) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, "Student not found");
  }

  return {
    id: String(user._id),
    username: user.username,
    email: user.email,
    name: user.name || "",
    isActive: user.isActive,
  };
}

export async function getStudentDetailById(studentUserId) {
  const studentUser = await findStudentUserOrThrow(studentUserId);
  const profile = await getOwnProfile(studentUser);
  return {
    ...profile,
    isActive: studentUser.isActive,
  };
}

export async function verifyStudentProfile(studentUserId, adminUserId, { status, remarks = "" }) {
  const studentUser = await findStudentUserOrThrow(studentUserId);

  await StudentProfile.findOneAndUpdate(
    { user: studentUserId },
    {
      $setOnInsert: { user: studentUserId },
      $set: {
        verificationStatus: status,
        verificationRemarks: remarks,
        verifiedBy: adminUserId,
        verifiedAt: new Date(),
      },
    },
    { upsert: true, returnDocument: "after" },
  );

  const profile = await getOwnProfile(studentUser);
  return {
    ...profile,
    isActive: studentUser.isActive,
  };
}

export async function getStudentDocumentStream(studentUserId, docType) {
  const studentUser = await findStudentUserOrThrow(studentUserId);
  const profile = await getOwnProfile(studentUser);
  const doc = profile?.[docType];

  if (!doc?.url) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, "Document not found");
  }

  const upstream = await fetch(doc.url);
  if (!upstream.ok) {
    throw new AppError(502, ERROR_CODES.UPLOAD_FAILED, "Could not load document from storage");
  }

  const buffer = Buffer.from(await upstream.arrayBuffer());
  const contentType =
    doc.mimeType ||
    upstream.headers.get("content-type") ||
    (doc.format === "pdf" ? "application/pdf" : "image/jpeg");

  return { buffer, contentType };
}

export async function listAdminGatePasses({ page = 1, limit = 20, status }) {
  const query = status ? { status } : {};
  const skip = (page - 1) * limit;

  const [passes, total] = await Promise.all([
    GatePass.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    GatePass.countDocuments(query),
  ]);

  const studentIds = [...new Set(passes.map((pass) => String(pass.student)))];
  const [users, profiles] = studentIds.length
    ? await Promise.all([
        User.find({ _id: { $in: studentIds } })
          .select("name username email")
          .lean(),
        StudentProfile.find({ user: { $in: studentIds } })
          .select("user fullName department year roomNumber")
          .lean(),
      ])
    : [[], []];

  const userById = new Map(users.map((u) => [String(u._id), u]));
  const profileByUserId = new Map(profiles.map((p) => [String(p.user), p]));

  return {
    passes: passes.map((pass) => {
      const studentId = String(pass.student);
      const user = userById.get(studentId);
      const profile = profileByUserId.get(studentId);
      return {
        id: String(pass._id),
        passNumber: pass.passNumber,
        status: pass.status,
        purpose: pass.purpose || "",
        destination: pass.destination || "",
        plannedOutAt: pass.plannedOutAt || pass.validFrom || null,
        expectedReturnAt: pass.expectedReturnAt || pass.validTo || null,
        rejectionReason: pass.rejectionReason || "",
        createdAt: pass.createdAt,
        student: {
          id: studentId,
          fullName: profile?.fullName || user?.name || "",
          username: user?.username || "",
          email: user?.email || "",
          department: profile?.department || "",
          year: profile?.year ?? null,
          roomNumber: profile?.roomNumber || "",
        },
      };
    }),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export { decideGatePassRequest };
