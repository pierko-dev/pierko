import { describe, expect, it } from 'vitest';

import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  HttpError,
  NotFoundError,
  UnauthorizedError,
  UnprocessableEntityError,
} from './errors.ts';

describe('HttpError and subclasses', () => {
  it('constructs HttpError with statusCode, message, name, and optional fields', () => {
    const cause = new Error('root cause');
    const error = new HttpError(418, 'I am a teapot', {
      code: 'TEAPOT',
      details: { temperature: 100 },
      cause,
    });

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(HttpError);
    expect(error.name).toBe('HttpError');
    expect(error.statusCode).toBe(418);
    expect(error.message).toBe('I am a teapot');
    expect(error.code).toBe('TEAPOT');
    expect(error.details).toEqual({ temperature: 100 });
    expect(error.cause).toBe(cause);
  });

  it('leaves optional fields undefined when options are omitted', () => {
    const error = new HttpError(500, 'Boom');

    expect(error.code).toBeUndefined();
    expect(error.details).toBeUndefined();
    expect(error.cause).toBeUndefined();
  });

  it.each([
    { ErrorClass: BadRequestError, statusCode: 400, defaultMessage: 'Bad Request', defaultCode: 'BAD_REQUEST' },
    { ErrorClass: UnauthorizedError, statusCode: 401, defaultMessage: 'Unauthorized', defaultCode: 'UNAUTHORIZED' },
    { ErrorClass: ForbiddenError, statusCode: 403, defaultMessage: 'Forbidden', defaultCode: 'FORBIDDEN' },
    { ErrorClass: NotFoundError, statusCode: 404, defaultMessage: 'Not Found', defaultCode: 'NOT_FOUND' },
    { ErrorClass: ConflictError, statusCode: 409, defaultMessage: 'Conflict', defaultCode: 'CONFLICT' },
    {
      ErrorClass: UnprocessableEntityError,
      statusCode: 422,
      defaultMessage: 'Unprocessable Entity',
      defaultCode: 'UNPROCESSABLE_ENTITY',
    },
  ])('$ErrorClass.name sets status $statusCode and default code $defaultCode', ({ ErrorClass, statusCode, defaultMessage, defaultCode }) => {
    const defaultError = new ErrorClass();
    expect(defaultError).toBeInstanceOf(HttpError);
    expect(defaultError).toBeInstanceOf(ErrorClass);
    expect(defaultError.name).toBe(ErrorClass.name);
    expect(defaultError.statusCode).toBe(statusCode);
    expect(defaultError.message).toBe(defaultMessage);
    expect(defaultError.code).toBe(defaultCode);

    const customError = new ErrorClass('Custom message', {
      code: 'CUSTOM_CODE',
      details: [{ field: 'email' }],
    });
    expect(customError.message).toBe('Custom message');
    expect(customError.code).toBe('CUSTOM_CODE');
    expect(customError.details).toEqual([{ field: 'email' }]);
  });
});
