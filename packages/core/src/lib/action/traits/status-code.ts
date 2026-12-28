import type { StatusCode } from 'hono/utils/http-status';

import { createActionTrait } from '../action.ts';

/**
 * Configures the default HTTP status code for the action.
 *
 * Defaults to `200` for `Action.Returning(...)` and `204` for void `Action(...)`.
 */
export const WithStatusCode = <const Code extends StatusCode>(statusCode: Code) =>
  createActionTrait<{ readonly statusCode: Code }>({ statusCode });
