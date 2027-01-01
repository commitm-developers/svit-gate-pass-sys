import { pathToFileURL } from "node:url";
import bcrypt from "bcrypt";
import { z } from "zod";
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { env } from "../src/config/env.js";
import { ROLES } from "../src/constants/roles.js";
import { BCRYPT_SALT_ROUNDS } from "../src/modules/auth/auth.service.js";
import { User } from "../src/modules/auth/user.model.js";
import { logger } from "../src/utils/logger.js";

const adminSeedSchema = z.object({
  username: z
    .string({ error: "ADMIN_USERNAME is required" })
    .trim()
    .toLowerCase()
    .min(3, "ADMIN_USERNAME must be at least 3 characters")
    .max(30, "ADMIN_USERNAME must be at most 30 characters")
    .regex(
      /^[a-z0-9_.-]+$/,
      "ADMIN_USERNAME may only contain letters, numbers, dots, underscores, and hyphens",
    ),
  email: z
    .string({ error: "ADMIN_EMAIL is required" })
    .trim()
    .toLowerCase()
    .max(254, "ADMIN_EMAIL must be at most 254 characters")
    .email("ADMIN_EMAIL must be a valid email address"),
  password: z
    .string({ error: "ADMIN_PASSWORD is required" })
    .min(8, "ADMIN_PASSWORD must be at least 8 characters")
    .max(128, "ADMIN_PASSWORD must be at most 128 characters"),
  name: z.string().trim().max(100, "ADMIN_NAME must be at most 100 characters").optional(),
});

/**
 * Creates the initial admin user from env values if no admin exists yet.
 */
export async function seedAdmin(rawInput = env.admin) {
  const parsed = adminSeedSchema.safeParse({
    username: rawInput?.username || undefined,
    email: rawInput?.email || undefined,
    password: rawInput?.password || undefined,
    name: rawInput?.name || undefined,
  });

  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => issue.message).join("; ");
    throw new Error(`Invalid admin seed configuration: ${details}`);
  }

  const { username, email, password, name } = parsed.data;

  const existingAdmin = await User.findOne({ role: ROLES.ADMIN })
    .select("username email role isActive isEmailVerified")
    .lean();

  if (existingAdmin) {
    if (!existingAdmin.isEmailVerified) {
      await User.updateOne({ _id: existingAdmin._id }, { $set: { isEmailVerified: true } });
    }
    return {
      created: false,
      reason: "Admin account already exists",
      user: { ...existingAdmin, isEmailVerified: true },
    };
  }

  const conflictingUser = await User.findOne({ $or: [{ email }, { username }] })
    .select("email username")
    .lean();

  if (conflictingUser) {
    throw new Error("Cannot seed admin: ADMIN_EMAIL or ADMIN_USERNAME is already in use");
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
  const admin = await User.create({
    username,
    email,
    passwordHash,
    ...(name !== undefined ? { name } : {}),
    role: ROLES.ADMIN,
    isActive: true,
    isEmailVerified: true,
  });

  return { created: true, user: admin.toJSON() };
}

async function runCli() {
  await connectDatabase();
  try {
    const result = await seedAdmin();
    if (result.created) {
      logger.info(
        { username: result.user.username, email: result.user.email },
        "Admin user seeded",
      );
    } else {
      logger.info({ email: result.user.email }, result.reason);
    }
  } finally {
    await disconnectDatabase();
  }
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  runCli().catch((error) => {
    logger.error({ err: error }, "Admin seed failed");
    process.exitCode = 1;
  });
}
