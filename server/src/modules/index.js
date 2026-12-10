import { Router } from "express";
import healthRoutes from "./health/health.routes.js";

const router = Router();

router.use("/health", healthRoutes);
// Later: router.use("/auth", authRoutes); router.use("/gate-passes", gatePassRoutes); ...

export default router;
