import { pathToFileURL } from "node:url";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { env } from "../src/config/env.js";
import { PASS_STATUSES } from "../src/constants/passStatus.js";
import { ROLES } from "../src/constants/roles.js";
import { BCRYPT_SALT_ROUNDS } from "../src/modules/auth/auth.service.js";
import { User } from "../src/modules/auth/user.model.js";
import { GatePass } from "../src/modules/gate-passes/gatePass.model.js";
import { signQrToken } from "../src/modules/gate-passes/qr.service.js";
import { ScanLog } from "../src/modules/gate-passes/scanLog.model.js";
import { StaffProfile } from "../src/modules/staff-profile/staffProfile.model.js";
import { StudentProfile } from "../src/modules/students/studentProfile.model.js";
import { logger } from "../src/utils/logger.js";

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

const DEMO_ADMIN = Object.freeze({
  username: "demo_admin",
  email: "demo.admin@svit.edu.in",
  name: "Demo Hostel Rector",
  role: ROLES.ADMIN,
  profile: {
    phone: "9800000001",
    designation: "Hostel Rector",
  },
});

const DEMO_SECURITY = Object.freeze({
  username: "demo_security",
  email: "demo.security@svit.edu.in",
  name: "Demo Gate Guard",
  role: ROLES.SECURITY,
  profile: {
    phone: "9800000002",
    securityIdNumber: "SEC-DEMO-01",
  },
});

const DEMO_STUDENTS = Object.freeze([
  {
    username: "demo_student1",
    email: "demo.student1@svit.edu.in",
    name: "Aarav Kulkarni",
    profile: {
      fullName: "Aarav Kulkarni",
      phone: "9800001001",
      parentPhone: "9800002001",
      permanentAddress: "14 College Road, Nashik",
      enrollmentNumber: "SVIT24CS001",
      department: "Computer Engineering",
      year: 3,
      hostelBlock: "Boys Hostel A",
      roomNumber: "101",
      parentName: "Rajesh Kulkarni",
    },
  },
  {
    username: "demo_student2",
    email: "demo.student2@svit.edu.in",
    name: "Diya Sharma",
    profile: {
      fullName: "Diya Sharma",
      phone: "9800001002",
      parentPhone: "9800002002",
      permanentAddress: "88 MG Road, Pune",
      enrollmentNumber: "SVIT24CS002",
      department: "Computer Engineering",
      year: 2,
      hostelBlock: "Girls Hostel B",
      roomNumber: "204",
      parentName: "Suresh Sharma",
    },
  },
  {
    username: "demo_student3",
    email: "demo.student3@svit.edu.in",
    name: "Rohan Deshmukh",
    profile: {
      fullName: "Rohan Deshmukh",
      phone: "9800001003",
      parentPhone: "9800002003",
      permanentAddress: "21 Station Road, Jalgaon",
      enrollmentNumber: "SVIT24IT003",
      department: "Information Technology",
      year: 4,
      hostelBlock: "Boys Hostel A",
      roomNumber: "112",
      parentName: "Milind Deshmukh",
    },
  },
  {
    username: "demo_student4",
    email: "demo.student4@svit.edu.in",
    name: "Sneha Patil",
    profile: {
      fullName: "Sneha Patil",
      phone: "9800001004",
      parentPhone: "9800002004",
      permanentAddress: "5 Shivaji Nagar, Kolhapur",
      enrollmentNumber: "SVIT24EC004",
      department: "Electronics Engineering",
      year: 3,
      hostelBlock: "Girls Hostel B",
      roomNumber: "308",
      parentName: "Prakash Patil",
    },
  },
  {
    username: "demo_student5",
    email: "demo.student5@svit.edu.in",
    name: "Vikram Joshi",
    profile: {
      fullName: "Vikram Joshi",
      phone: "9800001005",
      parentPhone: "9800002005",
      permanentAddress: "42 Gangapur Road, Nashik",
      enrollmentNumber: "SVIT24ME005",
      department: "Mechanical Engineering",
      year: 2,
      hostelBlock: "Boys Hostel C",
      roomNumber: "205",
      parentName: "Anil Joshi",
    },
  },
  {
    username: "demo_student6",
    email: "demo.student6@svit.edu.in",
    name: "Ananya Nair",
    profile: {
      fullName: "Ananya Nair",
      phone: "9800001006",
      parentPhone: "9800002006",
      permanentAddress: "19 Civil Lines, Nagpur",
      enrollmentNumber: "SVIT24CE006",
      department: "Civil Engineering",
      year: 1,
      hostelBlock: "Girls Hostel B",
      roomNumber: "115",
      parentName: "Mohan Nair",
    },
  },
]);

