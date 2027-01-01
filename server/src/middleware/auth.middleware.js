import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { ERROR_CODES } from "../constants/errorCodes.js";
import { ROLES } from "../constants/roles.js";
import { AUTH_COOKIE_NAME, JWT_ALGORITHM } from "../modules/auth/auth.service.js";
import { User } from "../modules/auth/user.model.js";
import { AppError } from "../utils/AppError.js";

export function parseCookies(cookieHeader) {
  if (!cookieHeader || typeof cookieHeader !== "string") {
    return {};
  }

  const cookies = {};
  for (const pair of cookieHeader.split(";")) {
    const separatorIndex = pair.indexOf("=");
    if (separatorIndex === -1) continue;

    const key = pair.slice(0, separatorIndex).trim();
    const rawValue = pair.slice(separatorIndex + 1).trim();
    if (!key) continue;

    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch {
      cookies[key] = rawValue;
    }
  }

  return cookies;
}

/**
 * Verifies the httpOnly auth JWT cookie and populates `req.user`.
 */
export async function authenticate(req, _res, next) {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[AUTH_COOKIE_NAME];

    if (!token) {
      return next(new AppError(401, ERROR_CODES.UNAUTHORIZED, "Authentication required"));
    }

    const decoded = jwt.verify(token, env.jwtSecret, { algorithms: [JWT_ALGORITHM] });
    if (!decoded?.sub) {
      return next(new AppError(401, ERROR_CODES.UNAUTHORIZED, "Invalid token"));
    }

    const user = await User.findById(decoded.sub);
    if (!user) {
      return next(new AppError(401, ERROR_CODES.UNAUTHORIZED, "Authentication required"));
    }

    if (!user.isActive) {
      return next(
        new AppError(
          403,
          ERROR_CODES.FORBIDDEN,
          "Account is inactive. Please contact an administrator.",
        ),
      );
    }

    const tokenVersion = decoded.tokenVersion ?? 0;
    const userTokenVersion = user.tokenVersion ?? 0;
    if (tokenVersion !== userTokenVersion) {
      return next(new AppError(401, ERROR_CODES.UNAUTHORIZED, "Session has been revoked"));
    }

    if (env.enableEmailOtp && user.role === ROLES.STUDENT && !user.isEmailVerified) {
      return next(
        new AppError(
          403,
          ERROR_CODES.EMAIL_NOT_VERIFIED,
          "Please verify your email before logging in",
        ),
      );
    }

    req.user = user.toJSON();
    return next();
  } catch (error) {
    return next(error);
  }
}
