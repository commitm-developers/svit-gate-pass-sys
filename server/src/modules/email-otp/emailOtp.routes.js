import { Router } from "express";
import { validate } from "../../middleware/validate.middleware.js";
import { sendOtp, verifyOtp } from "./emailOtp.controller.js";
import { sendOtpRateLimiter, verifyOtpRateLimiter } from "./emailOtp.rateLimit.js";
import { sendOtpSchema, verifyOtpSchema } from "./emailOtp.validator.js";

const router = Router();

router.post("/send-otp", sendOtpRateLimiter, validate(sendOtpSchema), sendOtp);
router.post("/verify-otp", verifyOtpRateLimiter, validate(verifyOtpSchema), verifyOtp);

export default router;