function offsetDate(now, deltaMs) {
  return new Date(now.getTime() + deltaMs);
}

async function ensureUser({ username, email, name, role }, passwordHash, stats) {
  const existing = await User.findOne({ $or: [{ email }, { username }] });
  if (existing) {
    stats.existing += 1;
    return existing;
  }

  const created = await User.create({
    username,
    email,
    passwordHash,
    name,
    role,
    isActive: true,
  });
  stats.created += 1;
  return created;
}

async function ensureStaffProfile(user, profileData) {
  const existing = await StaffProfile.findOne({ user: user._id });
  if (existing) {
    return existing;
  }

  return StaffProfile.create({
    user: user._id,
    phone: profileData.phone || "",
    ...(profileData.securityIdNumber ? { securityIdNumber: profileData.securityIdNumber } : {}),
    ...(profileData.designation ? { designation: profileData.designation } : {}),
  });
}

async function ensureStudentProfile(user, adminUser, profileData, now) {
  const existing = await StudentProfile.findOne({ user: user._id });
  if (existing) {
    return existing;
  }

  return StudentProfile.create({
    user: user._id,
    ...profileData,
    livePhoto: {
      url: `https://example.com/demo/${user.username}.png`,
      capturedAt: offsetDate(now, -7 * 24 * HOUR_MS),
    },
    hostelCertificate: {
      url: `https://example.com/demo/${user.username}-certificate.pdf`,
      mimeType: "application/pdf",
      uploadedAt: offsetDate(now, -7 * 24 * HOUR_MS),
    },
    isComplete: true,
    verificationStatus: "VERIFIED",
    verificationRemarks: "Verified for demo/UAT",
    verifiedBy: adminUser._id,
    verifiedAt: offsetDate(now, -6 * 24 * HOUR_MS),
  });
}

