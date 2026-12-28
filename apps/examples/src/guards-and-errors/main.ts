import { HttpError, pierko, type PierkoRestErrorHandler } from 'pierko';

import { requireApiKey } from './guards.js';

const customRestErrorHandler: PierkoRestErrorHandler = (error, context) => {
  const timestamp = new Date().toISOString();
  const path = context.req.path;

  if (error instanceof HttpError) {
    return context.json(
      {
        ok: false,
        status: error.statusCode,
        code: error.code,
        message: error.message,
        details: error.details,
        path,
        timestamp,
      },
      error.statusCode,
    );
  }

  console.error('[customRestErrorHandler] Unexpected error:', error);

  return context.json(
    {
      ok: false,
      status: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Something went wrong. Please contact support.',
      path,
      timestamp,
    },
    500,
  );
};

const instance = await pierko({
  defaults: {
    guards: [requireApiKey],
  },
  router: {
    rest: {
      onError: customRestErrorHandler,
    },
    graphql: {
      maskedErrors: true,
    },
  },
});

console.log(`Pierko [guards-and-errors] running at http://localhost:${instance.port}`);
console.log(`  REST:    http://localhost:${instance.port}/notes`);
console.log(`  GraphQL: http://localhost:${instance.port}/graphql`);
