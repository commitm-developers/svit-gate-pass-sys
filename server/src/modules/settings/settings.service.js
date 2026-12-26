import { env } from "../../config/env.js";
import { IST_TIME_ZONE } from "../../utils/ist.js";

// Timing values the client must not hard-code. Fetched dynamically so
// operators can change them without rebuilding the frontend.
export function getQrSettings() {
  return {
    qrActivationDelayMs: env.qrActivationDelayMs,
    overdueGraceMs: env.passOverdueGraceMs,
    timeZone: IST_TIME_ZONE,
  };
}
