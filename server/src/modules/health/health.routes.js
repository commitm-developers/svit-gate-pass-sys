import { Router } from "express";
import { isDatabaseConnected } from "../../config/database.js";

const router = Router();

router.get("/", (_req, res) => {
  const connected = isDatabaseConnected();
  res.status(connected ? 200 : 503).json({
    status: connected ? "ok" : "unavailable",
    database: connected ? "connected" : "disconnected",
  });
});

export default router;
