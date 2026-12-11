import { Router } from "express";
import { ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { protectRoute } from "../../middleware/rbac.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import { createSecurity, deactivateSecurity, listSecurity } from "./admin.controller.js";
import { createSecuritySchema, securityIdParamSchema } from "./admin.validator.js";

const router = Router();

router.use(...protectRoute(authenticate, ROLES.ADMIN));

router.post("/security", validate(createSecuritySchema), createSecurity);
router.get("/security", listSecurity);
router.patch(
  "/security/:id/deactivate",
  validate(securityIdParamSchema, "params"),
  deactivateSecurity,
);

export default router;
