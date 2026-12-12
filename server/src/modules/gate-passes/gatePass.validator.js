import { z } from "zod";
import { PASS_STATUS_VALUES } from "../../constants/passStatus.js";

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
    destination: z.preprocess(
      emptyToUndefined,
      z.string().trim().max(200, "Destination must be at most 200 characters").optional(),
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

const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

export const passIdParamSchema = z.object({
  id: z.string().regex(OBJECT_ID_PATTERN, "Invalid pass id"),
});

// List filters (GP-BE-04): optional status + created-date range,
// staff-only student filter, and pagination (defaults 1/20, max 100).
export const listPassQuerySchema = z
  .object({
    status: z.preprocess(emptyToUndefined, z.enum(PASS_STATUS_VALUES).optional()),
    from: z.preprocess(
      emptyToUndefined,
      z.coerce.date({ error: "From date must be a valid date" }).optional(),
    ),
    to: z.preprocess(
      emptyToUndefined,
      z.coerce.date({ error: "To date must be a valid date" }).optional(),
    ),
    student: z.preprocess(
      emptyToUndefined,
      z.string().regex(OBJECT_ID_PATTERN, "Invalid student id").optional(),
    ),
    page: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).default(1)),
    limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(100).default(20)),
  })
  .refine((data) => !data.from || !data.to || data.to.getTime() >= data.from.getTime(), {
    message: "To date must be on or after from date",
    path: ["to"],
  });
