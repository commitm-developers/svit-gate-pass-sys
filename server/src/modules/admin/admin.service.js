import bcrypt from "bcrypt";
import { ERROR_CODES } from "../../constants/errorCodes.js";
import { ROLES } from "../../constants/roles.js";
import { AppError } from "../../utils/AppError.js";
import { BCRYPT_SALT_ROUNDS } from "../auth/auth.service.js";
import { User } from "../auth/user.model.js";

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
    { isActive: false },
    { returnDocument: "after" },
  );

  if (!user) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, "Security account not found");
  }

  return user.toJSON();
}
