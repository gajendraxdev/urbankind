import type { ZodError } from "zod";

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(message: string, details?: unknown) {
  return new AppError(400, "validation", message, details);
}

export function unauthorized(message = "Sign in to continue.") {
  return new AppError(401, "unauthorized", message);
}

export function notFound(message: string) {
  return new AppError(404, "not_found", message);
}

export function conflict(message: string) {
  return new AppError(409, "conflict", message);
}

export function zodDetails(error: ZodError) {
  return {
    ...error.flatten(),
    issues: error.issues
      .slice(0, 50)
      .map((issue) => ({ path: issue.path, message: issue.message })),
  };
}