function buildDemoPassSpecs({ studentsByUsername, securityUser, now }) {
  const s1 = studentsByUsername.get("demo_student1");
  const s2 = studentsByUsername.get("demo_student2");
  const s3 = studentsByUsername.get("demo_student3");
  const s4 = studentsByUsername.get("demo_student4");
  const s5 = studentsByUsername.get("demo_student5");
  const s6 = studentsByUsername.get("demo_student6");

  return [
    {
      passNumber: "GP-DEMO-0001",
      student: s1._id,
      status: PASS_STATUSES.GENERATED,
      purpose: "Medical appointment",
      destination: "City Hospital, Nashik",
      validFrom: offsetDate(now, -15 * MINUTE_MS),
      expectedReturnAt: offsetDate(now, 4 * HOUR_MS),
      validTo: offsetDate(now, 4.5 * HOUR_MS),
      signQr: true,
      scanLogs: [],
    },
    {
      passNumber: "GP-DEMO-0008",
      student: s5._id,
      status: PASS_STATUSES.PENDING,
      purpose: "Family function",
      destination: "Pune",
      plannedOutAt: offsetDate(now, 2 * HOUR_MS),
      validFrom: offsetDate(now, 2 * HOUR_MS),
      expectedReturnAt: offsetDate(now, 8 * HOUR_MS),
      validTo: offsetDate(now, 8 * HOUR_MS),
      signQr: false,
      scanLogs: [],
    },
    {
      passNumber: "GP-DEMO-0009",
      student: s6._id,
      status: PASS_STATUSES.REJECTED,
      purpose: "Late night movie",
      destination: "City Center Mall",
      plannedOutAt: offsetDate(now, -2 * HOUR_MS),
      validFrom: offsetDate(now, -2 * HOUR_MS),
      expectedReturnAt: offsetDate(now, 1 * HOUR_MS),
      validTo: offsetDate(now, 1 * HOUR_MS),
      rejectedAt: offsetDate(now, -1 * HOUR_MS),
      rejectionReason: "Outside permitted outing hours",
      signQr: false,
      scanLogs: [],
    },
    {
      passNumber: "GP-DEMO-0002",
      student: s2._id,
      status: PASS_STATUSES.OUT,
      purpose: "Stationery shopping",
      destination: "College Road Market",
      validFrom: offsetDate(now, -2 * HOUR_MS),
      expectedReturnAt: offsetDate(now, 2 * HOUR_MS),
      validTo: offsetDate(now, 2.5 * HOUR_MS),
      outAt: offsetDate(now, -110 * MINUTE_MS),
      actualOutAt: offsetDate(now, -110 * MINUTE_MS),
      exitedBy: securityUser._id,
      signQr: true,
      scanLogs: [{ action: "exit", result: "success", passStatus: PASS_STATUSES.OUT }],
    },
    {
      passNumber: "GP-DEMO-0003",
      student: s3._id,
      status: PASS_STATUSES.OVERDUE,
      purpose: "Family visit",
      destination: "Dwarka, Nashik",
      validFrom: offsetDate(now, -6 * HOUR_MS),
      expectedReturnAt: offsetDate(now, -2 * HOUR_MS),
      validTo: offsetDate(now, -1.5 * HOUR_MS),
      outAt: offsetDate(now, -345 * MINUTE_MS),
      actualOutAt: offsetDate(now, -345 * MINUTE_MS),
      overdueAt: offsetDate(now, -90 * MINUTE_MS),
      exitedBy: securityUser._id,
      scanLogs: [{ action: "exit", result: "success", passStatus: PASS_STATUSES.OUT }],
    },
    {
      passNumber: "GP-DEMO-0004",
      student: s4._id,
      status: PASS_STATUSES.RETURNED,
      purpose: "Bank work",
      destination: "SBI Main Branch",
      validFrom: offsetDate(now, -26 * HOUR_MS),
      expectedReturnAt: offsetDate(now, -22 * HOUR_MS),
      validTo: offsetDate(now, -21.5 * HOUR_MS),
      outAt: offsetDate(now, -1550 * MINUTE_MS),
      actualOutAt: offsetDate(now, -1550 * MINUTE_MS),
      returnedAt: offsetDate(now, -1245 * MINUTE_MS),
      actualInAt: offsetDate(now, -1245 * MINUTE_MS),
      exitedBy: securityUser._id,
      enteredBy: securityUser._id,
      isLate: true,
      scanLogs: [
        { action: "exit", result: "success", passStatus: PASS_STATUSES.OUT },
        { action: "entry", result: "success", passStatus: PASS_STATUSES.RETURNED },
      ],
    },
    {
      passNumber: "GP-DEMO-0005",
      student: s5._id,
      status: PASS_STATUSES.EXPIRED,
      purpose: "Evening walk",
      destination: "Gangapur Dam",
      validFrom: offsetDate(now, -48 * HOUR_MS),
      expectedReturnAt: offsetDate(now, -44 * HOUR_MS),
      validTo: offsetDate(now, -43.5 * HOUR_MS),
      expiredAt: offsetDate(now, -2605 * MINUTE_MS),
      scanLogs: [],
    },
    {
      passNumber: "GP-DEMO-0006",
      student: s6._id,
      status: PASS_STATUSES.CANCELLED,
      purpose: "Book fair",
      destination: "Nashik City Center",
      validFrom: offsetDate(now, -12 * HOUR_MS),
      expectedReturnAt: offsetDate(now, -8 * HOUR_MS),
      validTo: offsetDate(now, -7.5 * HOUR_MS),
      cancelledAt: offsetDate(now, -13 * HOUR_MS),
      scanLogs: [],
    },
    {
      passNumber: "GP-DEMO-0007",
      student: s1._id,
      status: PASS_STATUSES.RETURNED,
      purpose: "Pharmacy visit",
      destination: "Sharanpur Road",
      validFrom: offsetDate(now, -72 * HOUR_MS),
      expectedReturnAt: offsetDate(now, -68 * HOUR_MS),
      validTo: offsetDate(now, -67.5 * HOUR_MS),
      outAt: offsetDate(now, -4310 * MINUTE_MS),
      actualOutAt: offsetDate(now, -4310 * MINUTE_MS),
      returnedAt: offsetDate(now, -4110 * MINUTE_MS),
      actualInAt: offsetDate(now, -4110 * MINUTE_MS),
      exitedBy: securityUser._id,
      enteredBy: securityUser._id,
      isLate: false,
      scanLogs: [
        { action: "exit", result: "success", passStatus: PASS_STATUSES.OUT },
        { action: "entry", result: "success", passStatus: PASS_STATUSES.RETURNED },
      ],
    },
  ];
}

