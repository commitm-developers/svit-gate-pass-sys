import { Router } from "express";
import adminRoutes from "./admin/admin.routes.js";
import authRoutes from "./auth/auth.routes.js";
import gatePassRoutes from "./gate-passes/gatePass.routes.js";
import healthRoutes from "./health/health.routes.js";
import profileRoutes from "./profile/profile.routes.js";

const router = Router();

router.use("/health", healthRoutes);
router.use("/auth", authRoutes);
router.use("/admin", adminRoutes);
router.use("/profile", profileRoutes);
router.use("/gate-passes", gatePassRoutes);

export default router;
