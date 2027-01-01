import { Router } from "express";
import { env } from "../config/env.js";
import adminRoutes from "./admin/admin.routes.js";
import authRoutes from "./auth/auth.routes.js";
import dashboardRoutes from "./dashboard/dashboard.routes.js";
import emailOtpRoutes from "./email-otp/emailOtp.routes.js";
import gatePassRoutes from "./gate-passes/gatePass.routes.js";
import healthRoutes from "./health/health.routes.js";
import settingsRoutes from "./settings/settings.routes.js";
import staffProfileRoutes from "./staff-profile/staffProfile.routes.js";
import studentRoutes from "./students/student.routes.js";

const router = Router();

router.use("/health", healthRoutes);
router.use("/auth", authRoutes);
if (env.enableEmailOtp) {
  router.use("/auth/email-otp", emailOtpRoutes);
}
router.use("/admin", adminRoutes);
router.use("/profile", studentRoutes);
router.use("/gate-passes", gatePassRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/settings", settingsRoutes);
router.use("/staff-profile", staffProfileRoutes);

export default router;
