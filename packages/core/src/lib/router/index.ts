import { type Context as HonoContext, Hono } from 'hono';
import type { BuildSchemaOptions } from 'type-graphql';

import { normalizePierkoDefaults, type PierkoDefaultsOptions } from '../config.ts';
import { HttpError } from '../errors.ts';
import { discoverResolverActions, isPierkoResolver, type PierkoResolver, resolverRegistry } from '../resolver/index.ts';
import { importFolder, resolveDefaultDir } from '../utils/index.ts';

import {
  createGraphqlHandler,
  type PierkoGraphQlArgsStyle,
  type PierkoGraphQlInputStyle,
} from './graphql.ts';
import { createRestRoutes } from './routes.ts';

export type { PierkoGraphQlArgsStyle, PierkoGraphQlInputStyle };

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
  /** Emit the generated GraphQL SDL schema file via TypeGraphQL's `emitSchemaFile` option. */
  emitSchemaFile?: BuildSchemaOptions['emitSchemaFile'];
  /**
   * How Action `@Property` fields are exposed as GraphQL arguments (REST is unaffected):
   * - `'mutations'` (default): mutations wrap fields in `input: <FieldName>Input!` (single `id`-only mutations stay flat), queries use flat args
   * - `'input'`: both queries and mutations wrap fields in `input: <FieldName>Input!`
   * - `'flat'`: all actions expose flat GraphQL args
   * - `{ query?, mutation? }`: configure queries and mutations independently
   */
  inputStyle?: PierkoGraphQlInputStyle;
  /**
   * Lift REST path-bound fields (e.g. `:id`) out of generated GraphQL `input` objects
   * into separate top-level GraphQL arguments (default: `false`).
   */
  liftPathArgs?: boolean;
};

export type PierkoRouterOptions = {
  rest?: PierkoRestOptions | false;
  graphql?: PierkoGraphQlOptions | false;
  /** Explicit resolver classes or a directory path to auto-load resolvers from (default: `<entryDir>/resolvers` or `<cwd>/resolvers`). */
  resolvers?: Array<PierkoResolver> | string;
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
  inputStyle: 'mutations' as PierkoGraphQlInputStyle,
  liftPathArgs: false,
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
      ? { ...DEFAULT_GRAPHQL_OPTIONS, enabled: false, emitSchemaFile: undefined }
      : {
          enabled: options.graphql?.enabled ?? DEFAULT_GRAPHQL_OPTIONS.enabled,
          endpoint: normalizeEndpoint(options.graphql?.endpoint ?? DEFAULT_GRAPHQL_OPTIONS.endpoint),
          graphiql: options.graphql?.graphiql ?? DEFAULT_GRAPHQL_OPTIONS.graphiql,
          maskedErrors: options.graphql?.maskedErrors ?? DEFAULT_GRAPHQL_OPTIONS.maskedErrors,
          emitSchemaFile: options.graphql?.emitSchemaFile,
          inputStyle: options.graphql?.inputStyle ?? DEFAULT_GRAPHQL_OPTIONS.inputStyle,
          liftPathArgs: options.graphql?.liftPathArgs ?? DEFAULT_GRAPHQL_OPTIONS.liftPathArgs,
        };

  return {
    rest,
    graphql,
    resolvers: options.resolvers ?? resolveDefaultDir('resolvers'),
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

export const initializeRouter = async (options: PierkoRouterOptions = {}, defaults?: PierkoDefaultsOptions) => {
  const { graphql, resolvers, rest } = normalizeRouterOptions(options);
  const normalizedDefaults = normalizePierkoDefaults(defaults);

  const Resolvers = typeof resolvers === 'string' ? await loadResolvers(resolvers) : resolvers;

  resolverRegistry.register(Resolvers);

  const app = new Hono();

  app.onError(rest.onError ?? defaultRestErrorHandler);

  const actionGroups = Resolvers.map((ResolverClass) => {
    const resolverInstance = resolverRegistry.get(ResolverClass.entityName);
    const actions = discoverResolverActions(ResolverClass, resolverInstance, normalizedDefaults);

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
      emitSchemaFile: graphql.emitSchemaFile,
      inputStyle: graphql.inputStyle,
      liftPathArgs: graphql.liftPathArgs,
    });

    if (yoga) {
      app.all(graphql.endpoint, (context) => yoga.fetch(context.req.raw));
    }
  }

  return app;
};
