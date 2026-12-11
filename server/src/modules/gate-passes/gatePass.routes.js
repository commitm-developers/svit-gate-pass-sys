import { Router } from "express";
import { ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { protectRoute } from "../../middleware/rbac.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import { createPass } from "./gatePass.controller.js";
import { createPassSchema } from "./gatePass.validator.js";
import { confirmExit, verifyPass } from "./scan.controller.js";
import { verifyPassSchema } from "./scan.validator.js";

const router = Router();

// Verify is registered before the student-only guard below: only
// security and admin may scan (SCAN-BE-01). It is read-only — status
// changes happen in the confirm exit/entry endpoints (SCAN-BE-02/03).
router.post(
  "/verify",
  ...protectRoute(authenticate, ROLES.SECURITY, ROLES.ADMIN),
  validate(verifyPassSchema),
  verifyPass,
);
router.post(
  "/verify/exit",
  ...protectRoute(authenticate, ROLES.SECURITY, ROLES.ADMIN),
  validate(verifyPassSchema),
  confirmExit,
);

// Students create passes only for themselves (req.user.id scopes the
// service). List/detail/cancel endpoints follow in GP-BE-04.
router.use(...protectRoute(authenticate, ROLES.STUDENT));

router.post("/", validate(createPassSchema), createPass);

export default router;
