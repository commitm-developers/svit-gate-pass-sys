import { Router } from "express";
import adminRoutes from "./admin/admin.routes.js";
import authRoutes from "./auth/auth.routes.js";
import healthRoutes from "./health/health.routes.js";

const router = Router();

router.use("/health", healthRoutes);
router.use("/auth", authRoutes);
router.use("/admin", adminRoutes);
// Later: router.use("/gate-passes", gatePassRoutes); ...

export default router;
