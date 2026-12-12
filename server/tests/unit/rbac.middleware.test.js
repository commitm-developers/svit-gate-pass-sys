import express from "express";
import request from "supertest";
import { describe, it, expect } from "vitest";
import { ERROR_CODES } from "../../src/constants/errorCodes.js";
import { ROLES, ROLE_VALUES } from "../../src/constants/roles.js";
import { errorHandler } from "../../src/middleware/errorHandler.js";
import {
  allowRoles,
  protectRoute,
  requireAdmin,
  requireRoles,
  requireSecurity,
  requireStaff,
  requireStudent,
} from "../../src/middleware/rbac.middleware.js";
import { AppError } from "../../src/utils/AppError.js";

function buildTestApp(middleware, mockUser) {
  const app = express();
  app.use((req, _res, next) => {
    if (mockUser !== undefined) {
      req.user = mockUser;
    }
    next();
  });
  app.get("/protected", middleware, (_req, res) => {
    res.status(200).json({ success: true, data: { ok: true } });
  });
  app.use(errorHandler);
  return app;
}

describe("allowRoles middleware", () => {
  it("returns 401 UNAUTHORIZED when user is not logged in (req.user missing)", async () => {
    const app = buildTestApp(allowRoles(ROLES.STUDENT));
    const res = await request(app).get("/protected");

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: ERROR_CODES.UNAUTHORIZED,
        message: "Authentication required",
      },
    });
  });

  it("returns 403 FORBIDDEN when req.user has no role", async () => {
    const app = buildTestApp(allowRoles(ROLES.STUDENT), { id: "u1" });
    const res = await request(app).get("/protected");

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe(ERROR_CODES.FORBIDDEN);
  });

  it.each(ROLE_VALUES)("allows %s when route requires that single role", async (role) => {
    const app = buildTestApp(allowRoles(role), { id: "u1", role });
    const res = await request(app).get("/protected");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { ok: true } });
  });

  it.each([
    { allowed: ROLES.STUDENT, actual: ROLES.SECURITY },
    { allowed: ROLES.STUDENT, actual: ROLES.ADMIN },
    { allowed: ROLES.SECURITY, actual: ROLES.STUDENT },
    { allowed: ROLES.SECURITY, actual: ROLES.ADMIN },
    { allowed: ROLES.ADMIN, actual: ROLES.STUDENT },
    { allowed: ROLES.ADMIN, actual: ROLES.SECURITY },
  ])(
    "returns 403 FORBIDDEN when route requires $allowed but user is $actual",
    async ({ allowed, actual }) => {
      const app = buildTestApp(allowRoles(allowed), { id: "u1", role: actual });
      const res = await request(app).get("/protected");

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe(ERROR_CODES.FORBIDDEN);
    },
  );

  it("supports multiple roles via variadic args or array", async () => {
    const variadicApp = buildTestApp(allowRoles(ROLES.SECURITY, ROLES.ADMIN), {
      id: "u1",
      role: ROLES.SECURITY,
    });
    expect((await request(variadicApp).get("/protected")).status).toBe(200);

    const arrayApp = buildTestApp(allowRoles([ROLES.SECURITY, ROLES.ADMIN]), {
      id: "u2",
      role: ROLES.ADMIN,
    });
    expect((await request(arrayApp).get("/protected")).status).toBe(200);

    const deniedApp = buildTestApp(allowRoles(ROLES.SECURITY, ROLES.ADMIN), {
      id: "u3",
      role: ROLES.STUDENT,
    });
    expect((await request(deniedApp).get("/protected")).status).toBe(403);
  });

  it("fails fast at setup time when no roles or invalid roles are provided", () => {
    expect(() => allowRoles()).toThrow("allowRoles requires at least one role");
    expect(() => allowRoles([])).toThrow("allowRoles requires at least one role");
    expect(() => allowRoles("superuser")).toThrow("Invalid role: superuser");
    expect(() => allowRoles(ROLES.ADMIN, "warden")).toThrow("Invalid role: warden");
  });
});

describe("protected route helpers", () => {
  it("exports requireRoles as an alias of allowRoles", () => {
    expect(requireRoles).toBe(allowRoles);
  });

  it.each([
    { name: "requireStudent", middleware: requireStudent, allowed: [ROLES.STUDENT] },
    { name: "requireSecurity", middleware: requireSecurity, allowed: [ROLES.SECURITY] },
    { name: "requireAdmin", middleware: requireAdmin, allowed: [ROLES.ADMIN] },
    { name: "requireStaff", middleware: requireStaff, allowed: [ROLES.SECURITY, ROLES.ADMIN] },
  ])("$name enforces its expected role(s)", async ({ middleware, allowed }) => {
    const unauthApp = buildTestApp(middleware);
    expect((await request(unauthApp).get("/protected")).status).toBe(401);

    for (const role of ROLE_VALUES) {
      const app = buildTestApp(middleware, { id: "u1", role });
      const res = await request(app).get("/protected");
      expect(res.status).toBe(allowed.includes(role) ? 200 : 403);
    }
  });

  it("protectRoute composes auth middleware and role check", async () => {
    const fakeAuth = (req, _res, next) => {
      const roleHeader = req.get("x-test-role");
      if (!roleHeader) {
        return next(new AppError(401, ERROR_CODES.UNAUTHORIZED, "Not logged in"));
      }
      req.user = { id: "u1", role: roleHeader };
      return next();
    };

    const app = express();
    app.get("/staff", protectRoute(fakeAuth, ROLES.SECURITY, ROLES.ADMIN), (_req, res) => {
      res.status(200).json({ success: true, data: { access: "granted" } });
    });
    app.use(errorHandler);

    const unauthRes = await request(app).get("/staff");
    expect(unauthRes.status).toBe(401);

    const studentRes = await request(app).get("/staff").set("x-test-role", ROLES.STUDENT);
    expect(studentRes.status).toBe(403);

    const securityRes = await request(app).get("/staff").set("x-test-role", ROLES.SECURITY);
    expect(securityRes.status).toBe(200);

    const adminRes = await request(app).get("/staff").set("x-test-role", ROLES.ADMIN);
    expect(adminRes.status).toBe(200);
  });

  it("protectRoute throws if authMiddleware is not a function or roles are invalid", () => {
    expect(() => protectRoute(null, ROLES.ADMIN)).toThrow(
      "protectRoute requires an authentication middleware function",
    );
    expect(() => protectRoute(() => {})).toThrow("allowRoles requires at least one role");
    expect(() => protectRoute(() => {}, "invalid")).toThrow("Invalid role: invalid");
  });
});
