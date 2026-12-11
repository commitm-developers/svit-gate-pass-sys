import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import bcrypt from "bcrypt";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { PASS_STATUSES } from "../../src/constants/passStatus.js";
import { ROLES } from "../../src/constants/roles.js";
import { User } from "../../src/modules/auth/user.model.js";
import { GatePass } from "../../src/modules/gate-passes/gatePass.model.js";
import { StudentProfile } from "../../src/modules/students/studentProfile.model.js";
import { seedDemoData } from "../../seeds/seedDemo.js";

describe("seedDemoData (QA-04)", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
    await StudentProfile.syncIndexes();
    await GatePass.syncIndexes();
  }, 180_000);

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it("creates demo admin, security and students with complete profiles", async () => {
    const result = await seedDemoData();

    expect(result.admin.role).toBe(ROLES.ADMIN);
    expect(result.security.role).toBe(ROLES.SECURITY);
    expect(result.students).toHaveLength(3);
    expect(result.students.every((student) => student.role === ROLES.STUDENT)).toBe(true);

    const profiles = await StudentProfile.find({
      user: { $in: result.students.map((student) => student.id) },
    }).lean();
    expect(profiles).toHaveLength(3);
    expect(profiles.every((profile) => profile.isComplete)).toBe(true);

    // Demo passwords verify against the stored hashes.
    const studentUser = await User.findOne({ email: "student1@demo.local" }).select(
      "+passwordHash",
    );
    expect(await bcrypt.compare("Demo1234!", studentUser.passwordHash)).toBe(true);
  });

  it("includes passes in every status", async () => {
    await seedDemoData();

    const passes = await GatePass.find({}).select("passNumber status").lean();
    const statuses = new Set(passes.map((pass) => pass.status));

    expect(statuses).toEqual(new Set(Object.values(PASS_STATUSES)));
    expect(passes).toHaveLength(6);
  });

  it("is safe to re-run without duplicating users or passes", async () => {
    const first = await seedDemoData();
    const second = await seedDemoData();

    expect(second.admin.id).toBe(first.admin.id);
    expect(second.students.map((s) => s.id)).toEqual(first.students.map((s) => s.id));

    expect(await User.countDocuments({ email: /@demo\.local$/ })).toBe(5);
    expect(await StudentProfile.countDocuments({})).toBe(3);
    expect(await GatePass.countDocuments({})).toBe(6);
    expect(second.generatedPassQrToken).toBeTruthy();
    expect(second.generatedPass.passNumber).toBe("GP-DEMO-001");
  });
});
