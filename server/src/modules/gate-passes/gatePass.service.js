import { formatPassNumber, passNumberMonthKey } from "../../utils/passNumber.js";
import { GatePass } from "./gatePass.model.js";
import { PassCounter } from "./passCounter.model.js";

// Allocates the next pass number for the date's month (GP-YYMM-####).
// The monthly counter is bumped with an atomic $inc + upsert, so
// concurrent requests can never receive the same number; the unique
// index on GatePass.passNumber is the backstop.
export async function generatePassNumber(date = new Date()) {
  const monthKey = passNumberMonthKey(date);

  let counter;
  try {
    counter = await PassCounter.findOneAndUpdate(
      { monthKey },
      { $inc: { sequence: 1 } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  } catch (error) {
    // Two concurrent first-of-month upserts can both try to insert the
    // counter document; the loser gets a duplicate-key error. The
    // winner's document exists now, so retry as a plain $inc update.
    if (!error || error.code !== 11000) {
      throw error;
    }
    counter = await PassCounter.findOneAndUpdate(
      { monthKey },
      { $inc: { sequence: 1 } },
      { new: true },
    );
  }

  return formatPassNumber(date, counter.sequence);
}

// Convenience used by the create-pass API (GP-BE-02): build and save a
// GENERATED pass with a freshly allocated pass number.
export async function createGatePass({
  student,
  purpose = "",
  validFrom = null,
  validTo = null,
  expectedReturnAt = null,
}) {
  // The pass number's month is the issue month (today), even when the
  // pass is created in advance for a future validFrom date.
  const passNumber = await generatePassNumber();

  return GatePass.create({
    passNumber,
    student,
    purpose,
    validFrom,
    validTo,
    expectedReturnAt,
  });
}
