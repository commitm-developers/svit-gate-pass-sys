import { Router } from "express";
import { ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { protectRoute } from "../../middleware/rbac.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import { scanRateLimiter } from "../auth/auth.rateLimit.js";
import { cancelPass, createPass, getPass, listPasses } from "./gatePass.controller.js";
import { createPassSchema, passIdParamSchema } from "./gatePass.validator.js";
import { confirmEntry, confirmExit, searchPass, verifyPass } from "./scan.controller.js";
import { searchPassSchema, verifyPassSchema } from "./scan.validator.js";

const router = Router();

// Verify is registered before the student-only guard below: only
// security and admin may scan (SCAN-BE-01). It is read-only — status
// changes happen in the confirm exit/entry endpoints (SCAN-BE-02/03).
router.post(
  "/verify",
  ...protectRoute(authenticate, ROLES.SECURITY, ROLES.ADMIN),
  scanRateLimiter,
  validate(verifyPassSchema),
  verifyPass,
);
router.post(
  "/verify/exit",
  ...protectRoute(authenticate, ROLES.SECURITY, ROLES.ADMIN),
  scanRateLimiter,
  validate(verifyPassSchema),
  confirmExit,
);
router.post(
  "/verify/entry",
  ...protectRoute(authenticate, ROLES.SECURITY, ROLES.ADMIN),
  scanRateLimiter,
  validate(verifyPassSchema),
  confirmEntry,
);
router.post(
  "/verify/search",
  ...protectRoute(authenticate, ROLES.SECURITY, ROLES.ADMIN),
  scanRateLimiter,
  validate(searchPassSchema),
  searchPass,
);

// Students create passes only for themselves (req.user.id scopes the
// service).
router.post(
  "/",
  ...protectRoute(authenticate, ROLES.STUDENT),
  validate(createPassSchema),
  createPass,
);

// List/detail (GP-BE-04): students are scoped to their own passes in
// the service; security/admin see the staff-wide view.
router.get(
  "/",
  ...protectRoute(authenticate, ROLES.STUDENT, ROLES.SECURITY, ROLES.ADMIN),
  listPasses,
);
router.get(
  "/:id",
  ...protectRoute(authenticate, ROLES.STUDENT, ROLES.SECURITY, ROLES.ADMIN),
  validate(passIdParamSchema, "params"),
  getPass,
);

// Cancel (GP-BE-04): owning student or admin; GENERATED passes only
// (enforced by the state machine in the service).
router.post(
  "/:id/cancel",
  ...protectRoute(authenticate, ROLES.STUDENT, ROLES.ADMIN),
  validate(passIdParamSchema, "params"),
  cancelPass,
);

export default router;
