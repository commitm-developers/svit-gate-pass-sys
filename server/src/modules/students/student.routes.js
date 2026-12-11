import { Router } from "express";
import { ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { protectRoute } from "../../middleware/rbac.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import { uploadCertificate, uploadPhoto } from "../../middleware/upload.middleware.js";
import {
  getProfile,
  updateProfile,
  uploadHostelCertificate,
  uploadLivePhoto,
} from "./student.controller.js";
import { updateProfileSchema } from "./student.validator.js";

const router = Router();

router.use(...protectRoute(authenticate, ROLES.STUDENT));

router.get("/", getProfile);
router.put("/", validate(updateProfileSchema), updateProfile);
router.post("/photo", uploadPhoto, uploadLivePhoto);
router.post("/certificate", uploadCertificate, uploadHostelCertificate);

export default router;
