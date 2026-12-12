import { Router } from "express";
import { ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { protectRoute } from "../../middleware/rbac.middleware.js";
import {
  exportGatePassesCsv,
  getAdminSummary,
  getCurrentlyOut,
  getStudentStats,
} from "./dashboard.controller.js";

const router = Router();

router.get("/student/stats", ...protectRoute(authenticate, ROLES.STUDENT), getStudentStats);

router.get(
  "/admin/summary",
  ...protectRoute(authenticate, ROLES.SECURITY, ROLES.ADMIN),
  getAdminSummary,
);

router.get(
  "/admin/currently-out",
  ...protectRoute(authenticate, ROLES.SECURITY, ROLES.ADMIN),
  getCurrentlyOut,
);

router.get("/admin/export.csv", ...protectRoute(authenticate, ROLES.ADMIN), exportGatePassesCsv);

export default router;
