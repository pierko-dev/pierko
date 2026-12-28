import { type Context as HonoContext, Hono } from 'hono';

import { normalizePierkoDefaults, type PierkoDefaultsOptions } from '../config.ts';
import { HttpError } from '../errors.ts';
import { discoverResolverActions, isPierkoResolver, type PierkoResolver, resolverRegistry } from '../resolver/index.ts';
import { importFolder, resolveDefaultDir } from '../utils/index.ts';

import { createGraphqlHandler } from './graphql.ts';
import { createRestRoutes } from './routes.ts';

export type PierkoRestErrorHandler = (error: Error, context: HonoContext) => Response | Promise<Response>;

export type PierkoRestOptions = {
  /** Enable or disable REST route mounting globally (default: `true`). */
  enabled?: boolean;
  /** Base path prefix prepended to every REST resolver route, e.g. `'/api/v1'` (default: `''`). */
  basePath?: string;
  /** Custom REST error handler overriding Pierko's default JSON error formatter. */
  onError?: PierkoRestErrorHandler;
};

export type PierkoGraphQlOptions = {
  /** Enable or disable the GraphQL Yoga endpoint globally (default: `true`). */
  enabled?: boolean;
  /** Endpoint path where GraphQL Yoga is mounted (default: `'/graphql'`). */
  endpoint?: string;
  /** Enable or disable GraphiQL IDE at the GraphQL endpoint (default: `true`). */
  graphiql?: boolean;
  /** Mask unexpected non-HttpError errors in GraphQL responses (default: `true`). */
  maskedErrors?: boolean;
};

export type PierkoRouterOptions = {
  rest?: PierkoRestOptions | false;
  graphql?: PierkoGraphQlOptions | false;
  /** Explicit resolver classes or a directory path to auto-load resolvers from (default: `<entryDir>/resolvers` or `<cwd>/resolvers`). */
  resolvers?: Array<PierkoResolver> | string;
  defaults?: PierkoDefaultsOptions;
};

const DEFAULT_REST_OPTIONS = {
  enabled: true,
  basePath: '',
} as const;

const DEFAULT_GRAPHQL_OPTIONS = {
  enabled: true,
  endpoint: '/graphql',
  graphiql: true,
  maskedErrors: true,
} as const;

const normalizePrefix = (path: string) => {
  const trimmed = path.trim();

  if (!trimmed || trimmed === '/') {
    return '';
  }

  const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;

  return withLeadingSlash.replace(/\/+$/, '');
};

const normalizeEndpoint = (endpoint: string) => {
  const normalized = normalizePrefix(endpoint);

  return normalized === '' ? '/' : normalized;
};

const joinRoutePaths = (basePath: string, routePath: string) => {
  const normalizedBase = normalizePrefix(basePath);
  const normalizedRoute = normalizePrefix(routePath);

  if (!normalizedBase && !normalizedRoute) {
    return '/';
  }

  return `${normalizedBase}${normalizedRoute}` || '/';
};

const normalizeRouterOptions = (options: PierkoRouterOptions = {}) => {
  const rest =
    options.rest === false
      ? { ...DEFAULT_REST_OPTIONS, enabled: false, onError: undefined }
      : {
          enabled: options.rest?.enabled ?? DEFAULT_REST_OPTIONS.enabled,
          basePath: normalizePrefix(options.rest?.basePath ?? DEFAULT_REST_OPTIONS.basePath),
          onError: options.rest?.onError,
        };

  const graphql =
    options.graphql === false
      ? { ...DEFAULT_GRAPHQL_OPTIONS, enabled: false }
      : {
          enabled: options.graphql?.enabled ?? DEFAULT_GRAPHQL_OPTIONS.enabled,
          endpoint: normalizeEndpoint(options.graphql?.endpoint ?? DEFAULT_GRAPHQL_OPTIONS.endpoint),
          graphiql: options.graphql?.graphiql ?? DEFAULT_GRAPHQL_OPTIONS.graphiql,
          maskedErrors: options.graphql?.maskedErrors ?? DEFAULT_GRAPHQL_OPTIONS.maskedErrors,
        };

  return {
    rest,
    graphql,
    resolvers: options.resolvers ?? resolveDefaultDir('resolvers'),
    defaults: normalizePierkoDefaults(options.defaults),
  };
};

export const loadResolvers = async (dir: string) => {
  const modules = await importFolder(dir);

  return [...new Set(modules.flatMap((module) => Object.values(module).filter(isPierkoResolver)))];
};

const defaultRestErrorHandler: PierkoRestErrorHandler = (error, context) => {
  if (error instanceof HttpError) {
    const { code, details, message, statusCode } = error;

    return context.json({ code: code || undefined, details, error: message }, statusCode);
  }

  return context.json({ error: 'Internal Server Error' }, 500);
};

export const initializeRouter = async (options: PierkoRouterOptions = {}) => {
  const { defaults, graphql, resolvers, rest } = normalizeRouterOptions(options);

  const Resolvers = typeof resolvers === 'string' ? await loadResolvers(resolvers) : resolvers;

  resolverRegistry.register(Resolvers);

  const app = new Hono();

  app.onError(rest.onError ?? defaultRestErrorHandler);

  const actionGroups = Resolvers.map((ResolverClass) => {
    const resolverInstance = resolverRegistry.get(ResolverClass.entityName);
    const actions = discoverResolverActions(ResolverClass, resolverInstance, defaults);

    if (rest.enabled) {
      const routes = createRestRoutes(actions);

      if (routes) {
        app.route(joinRoutePaths(rest.basePath, ResolverClass.routePath), routes);
      }
    }

    return { ResolverClass, actions };
  });

  if (graphql.enabled) {
    const yoga = await createGraphqlHandler(actionGroups, {
      endpoint: graphql.endpoint,
      graphiql: graphql.graphiql,
      maskedErrors: graphql.maskedErrors,
    });

    if (yoga) {
      app.all(graphql.endpoint, (context) => yoga.fetch(context.req.raw));
    }
  }

  return app;
};
