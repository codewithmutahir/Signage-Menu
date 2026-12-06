export class DataError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "DataError";
    this.status = status;
  }
}

const INTERNAL_ERROR_CODES = new Set([
  "42501", // insufficient privilege
  "42703", // undefined column
  "42P01", // undefined table
  "23503", // foreign key
  "23505", // unique violation
  "PGRST116",
  "PGRST204",
  "PGRST205",
]);

function looksInternal(message: string): boolean {
  return /row-level security|violates|permission denied|jwt|postgres|pgrst|storage\.objects|duplicate key|foreign key|supabase|stack|exception|column .+ does not exist|relation .+ does not exist|undefined_(table|column)|schema cache|could not find|syntax error|invalid input/i.test(
    message,
  );
}

/** Safe message for the browser. Never forward raw database/Storage text. */
export function databaseMessage(error: { message?: string; code?: string } | null, fallback: string): string {
  const message = error?.message?.trim() ?? "";
  if (!message || looksInternal(message) || (error?.code && INTERNAL_ERROR_CODES.has(error.code))) {
    return fallback;
  }
  return message.slice(0, 180);
}

export function throwDatabaseError(error: { message?: string; code?: string } | null, fallback: string): void {
  if (!error) return;
  const forbidden =
    error.code === "42501" || /row-level security|permission denied|not authorized/i.test(error.message ?? "");
  const status = forbidden ? 403 : 400;
  if (error.message) console.error(error.message);
  // Always prefer the staff-safe fallback. Postgres / PostgREST wording must not reach the browser.
  throw new DataError(status, fallback);
}

export function storageFailure(error: { message?: string } | null, fallback: string): DataError {
  if (error?.message) console.error(error.message);
  const status = /row-level security|not authorized|policy/i.test(error?.message ?? "") ? 403 : 502;
  return new DataError(status, fallback);
}
