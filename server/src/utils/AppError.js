// Use this for errors we expect: new AppError(409, "ACTIVE_PASS_EXISTS", "You already have an active pass")
export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
