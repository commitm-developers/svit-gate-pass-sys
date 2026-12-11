import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import { getMe, login, logout, register } from "./auth.controller.js";
import { loginRateLimiter, registerRateLimiter } from "./auth.rateLimit.js";
import { loginSchema, registerSchema } from "./auth.validator.js";

const router = Router();

router.post("/register", registerRateLimiter, validate(registerSchema), register);
router.post("/login", loginRateLimiter, validate(loginSchema), login);
router.get("/me", authenticate, getMe);
// Logout only clears the caller's own cookie, so it stays idempotent
// even when the session token has already expired.
router.post("/logout", logout);

export default router;
