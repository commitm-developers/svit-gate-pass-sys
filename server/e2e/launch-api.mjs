// QA-02: launches the real API against a seeded in-memory MongoDB
// for Playwright runs. Env must be set before importing any server
// module (config/env.js validates at import time), hence the
// dynamic imports below.
import { MongoMemoryServer } from "mongodb-memory-server";
import bcrypt from "bcrypt";

const mongoServer = await MongoMemoryServer.create();

process.env.NODE_ENV = "test";
process.env.PORT = "4100";
process.env.MONGODB_URI = mongoServer.getUri();
process.env.JWT_SECRET = "e2e-jwt-secret-for-playwright-only!!";
process.env.QR_SECRET = "e2e-qr-secret-for-playwright-only!!";
process.env.CLIENT_URL = "http://127.0.0.1:5173";
process.env.LOG_LEVEL = "silent";

const { connectDatabase, disconnectDatabase } = await import("../src/config/database.js");
const { User } = await import("../src/modules/auth/user.model.js");
const { StudentProfile } = await import("../src/modules/students/studentProfile.model.js");
const { ROLES } = await import("../src/constants/roles.js");

await connectDatabase();
await User.syncIndexes();
await StudentProfile.syncIndexes();

const passwordHash = await bcrypt.hash("Student123!", 10);
const securityPasswordHash = await bcrypt.hash("Security123!", 10);
const adminPasswordHash = await bcrypt.hash("Admin123!", 10);

const student = await User.create({
  username: "e2e-student",
  email: "student@e2e.local",
  passwordHash,
  name: "E2E Student",
  role: ROLES.STUDENT,
  isActive: true,
});

await StudentProfile.create({
  user: student.id,
  fullName: "E2E Student",
  phone: "9876543210",
  parentPhone: "9123456780",
  permanentAddress: "123 MG Road",
  enrollmentNumber: "E2E2026001",
  department: "Computer Science",
  year: 3,
  hostelBlock: "Boys Hostel A",
  roomNumber: "214",
  parentName: "E2E Parent",
  livePhoto: { url: "https://example.com/e2e-photo.jpg" },
  hostelCertificate: { url: "https://example.com/e2e-certificate.pdf" },
});

await User.create({
  username: "e2e-security",
  email: "security@e2e.local",
  passwordHash: securityPasswordHash,
  name: "E2E Security",
  role: ROLES.SECURITY,
  isActive: true,
});

await User.create({
  username: "e2e-admin",
  email: "admin@e2e.local",
  passwordHash: adminPasswordHash,
  name: "E2E Admin",
  role: ROLES.ADMIN,
  isActive: true,
});

await disconnectDatabase();

await import("../src/server.js");
