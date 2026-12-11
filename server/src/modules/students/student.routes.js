import { Router } from "express";
import { ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { protectRoute } from "../../middleware/rbac.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import { getProfile, updateProfile } from "./student.controller.js";
import { updateProfileSchema } from "./student.validator.js";

const router = Router();

router.use(...protectRoute(authenticate, ROLES.STUDENT));

router.get("/", getProfile);
router.put("/", validate(updateProfileSchema), updateProfile);

export default router;
