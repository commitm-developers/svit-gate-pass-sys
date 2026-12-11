import { Router } from "express";
import { ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { protectRoute } from "../../middleware/rbac.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import { createPass } from "./gatePass.controller.js";
import { createPassSchema } from "./gatePass.validator.js";

const router = Router();

// Students create passes only for themselves (req.user.id scopes the
// service). List/detail/cancel endpoints follow in GP-BE-04.
router.use(...protectRoute(authenticate, ROLES.STUDENT));

router.post("/", validate(createPassSchema), createPass);

export default router;
