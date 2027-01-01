import { Router } from "express";
import { ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { protectRoute } from "../../middleware/rbac.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";

import {
  uploadCertificate,
  uploadFeeReceipt,
  uploadPhoto,
} from "../../middleware/upload.middleware.js";

import {
  getProfile,
  submitProfileVerification,
  updateProfile,
  uploadFeeReceiptFile,
  uploadHostelCertificate,
  uploadLivePhoto,
  viewOwnDocument,
} from "./student.controller.js";

import { studentDocumentParamSchema, updateProfileSchema } from "./student.validator.js";

const router = Router();

router.use(...protectRoute(authenticate, ROLES.STUDENT));

router.get("/", getProfile);
router.put("/", validate(updateProfileSchema), updateProfile);

router.post("/photo", uploadPhoto, uploadLivePhoto);
router.post("/certificate", uploadCertificate, uploadHostelCertificate);
router.post("/fee-receipt", uploadFeeReceipt, uploadFeeReceiptFile);
router.post("/submit-verification", submitProfileVerification);
router.get("/documents/:docType", validate(studentDocumentParamSchema, "params"), viewOwnDocument);

export default router;
