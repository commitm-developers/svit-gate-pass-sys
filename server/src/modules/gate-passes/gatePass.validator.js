import { z } from "zod";

// Untouched form fields arrive as ""; treat them as unset (see env.js).
const emptyToUndefined = (value) => (value === "" ? undefined : value);

// Create-pass request. `outTime` is when the student leaves campus
// (pass validFrom) and `inTime` is when they are expected back
// (expectedReturnAt). The QR validity end (validTo) is derived in the
// service, not sent by the client.
export const createPassSchema = z
  .object({
    purpose: z.preprocess(
      emptyToUndefined,
      z.string().trim().max(500, "Purpose must be at most 500 characters").optional(),
    ),
    outTime: z.coerce
      .date({ error: "Out time must be a valid date" })
      .refine((date) => date.getTime() > Date.now(), {
        message: "Out time must be in the future",
      }),
    inTime: z.coerce.date({ error: "In time must be a valid date" }),
  })
  .refine((data) => data.inTime.getTime() > data.outTime.getTime(), {
    message: "In time must be after out time",
    path: ["inTime"],
  });
