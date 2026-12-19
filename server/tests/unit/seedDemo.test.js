import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import bcrypt from "bcrypt";
import { seedDemo } from "../../seeds/seedDemo.js";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { PASS_STATUS_VALUES, PASS_STATUSES } from "../../src/constants/passStatus.js";
import { ROLES } from "../../src/constants/roles.js";
import { User } from "../../src/modules/auth/user.model.js";
import { GatePass } from "../../src/modules/gate-passes/gatePass.model.js";
import { verifyQrToken } from "../../src/modules/gate-passes/qr.service.js";
import { ScanLog } from "../../src/modules/gate-passes/scanLog.model.js";
import { StaffProfile } from "../../src/modules/staff-profile/staffProfile.model.js";
import { StudentProfile } from "../../src/modules/students/studentProfile.model.js";

describe("seedDemo (QA-04)", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
    await StudentProfile.syncIndexes();
    await StaffProfile.syncIndexes();
    await GatePass.syncIndexes();
    await ScanLog.syncIndexes();
  }, 180_000);

  afterEach(async () => {
    await ScanLog.deleteMany({});
    await GatePass.deleteMany({});
    await StudentProfile.deleteMany({});
    await StaffProfile.deleteMany({});
    await User.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it("creates demo admin, security staff, complete verified students, and passes in every status", async () => {
    const testPassword = "TestDemoPassword123";
    const result = await seedDemo({ password: testPassword });

    expect(result.users).toEqual({ created: 8, existing: 0 });
    expect(result.passes).toEqual({ created: 7, existing: 0 });
    expect(result.scanLogs.created).toBe(6);

    expect(await User.countDocuments({ role: ROLES.ADMIN })).toBe(1);
    expect(await User.countDocuments({ role: ROLES.SECURITY })).toBe(1);
    expect(await User.countDocuments({ role: ROLES.STUDENT })).toBe(6);
    expect(
      await StudentProfile.countDocuments({ isComplete: true, verificationStatus: "VERIFIED" }),
    ).toBe(6);
    expect(await StaffProfile.countDocuments({})).toBe(2);

    const security = await User.findOne({ username: "demo_security" }).select("+passwordHash");
    expect(await bcrypt.compare(testPassword, security.passwordHash)).toBe(true);

    const passes = await GatePass.find({}).select("+qrToken").lean();
    const statuses = new Set(passes.map((pass) => pass.status));
    for (const status of PASS_STATUS_VALUES) {
      expect(statuses.has(status), `missing seeded status ${status}`).toBe(true);
    }

    const generated = passes.find((pass) => pass.status === PASS_STATUSES.GENERATED);
    expect(generated.qrToken).toBeTruthy();
    expect(verifyQrToken(generated.qrToken).passId).toBe(String(generated._id));
  });

  it("is idempotent when re-run and preserves an existing admin account", async () => {
    const existingAdmin = await User.create({
      username: "real_admin",
      email: "real.admin@svit.edu.in",
      passwordHash: "existing-admin-hash",
      name: "Existing Admin",
      role: ROLES.ADMIN,
      isActive: true,
    });

    const first = await seedDemo({ password: "TestDemoPassword123" });
    expect(first.users).toEqual({ created: 7, existing: 1 });
    expect(first.passes).toEqual({ created: 7, existing: 0 });
    expect(first.accounts.admin).toBe(existingAdmin.email);

    const second = await seedDemo({ password: "TestDemoPassword123" });
    expect(second.users).toEqual({ created: 0, existing: 8 });
    expect(second.passes).toEqual({ created: 0, existing: 7 });
    expect(second.scanLogs.created).toBe(0);

    expect(await User.countDocuments({ role: ROLES.ADMIN })).toBe(1);
    expect(await User.countDocuments({})).toBe(8);
    expect(await GatePass.countDocuments({})).toBe(7);
    expect(await ScanLog.countDocuments({})).toBe(6);
  });

  it("refuses to run in production unless allowProduction is explicitly true", async () => {
    await expect(
      seedDemo({ password: "TestDemoPassword123", isProduction: true }),
    ).rejects.toThrow("Refusing to run demo seed in production environment");

    expect(await User.countDocuments({})).toBe(0);
    expect(await GatePass.countDocuments({})).toBe(0);
  });
});

