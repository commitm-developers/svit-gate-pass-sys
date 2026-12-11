import { Router } from "express";
import { ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { protectRoute } from "../../middleware/rbac.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import { getProfile, updateProfile } from "./profile.controller.js";
import { updateProfileSchema } from "./profile.validator.js";

const router = Router();

// Only students have a StudentProfile, and only their own (the service
// scopes every query to req.user.id). Admin/security profile access is
// covered by later issues (PROF-BE-03 / PROF-BE-04).
router.use(...protectRoute(authenticate, ROLES.STUDENT));

router.get("/", getProfile);
router.put("/", validate(updateProfileSchema), updateProfile);

export default router;
