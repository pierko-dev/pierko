import type { ContentfulStatusCode, StatusCode } from 'hono/utils/http-status';

import { DEFAULT_ACTION_TRANSPORTS } from './action/metadata.ts';
import { DEFAULT_RETURNING_STATUS_CODE, DEFAULT_VOID_STATUS_CODE } from './action/traits/status-code.ts';
import type { PierkoGuard } from './traits/guards.ts';
import { type CacheControlOptions, formatCacheControl, normalizeResponseHeaders } from './traits/response.ts';
import type { HttpMethod, PierkoTransport } from './types.ts';

export const DEFAULT_MUTATION_METHODS = {
  create: 'POST',
  edit: 'PATCH',
  update: 'PATCH',
  delete: 'DELETE',
  remove: 'DELETE',
} as const satisfies Readonly<Record<string, HttpMethod>>;

export const DEFAULT_QUERY_KEYWORDS = ['get', 'find', 'list'] as const satisfies ReadonlyArray<string>;
export const DEFAULT_QUERY_PARAM_METHODS = ['GET', 'DELETE'] as const satisfies ReadonlyArray<HttpMethod>;

export type PierkoDefaultStatusCodes = {
  /** Default HTTP status code for returning `Action(() => Type, ...)` actions (default: `200`). */
  returning?: ContentfulStatusCode;
  /** Default HTTP status code for void `Action(...)` actions (default: `204`). */
  void?: StatusCode;
};

export type PierkoConventionsOptions = {
  /**
   * Action name prefix -> HTTP method mapping for mutations.
   * Merged with built-in defaults (`create: 'POST'`, `edit: 'PATCH'`, `update: 'PATCH'`, `delete: 'DELETE'`, `remove: 'DELETE'`).
   * Set a prefix to `false` to disable a built-in convention, or override its HTTP method (e.g. `{ update: 'PUT' }`).
   */
  mutationMethods?: Record<string, HttpMethod | false>;
  /**
   * Action name prefixes recognized as queries (default: `['get', 'find', 'list']`).
   */
  queryKeywords?: ReadonlyArray<string>;
  /**
   * HTTP methods whose unbound input fields default to REST query parameters instead of JSON body
   * (default: `['GET', 'DELETE']`).
   */
  queryParamMethods?: ReadonlyArray<HttpMethod>;
  /**
   * Whether single-item `get`/`find`/`PATCH`/`PUT`/`DELETE` actions declaring an unbound `id` field
   * automatically infer path `'/:id'` (default: `true`).
   */
  inferIdPath?: boolean;
};

export type PierkoDefaultsOptions = {
  /**
   * Default transports enabled for resolvers and actions that do not specify `WithTransports(...)`
   * (default: `['rest', 'graphql']`). Set to `[]` to require explicit transport opt-in via
   * `WithREST(...)`, `WithGraphQL(...)`, other transport-specific traits, or `WithTransports(...)`
   * on every non-disabled resolver or action.
   * Precedence: Action `WithTransports` > Resolver `WithTransports` > `defaults.transports` (with
   * transport-specific traits additively opting into their transport unless `WithTransports` is set).
   */
  transports?: ReadonlyArray<PierkoTransport>;
  /**
   * Global guards executed before Resolver and Action `WithGuards(...)` on every action across all transports
   * (default: `[]`).
   */
  guards?: ReadonlyArray<PierkoGuard>;
  /**
   * Default static HTTP response headers applied to all REST responses (default: `{}`).
   * Overridable per Resolver or Action via `WithResponseHeaders(...)` / `WithCacheControl(...)`.
   */
  responseHeaders?: Readonly<Record<string, string>>;
  /**
   * Default HTTP `Cache-Control` directive applied to all REST responses (default: none).
   * Overridable per Resolver or Action via `WithCacheControl(...)` or `WithResponseHeaders(...)`.
   */
  cacheControl?: string | CacheControlOptions;
  /**
   * Default HTTP status codes for returning and void actions when `WithStatusCode(...)` / `setStatusCode(...)` are not used.
   */
  statusCodes?: PierkoDefaultStatusCodes;
  /**
   * Overrides for action name -> HTTP method, query keyword, parameter source, and `/:id` path inference conventions.
   */
  conventions?: PierkoConventionsOptions;
};

