import { Router } from "express";
import { getQrConfig } from "./settings.controller.js";

const router = Router();

// Public timing configuration; contains no secrets or personal data.
router.get("/qr", getQrConfig);

export default router;
