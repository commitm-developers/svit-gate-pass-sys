import bcrypt from "bcrypt";
import { ERROR_CODES } from "../../constants/errorCodes.js";
import { ROLES } from "../../constants/roles.js";
import { AppError } from "../../utils/AppError.js";
import { User } from "./user.model.js";

export const BCRYPT_SALT_ROUNDS = 10;

export async function registerStudent({ username, email, password, name }) {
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
    role: ROLES.STUDENT,
  });

  return user.toJSON();
}
