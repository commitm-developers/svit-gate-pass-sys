import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import {
  forgotPassword,
  getMe,
  login,
  logout,
  register,
  resetPassword,
} from "./auth.controller.js";
import {
  forgotPasswordRateLimiter,
  loginRateLimiter,
  registerRateLimiter,
  resetPasswordRateLimiter,
} from "./auth.rateLimit.js";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "./auth.validator.js";

const router = Router();

router.post("/register", registerRateLimiter, validate(registerSchema), register);
router.post("/login", loginRateLimiter, validate(loginSchema), login);
router.post(
  "/forgot-password",
  forgotPasswordRateLimiter,
  validate(forgotPasswordSchema),
  forgotPassword,
);
router.post(
  "/reset-password",
  resetPasswordRateLimiter,
  validate(resetPasswordSchema),
  resetPassword,
);
router.get("/me", authenticate, getMe);
// Logout only clears the caller's own cookie, so it stays idempotent
// even when the session token has already expired.
router.post("/logout", logout);

export default router;
