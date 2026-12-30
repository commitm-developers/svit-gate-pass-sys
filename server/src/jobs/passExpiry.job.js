import { env } from "../config/env.js";
import { ERROR_CODES } from "../constants/errorCodes.js";
import { PASS_STATUSES } from "../constants/passStatus.js";
import { GatePass } from "../modules/gate-passes/gatePass.model.js";
import { transitionPassStatusAtomically } from "../modules/gate-passes/passStateMachine.service.js";
import { logger } from "../utils/logger.js";

// Periodic pass lifecycle sweeper (GP-BE-05):
//   GENERATED passes past their QR validity window (validTo) -> EXPIRED
//   OUT passes past expected return time plus grace          -> OVERDUE
// Every move goes through the atomic state-machine transition, so a
// scan racing this job wins or loses cleanly per pass, and re-running
// the job is a no-op for passes it already moved (idempotent).
// Candidates are processed in bounded batches so a large backlog never
// loads every matching pass into memory at once.

export const EXPIRY_BATCH_SIZE = 100;

async function transitionCandidates(query, fromStatus, toStatus, now, batchSize) {
  let moved = 0;
  let skipped = 0;

  while (true) {
    const candidates = await GatePass.find(query)
      .select("_id")
      .sort({ _id: 1 })
      .limit(batchSize)
      .lean();
    if (candidates.length === 0) break;

    for (const candidate of candidates) {
      try {
        await transitionPassStatusAtomically(candidate._id, fromStatus, toStatus, { now });
        moved += 1;
      } catch (error) {
        if (error?.code !== ERROR_CODES.INVALID_STATUS_TRANSITION) {
          throw error;
        }
        // The pass changed state concurrently (e.g. a guard scan landed
        // first). That other transition stands; we just move on.
        skipped += 1;
        logger.warn(
          { err: error, passId: String(candidate._id), fromStatus, toStatus },
          "pass expiry job skipped a pass whose status changed concurrently",
        );
      }
    }
  }

  return { moved, skipped };
}

export async function expireAndOverduePasses({
  now = new Date(),
  graceMs = env.passOverdueGraceMs,
  batchSize = EXPIRY_BATCH_SIZE,
} = {}) {
  const overdueAfter = new Date(now.getTime() - graceMs);
  const limit = Number.isInteger(batchSize) && batchSize > 0 ? batchSize : EXPIRY_BATCH_SIZE;

  const expired = await transitionCandidates(
    {
      status: PASS_STATUSES.GENERATED,
      validTo: { $ne: null, $lte: now },
    },
    PASS_STATUSES.GENERATED,
    PASS_STATUSES.EXPIRED,
    now,
    limit,
  );

  const overdue = await transitionCandidates(
    {
      status: PASS_STATUSES.OUT,
      expectedReturnAt: { $ne: null, $lte: overdueAfter },
    },
    PASS_STATUSES.OUT,
    PASS_STATUSES.OVERDUE,
    now,
    limit,
  );

  const summary = {
    expired: expired.moved,
    overdue: overdue.moved,
    skipped: expired.skipped + overdue.skipped,
  };
  logger.info(summary, "pass expiry job completed");

  return summary;
}

// Runs `run` every intervalMs with no new dependencies (plain timer).
// Overlapping ticks are skipped, failures are logged (never crash the
// API process), and the timer is unref'd so it cannot keep shutdown
// hanging. Returns { tick, stop } — stop() is wired into server.js
// graceful shutdown.
export function startPassExpiryJob({
  intervalMs = env.passExpiryIntervalMs,
  run = expireAndOverduePasses,
} = {}) {
  let running = false;
  let stopped = false;

  const tick = async () => {
    if (running) {
      logger.warn("pass expiry job skipped a tick: previous run still in progress");
      return;
    }
    running = true;
    try {
      await run();
    } catch (error) {
      logger.error({ err: error }, "pass expiry job failed");
    } finally {
      running = false;
    }
  };

  const timer = setInterval(() => {
    tick();
  }, intervalMs);
  timer.unref?.();

  logger.info({ intervalMs }, "pass expiry job started");

  return {
    tick,
    stop() {
      if (stopped) {
        return;
      }
      stopped = true;
      clearInterval(timer);
      logger.info("pass expiry job stopped");
    },
  };
}
