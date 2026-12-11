import { Router } from "express";
import { validate } from "../../middleware/validate.middleware.js";
import { login, register } from "./auth.controller.js";
import { loginRateLimiter, registerRateLimiter } from "./auth.rateLimit.js";
import { loginSchema, registerSchema } from "./auth.validator.js";

const router = Router();

router.post("/register", registerRateLimiter, validate(registerSchema), register);
router.post("/login", loginRateLimiter, validate(loginSchema), login);

export default router;
