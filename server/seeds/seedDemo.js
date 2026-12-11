import { pathToFileURL } from "node:url";
import bcrypt from "bcrypt";
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { env } from "../src/config/env.js";
import { ROLES } from "../src/constants/roles.js";
import { PASS_STATUSES } from "../src/constants/passStatus.js";
import { BCRYPT_SALT_ROUNDS } from "../src/modules/auth/auth.service.js";
import { User } from "../src/modules/auth/user.model.js";
import { GatePass } from "../src/modules/gate-passes/gatePass.model.js";
import { transitionPassStatus } from "../src/modules/gate-passes/passStateMachine.service.js";
import { signQrToken } from "../src/modules/gate-passes/qr.service.js";
import { StudentProfile } from "../src/modules/students/studentProfile.model.js";
import { computeProfileCompletion } from "../src/modules/students/student.service.js";
import { logger } from "../src/utils/logger.js";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// Demo-only credentials. Override with DEMO_SEED_PASSWORD; the seed
// refuses to run in production unless ALLOW_DEMO_SEED=1 is set.
const DEMO_PASSWORD = process.env.DEMO_SEED_PASSWORD || "Demo1234!";

const DEMO_ADMIN = {
  username: "demo-admin",
  email: "admin@demo.local",
  name: "Demo Admin",
  role: ROLES.ADMIN,
};

const DEMO_SECURITY = {
  username: "demo-security",
  email: "security@demo.local",
  name: "Demo Security",
  role: ROLES.SECURITY,
};

const DEMO_STUDENTS = [
  {
    username: "demo.student1",
    email: "student1@demo.local",
    name: "Demo Student One",
    profile: {
      fullName: "Demo Student One",
      phone: "9876543210",
      parentPhone: "9123456780",
      permanentAddress: "123 MG Road",
      enrollmentNumber: "DEMO2026001",
      department: "Computer Science",
      year: 3,
      hostelBlock: "Boys Hostel A",
      roomNumber: "214",
      parentName: "Demo Parent One",
      livePhoto: { url: "https://example.com/demo-photo-1.jpg" },
      hostelCertificate: { url: "https://example.com/demo-certificate-1.pdf" },
    },
  },
  {
    username: "demo.student2",
    email: "student2@demo.local",
    name: "Demo Student Two",
    profile: {
      fullName: "Demo Student Two",
      phone: "9876543211",
      parentPhone: "9123456781",
      permanentAddress: "124 MG Road",
      enrollmentNumber: "DEMO2026002",
      department: "Electronics",
      year: 2,
      hostelBlock: "Boys Hostel B",
      roomNumber: "315",
      parentName: "Demo Parent Two",
      livePhoto: { url: "https://example.com/demo-photo-2.jpg" },
      hostelCertificate: { url: "https://example.com/demo-certificate-2.pdf" },
    },
  },
  {
    username: "demo.student3",
    email: "student3@demo.local",
    name: "Demo Student Three",
    profile: {
      fullName: "Demo Student Three",
      phone: "9876543212",
      parentPhone: "9123456782",
      permanentAddress: "125 MG Road",
      enrollmentNumber: "DEMO2026003",
      department: "Mechanical",
      year: 1,
      hostelBlock: "Girls Hostel A",
      roomNumber: "101",
      parentName: "Demo Parent Three",
      livePhoto: { url: "https://example.com/demo-photo-3.jpg" },
      hostelCertificate: { url: "https://example.com/demo-certificate-3.pdf" },
    },
  },
];

async function upsertDemoUser({ username, email, name, role }) {
  const existing = await User.findOne({ email }).select("username email name role isActive");
  if (existing) {
    existing.username = username;
    existing.name = name;
    existing.role = role;
    existing.isActive = true;
    await existing.save();
    return existing;
  }

  const usernameConflict = await User.findOne({ username }).select("email");
  if (usernameConflict) {
    throw new Error(`Cannot seed demo user: username ${username} already in use`);
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, BCRYPT_SALT_ROUNDS);
  return User.create({ username, email, name, role, passwordHash, isActive: true });
}

async function upsertDemoProfile(user, profileFields) {
  const profile = await StudentProfile.findOneAndUpdate(
    { user: user.id },
    { $set: { user: user.id, ...profileFields } },
    { upsert: true, new: true, runValidators: true },
  );
  const { isComplete } = computeProfileCompletion(profile);
  profile.isComplete = isComplete;
  await profile.save();
  return profile;
}

async function createDemoPass({
  passNumber,
  studentId,
  purpose,
  validFrom,
  validTo,
  expectedReturnAt,
  transitions = [],
}) {
  const pass = await GatePass.create({
    passNumber,
    student: studentId,
    purpose,
    validFrom,
    validTo,
    expectedReturnAt,
  });
  for (const { toStatus, at } of transitions) {
    await transitionPassStatus(pass, toStatus, { now: at });
  }
  return pass;
}

/**
 * Seeds demo admin/security/students plus one pass per status.
 * Safe to re-run: users and profiles are upserted and demo passes
 * are deleted and recreated, so counts stay stable.
 */
