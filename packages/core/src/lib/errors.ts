import type { ClientErrorStatusCode, ServerErrorStatusCode } from 'hono/utils/http-status';

export type HttpErrorStatusCode = ClientErrorStatusCode | ServerErrorStatusCode;

export type HttpErrorOptions = {
  code?: string;
  details?: unknown;
  cause?: unknown;
};

export class HttpError extends Error {
  readonly statusCode: HttpErrorStatusCode;
  readonly code?: string;
  readonly details?: unknown;

  constructor(statusCode: HttpErrorStatusCode, message: string, options: HttpErrorOptions = {}) {
    super(message, options.cause ? { cause: options.cause } : undefined);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = options.code;
    this.details = options.details;
  }
}

export class BadRequestError extends HttpError {
  constructor(message = 'Bad Request', options?: HttpErrorOptions) {
    super(400, message, { code: 'BAD_REQUEST', ...options });
  }
}

export class UnauthorizedError extends HttpError {
  constructor(message = 'Unauthorized', options?: HttpErrorOptions) {
    super(401, message, { code: 'UNAUTHORIZED', ...options });
  }
}

export class ForbiddenError extends HttpError {
  constructor(message = 'Forbidden', options?: HttpErrorOptions) {
    super(403, message, { code: 'FORBIDDEN', ...options });
  }
}

export class NotFoundError extends HttpError {
  constructor(message = 'Not Found', options?: HttpErrorOptions) {
    super(404, message, { code: 'NOT_FOUND', ...options });
  }
}

export class ConflictError extends HttpError {
  constructor(message = 'Conflict', options?: HttpErrorOptions) {
    super(409, message, { code: 'CONFLICT', ...options });
  }
}

export class UnprocessableEntityError extends HttpError {
  constructor(message = 'Unprocessable Entity', options?: HttpErrorOptions) {
    super(422, message, { code: 'UNPROCESSABLE_ENTITY', ...options });
  }
}
