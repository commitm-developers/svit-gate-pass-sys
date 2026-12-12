import { Router } from "express";
import { ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { uploadPhoto } from "../../middleware/upload.middleware.js";
import { protectRoute } from "../../middleware/rbac.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import {
  getStaffProfile,
  updateStaffProfile,
  uploadIdCardPhoto,
} from "./staffProfile.controller.js";
import { updateStaffProfileSchema } from "./staffProfile.validator.js";

const router = Router();

// Security and admin staff only; every handler is scoped to the
// caller's own profile via the token (req.user from authenticate).
router.use(...protectRoute(authenticate, ROLES.SECURITY, ROLES.ADMIN));

router.get("/", getStaffProfile);
router.put("/", validate(updateStaffProfileSchema), updateStaffProfile);
router.post("/id-card-photo", uploadPhoto, uploadIdCardPhoto);

export default router;
