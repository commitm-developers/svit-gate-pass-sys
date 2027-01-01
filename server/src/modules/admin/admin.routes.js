import { Router } from "express";
import { ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { protectRoute } from "../../middleware/rbac.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import {
  createSecurity,
  deactivateSecurity,
  decideGatePass,
  getSecurityDetail,
  getStudentDetail,
  listGatePassRequests,
  listSecurity,
  listStudents,
  resetSecurityPasswordHandler,
  verifyStudent,
  viewStudentDocument,
} from "./admin.controller.js";
import {
  createSecuritySchema,
  decideGatePassSchema,
  gatePassIdParamSchema,
  resetSecurityPasswordSchema,
  securityIdParamSchema,
  studentDocumentParamSchema,
  studentIdParamSchema,
  verifyStudentSchema,
} from "./admin.validator.js";

const router = Router();

router.use(...protectRoute(authenticate, ROLES.ADMIN));

router.post("/security", validate(createSecuritySchema), createSecurity);
router.get("/security", listSecurity);
router.get("/security/:id", validate(securityIdParamSchema, "params"), getSecurityDetail);
router.post(
  "/security/:id/reset-password",
  validate(securityIdParamSchema, "params"),
  validate(resetSecurityPasswordSchema),
  resetSecurityPasswordHandler,
);
router.patch(
  "/security/:id/deactivate",
  validate(securityIdParamSchema, "params"),
  deactivateSecurity,
);

router.get("/students", listStudents);
router.get("/students/:id", validate(studentIdParamSchema, "params"), getStudentDetail);
router.get(
  "/students/:id/documents/:docType",
  validate(studentDocumentParamSchema, "params"),
  viewStudentDocument,
);
router.patch(
  "/students/:id/verification",
  validate(studentIdParamSchema, "params"),
  validate(verifyStudentSchema),
  verifyStudent,
);

router.get("/gate-passes", listGatePassRequests);
router.patch(
  "/gate-passes/:id/decision",
  validate(gatePassIdParamSchema, "params"),
  validate(decideGatePassSchema),
  decideGatePass,
);

export default router;