export type NormalizedPierkoConventions = Required<
  Omit<PierkoConventionsOptions, 'mutationMethods' | 'queryParamMethods'>
> & {
  mutationMethods: Readonly<Record<string, HttpMethod>>;
  queryParamMethods: ReadonlySet<HttpMethod>;
};

const NORMALIZED_DEFAULTS = Symbol('pierko:normalized-defaults');

export type NormalizedPierkoDefaults = Required<Pick<PierkoDefaultsOptions, 'transports' | 'guards' | 'responseHeaders'>> & {
  readonly [NORMALIZED_DEFAULTS]: true;
  statusCodes: Required<PierkoDefaultStatusCodes>;
  conventions: NormalizedPierkoConventions;
};

export const isNormalizedPierkoDefaults = (value: unknown): value is NormalizedPierkoDefaults =>
  typeof value === 'object' && value !== null && NORMALIZED_DEFAULTS in value;

const buildDefaultsHeaders = (options: PierkoDefaultsOptions) => {
  const headers = normalizeResponseHeaders(options.responseHeaders);

  if (options.cacheControl !== undefined) {
    headers['cache-control'] = formatCacheControl(options.cacheControl);
  }

  return headers;
};

/**
 * Merges two `PierkoDefaultsOptions` layers (e.g. top-level `config.defaults` and `config.router.defaults`),
 * with `override` taking precedence over `base`.
 */
export const mergePierkoDefaults = (base?: PierkoDefaultsOptions, override?: PierkoDefaultsOptions) => {
  if (!base) {
    return override;
  }

  if (!override) {
    return base;
  }

  const mergedHeaders = { ...buildDefaultsHeaders(base), ...buildDefaultsHeaders(override) };
  const mutationMethods =
    base.conventions?.mutationMethods || override.conventions?.mutationMethods
      ? { ...base.conventions?.mutationMethods, ...override.conventions?.mutationMethods }
      : undefined;

  return {
    transports: override.transports ?? base.transports,
    guards: base.guards || override.guards ? [...(base.guards ?? []), ...(override.guards ?? [])] : undefined,
    responseHeaders: Object.keys(mergedHeaders).length > 0 ? mergedHeaders : undefined,
    statusCodes: base.statusCodes || override.statusCodes ? { ...base.statusCodes, ...override.statusCodes } : undefined,
    conventions:
      base.conventions || override.conventions
        ? { ...base.conventions, ...override.conventions, mutationMethods }
        : undefined,
  } satisfies PierkoDefaultsOptions;
};

/**
 * Validates and resolves `PierkoDefaultsOptions` against framework defaults.
 */
export const normalizePierkoDefaults = (
  options?: PierkoDefaultsOptions | NormalizedPierkoDefaults,
): NormalizedPierkoDefaults => {
  if (isNormalizedPierkoDefaults(options)) {
    return options;
  }

  const transports = options?.transports !== undefined ? [...new Set(options.transports)] : DEFAULT_ACTION_TRANSPORTS;

  const mutationMethods = Object.fromEntries(
    Object.entries<HttpMethod | false | undefined>({
      ...DEFAULT_MUTATION_METHODS,
      ...options?.conventions?.mutationMethods,
    }).filter((entry): entry is [string, HttpMethod] => entry[1] !== false && entry[1] !== undefined),
  );

  return {
    [NORMALIZED_DEFAULTS]: true,
    transports,
    guards: options?.guards ?? [],
    responseHeaders: options ? buildDefaultsHeaders(options) : {},
    statusCodes: {
      returning: options?.statusCodes?.returning ?? DEFAULT_RETURNING_STATUS_CODE,
      void: options?.statusCodes?.void ?? DEFAULT_VOID_STATUS_CODE,
    },
    conventions: {
      mutationMethods,
      queryKeywords: options?.conventions?.queryKeywords ?? DEFAULT_QUERY_KEYWORDS,
      queryParamMethods: new Set<HttpMethod>(options?.conventions?.queryParamMethods ?? DEFAULT_QUERY_PARAM_METHODS),
      inferIdPath: options?.conventions?.inferIdPath ?? true,
    },
  };
};
