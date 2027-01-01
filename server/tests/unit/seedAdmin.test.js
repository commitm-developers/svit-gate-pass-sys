import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import bcrypt from "bcrypt";
import { seedAdmin } from "../../seeds/seedAdmin.js";
import { connectDatabase, disconnectDatabase } from "../../src/config/database.js";
import { ROLES } from "../../src/constants/roles.js";
import { User } from "../../src/modules/auth/user.model.js";

describe("seedAdmin", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri());
    await User.syncIndexes();
  }, 60_000);

  afterEach(async () => {
    await User.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  const validEnvAdmin = {
    username: "svit_admin",
    email: "admin@svit.edu.in",
    password: "AdminPassword123",
    name: "Hostel Admin",
  };

  it("creates the first admin user from env values with a bcrypt-hashed password", async () => {
    const result = await seedAdmin(validEnvAdmin);

    expect(result.created).toBe(true);
    expect(result.user).toMatchObject({
      username: "svit_admin",
      email: "admin@svit.edu.in",
      name: "Hostel Admin",
      role: ROLES.ADMIN,
      isActive: true,
      isEmailVerified: true,
    });
    expect(result.user.passwordHash).toBeUndefined();

    const stored = await User.findOne({ email: "admin@svit.edu.in" }).select("+passwordHash");
    expect(stored).not.toBeNull();
    expect(await bcrypt.compare(validEnvAdmin.password, stored.passwordHash)).toBe(true);
  });

  it("is idempotent and skips creation when an admin already exists", async () => {
    await seedAdmin(validEnvAdmin);
    const second = await seedAdmin({
      ...validEnvAdmin,
      username: "another_admin",
      email: "other@svit.edu.in",
    });

    expect(second.created).toBe(false);
    expect(second.reason).toBe("Admin account already exists");
    expect(await User.countDocuments({ role: ROLES.ADMIN })).toBe(1);
  });

  it("marks an existing unverified admin as email verified without creating a duplicate", async () => {
    await User.create({
      username: "old_admin",
      email: "oldadmin@svit.edu.in",
      passwordHash: "hashed",
      role: ROLES.ADMIN,
      isActive: true,
      isEmailVerified: false,
    });

    const result = await seedAdmin(validEnvAdmin);

    expect(result.created).toBe(false);
    expect(result.user.isEmailVerified).toBe(true);
    const stored = await User.findOne({ email: "oldadmin@svit.edu.in" }).lean();
    expect(stored.isEmailVerified).toBe(true);
  });

  it("throws a clear error when required admin env values are missing or invalid", async () => {
    await expect(seedAdmin({ username: "", email: "", password: "" })).rejects.toThrow(
      "Invalid admin seed configuration",
    );
    await expect(
      seedAdmin({ username: "adm", email: "not-an-email", password: "short" }),
    ).rejects.toThrow("Invalid admin seed configuration");
  });

  it("throws if ADMIN_EMAIL or ADMIN_USERNAME is already used by a non-admin account", async () => {
    await User.create({
      username: "svit_admin",
      email: "student@svit.edu.in",
      passwordHash: "hashed",
      role: ROLES.STUDENT,
    });

    await expect(seedAdmin(validEnvAdmin)).rejects.toThrow(
      "ADMIN_EMAIL or ADMIN_USERNAME is already in use",
    );
  });
});
