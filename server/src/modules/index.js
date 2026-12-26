import { Router } from "express";
import adminRoutes from "./admin/admin.routes.js";
import authRoutes from "./auth/auth.routes.js";
import dashboardRoutes from "./dashboard/dashboard.routes.js";
import gatePassRoutes from "./gate-passes/gatePass.routes.js";
import healthRoutes from "./health/health.routes.js";
import settingsRoutes from "./settings/settings.routes.js";
import staffProfileRoutes from "./staff-profile/staffProfile.routes.js";
import studentRoutes from "./students/student.routes.js";

const router = Router();

router.use("/health", healthRoutes);
router.use("/auth", authRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/settings", settingsRoutes);
router.use("/admin", adminRoutes);
router.use("/profile", studentRoutes);
router.use("/gate-passes", gatePassRoutes);
router.use("/staff-profile", staffProfileRoutes);

export default router;
