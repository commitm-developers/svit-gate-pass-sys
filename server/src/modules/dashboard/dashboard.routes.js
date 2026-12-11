import { Router } from "express";
import { ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { protectRoute } from "../../middleware/rbac.middleware.js";
import { getAdminSummary, getStudentStats } from "./dashboard.controller.js";

const router = Router();

router.get("/student/stats", ...protectRoute(authenticate, ROLES.STUDENT), getStudentStats);

router.get(
  "/admin/summary",
  ...protectRoute(authenticate, ROLES.SECURITY, ROLES.ADMIN),
  getAdminSummary,
);

export default router;