export async function seedDemoData({ now = new Date() } = {}) {
  if (env.isProduction && process.env.ALLOW_DEMO_SEED !== "1") {
    throw new Error("Refusing to seed demo data in production (set ALLOW_DEMO_SEED=1 to override)");
  }

  const admin = await upsertDemoUser(DEMO_ADMIN);
  const security = await upsertDemoUser(DEMO_SECURITY);

  const students = [];
  for (const demoStudent of DEMO_STUDENTS) {
    const user = await upsertDemoUser({ ...demoStudent, role: ROLES.STUDENT });
    await upsertDemoProfile(user, demoStudent.profile);
    students.push(user);
  }

  await GatePass.deleteMany({ student: { $in: students.map((student) => student.id) } });

  const generatedPass = await createDemoPass({
    passNumber: "GP-DEMO-001",
    studentId: students[0].id,
    purpose: "Demo GENERATED pass",
    validFrom: new Date(now.getTime() - HOUR_MS),
    validTo: new Date(now.getTime() + 23 * HOUR_MS),
    expectedReturnAt: new Date(now.getTime() + 8 * HOUR_MS),
  });

  await createDemoPass({
    passNumber: "GP-DEMO-002",
    studentId: students[0].id,
    purpose: "Demo RETURNED pass",
    validFrom: new Date(now.getTime() - 3 * DAY_MS),
    validTo: new Date(now.getTime() - 2 * DAY_MS),
    expectedReturnAt: new Date(now.getTime() - 2 * DAY_MS - 2 * HOUR_MS),
    transitions: [
      { toStatus: PASS_STATUSES.OUT, at: new Date(now.getTime() - 3 * DAY_MS) },
      { toStatus: PASS_STATUSES.RETURNED, at: new Date(now.getTime() - 2 * DAY_MS) },
    ],
  });

  await createDemoPass({
    passNumber: "GP-DEMO-003",
    studentId: students[1].id,
    purpose: "Demo OUT pass",
    validFrom: new Date(now.getTime() - 2 * HOUR_MS),
    validTo: new Date(now.getTime() + 6 * HOUR_MS),
    expectedReturnAt: new Date(now.getTime() + 4 * HOUR_MS),
    transitions: [{ toStatus: PASS_STATUSES.OUT, at: new Date(now.getTime() - HOUR_MS) }],
  });

  await createDemoPass({
    passNumber: "GP-DEMO-004",
    studentId: students[1].id,
    purpose: "Demo EXPIRED pass",
    validFrom: new Date(now.getTime() - 7 * DAY_MS),
    validTo: new Date(now.getTime() - 6 * DAY_MS),
    expectedReturnAt: new Date(now.getTime() - 6 * DAY_MS),
    transitions: [{ toStatus: PASS_STATUSES.EXPIRED, at: new Date(now.getTime() - 6 * DAY_MS) }],
  });

  await createDemoPass({
    passNumber: "GP-DEMO-005",
    studentId: students[2].id,
    purpose: "Demo OVERDUE pass",
    validFrom: new Date(now.getTime() - 2 * DAY_MS),
    validTo: new Date(now.getTime() + HOUR_MS),
    expectedReturnAt: new Date(now.getTime() - 5 * HOUR_MS),
    transitions: [
      { toStatus: PASS_STATUSES.OUT, at: new Date(now.getTime() - 2 * DAY_MS + HOUR_MS) },
      { toStatus: PASS_STATUSES.OVERDUE, at: new Date(now.getTime() - 4 * HOUR_MS) },
    ],
  });

  await createDemoPass({
    passNumber: "GP-DEMO-006",
    studentId: students[2].id,
    purpose: "Demo CANCELLED pass",
    validFrom: new Date(now.getTime() - DAY_MS),
    validTo: new Date(now.getTime() + 22 * HOUR_MS),
    expectedReturnAt: new Date(now.getTime() + 20 * HOUR_MS),
    transitions: [
      { toStatus: PASS_STATUSES.CANCELLED, at: new Date(now.getTime() - 20 * HOUR_MS) },
    ],
  });

  const { token: generatedPassQrToken } = signQrToken({
    passId: generatedPass.id,
    validFrom: generatedPass.validFrom,
    validTo: generatedPass.validTo,
  });

  return {
    admin: admin.toJSON(),
    security: security.toJSON(),
    students: students.map((student) => student.toJSON()),
    generatedPass: generatedPass.toJSON(),
    generatedPassQrToken,
  };
}

async function runCli() {
  await connectDatabase();
  try {
    const result = await seedDemoData();
    logger.info(
      {
        admin: result.admin.email,
        security: result.security.email,
        students: result.students.map((student) => student.email),
        generatedPassNumber: result.generatedPass.passNumber,
        generatedPassQrToken: result.generatedPassQrToken,
      },
      "Demo data seeded (password for all demo users comes from DEMO_SEED_PASSWORD or the documented default)",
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
