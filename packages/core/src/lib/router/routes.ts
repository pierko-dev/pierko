import { type Context as HonoContext, Hono } from 'hono';

import { getActionStatusCode, hydrateAction, isContentlessStatusCode } from '../action/index.ts';
import { resolveEntityTotalCount } from '../entity/traits/total-count.ts';
import { BadRequestError } from '../errors.ts';
import { connectionHasTotalCount, isPierkoConnectionClass, resolveConnectionResponse } from '../relay/connection.ts';
import type { DiscoveredAction, ResolvedRestFieldBinding } from '../resolver/index.ts';
import { runGuards } from '../traits/guards.ts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// Use req.text() rather than req.json() so empty/whitespace bodies return `undefined`
// (allowing defaults and VALIDATION_ERROR) instead of throwing SyntaxError / INVALID_JSON.
const parseJsonBody = async (context: HonoContext) => {
  const text = await context.req.text();

  if (text.trim() === '') {
    return undefined;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch (cause) {
    throw new BadRequestError('Invalid JSON request body.', { code: 'INVALID_JSON', cause });
  }
};

const extractBindingValue = (
  context: HonoContext,
  { property, source, wireName }: ResolvedRestFieldBinding,
  parsedBody: unknown,
  bodyRecord: Record<string, unknown> | undefined,
) => {
  switch (source) {
    case 'pathParam':
      return context.req.param(wireName);
    case 'header':
      return context.req.header(wireName);
    case 'query': {
      if (Array.isArray(property.type())) {
        const values = context.req.queries(wireName);
        return values && values.length > 0 ? values : undefined;
      }

      return context.req.query(wireName);
    }
    case 'body':
      return bodyRecord?.[wireName];
    case 'fullBody':
      return parsedBody;
  }
};

const extractRestInput = async (context: HonoContext, bindings: ReadonlyArray<ResolvedRestFieldBinding>) => {
  const needsBody = bindings.some(({ source }) => source === 'body' || source === 'fullBody');
  const parsedBody = needsBody ? await parseJsonBody(context) : undefined;
  const bodyRecord = isRecord(parsedBody) ? parsedBody : undefined;

  return Object.fromEntries(
    bindings.map((binding) => [binding.field, extractBindingValue(context, binding, parsedBody, bodyRecord)]),
  );
};

export const createRestRoutes = (actions: ReadonlyArray<DiscoveredAction>) => {
  const restActions = actions.filter(({ transports }) => transports.includes('rest'));

  if (restActions.length === 0) {
    return undefined;
  }

  const resolverRoute = new Hono();

  for (const {
    ActionClass,
    defaultStatusCode,
    guards,
    metadata,
    method,
    name,
    path,
    resolverName,
    responseHeaders,
    restBindings,
  } of restActions) {
    const returnType = metadata.returnType?.();
    const isConnection = Boolean(metadata.connection) || isPierkoConnectionClass(returnType);
    const hasTotalCount = metadata.connection
      ? (metadata.connection.totalCount ??
          (typeof returnType === 'function' ? resolveEntityTotalCount(returnType) : undefined) ??
          true) !== false
      : isConnection
        ? connectionHasTotalCount(returnType)
        : true;

    resolverRoute.on(method, path, async (context) => {
      const rawInput = await extractRestInput(context, restBindings);
      const instance = hydrateAction(ActionClass, rawInput);

      if (guards.length > 0) {
        await runGuards(guards, {
          transport: 'rest',
          actionName: name,
          resolverName,
          action: instance,
          request: context.req.raw,
        });
      }

      const result = await instance.handle();
      const statusCode = getActionStatusCode(instance, defaultStatusCode);

      for (const [headerName, headerValue] of Object.entries(responseHeaders)) {
        context.header(headerName, headerValue);
      }

      if (isContentlessStatusCode(statusCode)) {
        return context.body(null, statusCode);
      }

      const payload = await resolveConnectionResponse(result, { isConnection, hasTotalCount });

      return context.json(payload, statusCode);
    });
  }

  return resolverRoute;
};
