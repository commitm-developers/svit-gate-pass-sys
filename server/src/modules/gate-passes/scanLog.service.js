import { logger } from "../../utils/logger.js";
import { ScanLog } from "./scanLog.model.js";

// Scan logging (SCAN-BE-04 + durability fix): every scan attempt must be
// recorded without blocking the guard. Writes are retried a few times
// immediately; if the database is still unavailable the entry is kept
// in an in-process retry queue and flushed on a short timer and before
// later writes. `recordScanLog` never throws into the scan flow.

const MAX_IMMEDIATE_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 25;
const QUEUE_RETRY_INTERVAL_MS = 1_000;

const pending = [];
let retryTimer = null;
let flushing = false;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function toDocument(entry) {
  return {
    pass: entry.passId || null,
    actor: entry.actorId,
    action: entry.action,
    result: entry.result,
    reason: entry.reason || "",
    passStatus: entry.passStatus || "",
    ipAddress: entry.ipAddress || "",
  };
}

async function persistWithRetry(doc) {
  let lastError = null;

  for (let attempt = 0; attempt < MAX_IMMEDIATE_ATTEMPTS; attempt += 1) {
    try {
      await ScanLog.create(doc);
      return true;
    } catch (error) {
      lastError = error;
      if (attempt < MAX_IMMEDIATE_ATTEMPTS - 1) {
        await wait(RETRY_BASE_DELAY_MS * 2 ** attempt);
      }
    }
  }

  logger.error(
    { err: lastError, action: doc.action, result: doc.result },
    "failed to record scan log; queued for retry",
  );
  return false;
}

function scheduleRetry() {
  if (retryTimer || pending.length === 0) return;

  retryTimer = setTimeout(async () => {
    retryTimer = null;
    await flushPendingScanLogs();
    if (pending.length > 0) {
      scheduleRetry();
    }
  }, QUEUE_RETRY_INTERVAL_MS);
  retryTimer.unref?.();
}

export function getPendingScanLogCount() {
  return pending.length;
}

// Attempts to drain queued entries oldest-first. Stops at the first
// failure so ordering is preserved and the timer can pick up later.
export async function flushPendingScanLogs() {
  if (flushing) return;
  flushing = true;
  try {
    while (pending.length > 0) {
      const doc = pending[0];
      const saved = await persistWithRetry(doc);
      if (!saved) break;
      pending.shift();
    }
  } finally {
    flushing = false;
  }
}

export async function recordScanLog(entry) {
  if (!entry?.actorId) return;

  const doc = toDocument(entry);

  if (pending.length > 0) {
    await flushPendingScanLogs();
  }

  const saved = await persistWithRetry(doc);
  if (!saved) {
    pending.push(doc);
    scheduleRetry();
  }
}