/**
 * Seeds demo admin, security guard, complete/verified students, and gate passes
 * spanning all six statuses. Safe to re-run (idempotent).
 */
export async function seedDemo({
  password = process.env.DEMO_PASSWORD || "DemoPass123!",
  now = new Date(),
  allowProduction = false,
  isProduction = env.isProduction,
} = {}) {
  if (isProduction && !allowProduction) {
    throw new Error("Refusing to run demo seed in production environment");
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
  const userStats = { created: 0, existing: 0 };
  const passStats = { created: 0, existing: 0 };
  const scanLogStats = { created: 0 };

  let adminUser = await User.findOne({ role: ROLES.ADMIN });
  if (adminUser) {
    userStats.existing += 1;
  } else {
    adminUser = await ensureUser(DEMO_ADMIN, passwordHash, userStats);
  }
  await ensureStaffProfile(adminUser, DEMO_ADMIN.profile);

  const securityUser = await ensureUser(DEMO_SECURITY, passwordHash, userStats);
  await ensureStaffProfile(securityUser, DEMO_SECURITY.profile);

  const studentsByUsername = new Map();
  for (const studentSpec of DEMO_STUDENTS) {
    const studentUser = await ensureUser(
      {
        username: studentSpec.username,
        email: studentSpec.email,
        name: studentSpec.name,
        role: ROLES.STUDENT,
      },
      passwordHash,
      userStats,
    );
    await ensureStudentProfile(studentUser, adminUser, studentSpec.profile, now);
    studentsByUsername.set(studentSpec.username, studentUser);
  }

  const passSpecs = buildDemoPassSpecs({ studentsByUsername, securityUser, now });
  for (const spec of passSpecs) {
    const existingPass = await GatePass.findOne({ passNumber: spec.passNumber });
    if (existingPass) {
      passStats.existing += 1;
      continue;
    }

    const { signQr = false, scanLogs = [], ...passFields } = spec;
    const passId = new mongoose.Types.ObjectId();
    const qrToken =
      signQr && passFields.validTo.getTime() > now.getTime()
        ? signQrToken({
            passId: String(passId),
            validFrom: passFields.validFrom,
            validTo: passFields.validTo,
          }).token
        : "";

    await GatePass.create({
      _id: passId,
      ...passFields,
      ...(qrToken ? { qrToken } : {}),
    });
    passStats.created += 1;

    for (const log of scanLogs) {
      await ScanLog.create({
        pass: passId,
        actor: securityUser._id,
        action: log.action,
        result: log.result,
        passStatus: log.passStatus,
      });
      scanLogStats.created += 1;
    }
  }

  return {
    users: userStats,
    passes: passStats,
    scanLogs: scanLogStats,
    accounts: {
      admin: adminUser.email,
      security: securityUser.email,
      students: DEMO_STUDENTS.map((student) => student.email),
    },
  };
}

async function runCli() {
  await connectDatabase();
  try {
    const result = await seedDemo();
    logger.info(
      {
        users: result.users,
        passes: result.passes,
        scanLogs: result.scanLogs,
        accounts: result.accounts,
      },
      "Demo seed completed",
    );
  } finally {
    await disconnectDatabase();
  }
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  runCli().catch((error) => {
    logger.error({ err: error }, "Demo seed failed");
    process.exitCode = 1;
  });
}
