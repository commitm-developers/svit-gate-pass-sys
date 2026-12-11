import { Router } from "express";
import { ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { protectRoute } from "../../middleware/rbac.middleware.js";
import { getStudentStats } from "./dashboard.controller.js";

const router = Router();

router.get("/student/stats", ...protectRoute(authenticate, ROLES.STUDENT), getStudentStats);

export default router;
