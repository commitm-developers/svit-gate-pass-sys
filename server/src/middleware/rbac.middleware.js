import { ERROR_CODES } from "../constants/errorCodes.js";
import { ROLES, ROLE_VALUES } from "../constants/roles.js";
import { AppError } from "../utils/AppError.js";

const VALID_ROLES = new Set(ROLE_VALUES);

function normalizeAllowedRoles(roles) {
  const flattened = roles.flat();
  if (flattened.length === 0) {
    throw new Error("allowRoles requires at least one role");
  }

  const allowedRoles = new Set();
  for (const role of flattened) {
    if (!VALID_ROLES.has(role)) {
      throw new Error(`Invalid role: ${String(role)}`);
    }
    allowedRoles.add(role);
  }

  return allowedRoles;
}

/**
 * Enforces role-based access control on a route.
 * Expects upstream auth middleware to populate `req.user` with `{ role }`.
 * Default-deny: unauthenticated requests fail with 401, wrong roles with 403.
 */
export function allowRoles(...roles) {
  const allowedRoles = normalizeAllowedRoles(roles);

  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, ERROR_CODES.UNAUTHORIZED, "Authentication required"));
    }

    if (!req.user.role || !allowedRoles.has(req.user.role)) {
      return next(
        new AppError(
          403,
          ERROR_CODES.FORBIDDEN,
          "You do not have permission to access this resource",
        ),
      );
    }

    return next();
  };
}

export const requireRoles = allowRoles;

export const requireStudent = allowRoles(ROLES.STUDENT);
export const requireSecurity = allowRoles(ROLES.SECURITY);
export const requireAdmin = allowRoles(ROLES.ADMIN);
export const requireStaff = allowRoles(ROLES.SECURITY, ROLES.ADMIN);

/**
 * Composes an authentication middleware with an explicit RBAC role check.
 * Returns a middleware tuple ready to pass to Express route definitions.
 */
export function protectRoute(authMiddleware, ...roles) {
  if (typeof authMiddleware !== "function") {
    throw new Error("protectRoute requires an authentication middleware function");
  }

  return [authMiddleware, allowRoles(...roles)];
}
