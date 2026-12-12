import { describe, it, expect, vi } from "vitest";
import { startPassExpiryJob } from "../../src/jobs/passExpiry.job.js";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe("startPassExpiryJob", () => {
  it("runs on its interval until stopped, then never again", async () => {
    const run = vi.fn().mockResolvedValue(undefined);
    const job = startPassExpiryJob({ intervalMs: 10, run });

    await sleep(55);
    job.stop();
    const callsAtStop = run.mock.calls.length;
    expect(callsAtStop).toBeGreaterThanOrEqual(2);

    await sleep(35);
    expect(run.mock.calls.length).toBe(callsAtStop);

    job.stop();
  });

  it("tick() runs the job once immediately and swallows failures", async () => {
    const run = vi.fn().mockRejectedValue(new Error("database unavailable"));
    const job = startPassExpiryJob({ intervalMs: 60_000, run });

    await expect(job.tick()).resolves.toBeUndefined();
    expect(run).toHaveBeenCalledTimes(1);

    job.stop();
  });

  it("skips a tick while the previous run is still in progress", async () => {
    let releaseRun;
    const run = vi.fn(
      () =>
        new Promise((resolve) => {
          releaseRun = resolve;
        }),
    );
    const job = startPassExpiryJob({ intervalMs: 60_000, run });

    const firstTick = job.tick();
    await job.tick();
    expect(run).toHaveBeenCalledTimes(1);

    releaseRun();
    await firstTick;

    const secondTick = job.tick();
    releaseRun();
    await secondTick;
    expect(run).toHaveBeenCalledTimes(2);

    job.stop();
  });
});
