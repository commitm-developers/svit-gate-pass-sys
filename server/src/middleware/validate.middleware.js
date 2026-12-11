/**
 * Validates `req[source]` against a Zod schema and replaces it with parsed output.
 * ZodErrors are forwarded to the central errorHandler, which returns 400 with field details.
 */
export function validate(schema, source = "body") {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      return next(result.error);
    }

    req[source] = result.data;
    return next();
  };
}
