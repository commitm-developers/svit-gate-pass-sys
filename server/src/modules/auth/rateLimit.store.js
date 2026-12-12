import { RateLimitEntry } from "./rateLimit.model.js";

export function createMemoryRateLimitStore({ windowMs, now = () => Date.now() }) {
  const hits = new Map();

  const cleanupTimer = setInterval(() => {
    const currentTime = now();
    for (const [key, entry] of hits.entries()) {
      if (currentTime >= entry.resetAt) {
        hits.delete(key);
      }
    }
  }, windowMs);
  cleanupTimer.unref?.();

  return {
    increment(key, currentTime = now()) {
      const existing = hits.get(key);
      const entry =
        !existing || currentTime >= existing.resetAt
          ? { count: 0, resetAt: currentTime + windowMs }
          : existing;

      entry.count += 1;
      hits.set(key, entry);
      return { count: entry.count, resetAt: entry.resetAt };
    },
    reset() {
      hits.clear();
    },
  };
}

/**
 * MongoDB-backed fixed-window rate-limit store for multi-instance deployments.
 * Uses atomic aggregation-pipeline updates and a TTL index on `resetAt`.
 */
export function createMongoRateLimitStore({ prefix = "rl", windowMs, now = () => Date.now() }) {
  const scopedKey = (key) => `${prefix}:${key}`;

  async function increment(key, currentTime = now()) {
    const dbKey = scopedKey(key);
    const nowDate = new Date(currentTime);
    const nextResetAt = new Date(currentTime + windowMs);

    const pipeline = [
      {
        $set: {
          count: {
            $cond: [
              {
                $or: [{ $eq: [{ $type: "$resetAt" }, "missing"] }, { $lte: ["$resetAt", nowDate] }],
              },
              1,
              { $add: ["$count", 1] },
            ],
          },
          resetAt: {
            $cond: [
              {
                $or: [{ $eq: [{ $type: "$resetAt" }, "missing"] }, { $lte: ["$resetAt", nowDate] }],
              },
              nextResetAt,
              "$resetAt",
            ],
          },
        },
      },
    ];

    let doc;
    try {
      doc = await RateLimitEntry.findOneAndUpdate({ key: dbKey }, pipeline, {
        upsert: true,
        returnDocument: "after",
        updatePipeline: true,
      }).lean();
    } catch (error) {
      if (error?.code !== 11000) throw error;
      doc = await RateLimitEntry.findOneAndUpdate({ key: dbKey }, pipeline, {
        returnDocument: "after",
        updatePipeline: true,
      }).lean();
    }

    return {
      count: doc.count,
      resetAt: new Date(doc.resetAt).getTime(),
    };
  }

  async function reset() {
    await RateLimitEntry.deleteMany({ key: new RegExp(`^${prefix}:`) });
  }

  return { increment, reset };
}
