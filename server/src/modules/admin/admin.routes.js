import { Router } from "express";
import { ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { protectRoute } from "../../middleware/rbac.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import {
  createSecurity,
  deactivateSecurity,
  getStudentDetail,
  listSecurity,
  listStudents,
  verifyStudent,
} from "./admin.controller.js";
import {
  createSecuritySchema,
  securityIdParamSchema,
  studentIdParamSchema,
  verifyStudentSchema,
} from "./admin.validator.js";

const router = Router();

router.use(...protectRoute(authenticate, ROLES.ADMIN));

router.post("/security", validate(createSecuritySchema), createSecurity);
router.get("/security", listSecurity);
router.patch(
  "/security/:id/deactivate",
  validate(securityIdParamSchema, "params"),
  deactivateSecurity,
);

router.get("/students", listStudents);
router.get("/students/:id", validate(studentIdParamSchema, "params"), getStudentDetail);
router.patch(
  "/students/:id/verification",
  validate(studentIdParamSchema, "params"),
  validate(verifyStudentSchema),
  verifyStudent,
);

export default router;
