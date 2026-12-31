import { kebabCase } from 'change-case';
import type { ContentlessStatusCode, StatusCode } from 'hono/utils/http-status';

import type { HttpMethod } from '../../types.ts';
import { type ActionTraitMode, createActionMixin, createActionTrait } from '../action.ts';
import {
  ACTION_METADATA,
  type ActionMetadataConfig,
  appendActionTransport,
  mergeActionMetadata,
  registerActionValidator,
} from '../metadata.ts';

import { extractPathParams, normalizePath } from './route.ts';
import { type StatusCodeActionHelpers, statusCodeHelperDescriptors } from './status-code.ts';

export type ActionRestFieldSource = 'pathParam' | 'query' | 'header' | 'body' | 'fullBody';

export type ActionRestBindingConfig = {
  /** Map of flat field name -> HTTP header name. */
  headers?: Readonly<Record<string, string>>;
  /** Map of flat field name -> REST query param name. */
  query?: Readonly<Record<string, string>>;
  /** Map of flat field name -> route path param name. */
  pathParams?: Readonly<Record<string, string>>;
  /** Map of flat field name -> JSON body property name. */
  body?: Readonly<Record<string, string>>;
  /** Single flat field name receiving the entire parsed JSON request body. */
  fullBody?: string;
};

export type ResolvedActionRestBinding = Required<
  Pick<ActionRestBindingConfig, 'headers' | 'query' | 'pathParams' | 'body'>
> &
  Pick<ActionRestBindingConfig, 'fullBody'>;

declare module '../metadata.ts' {
  interface ActionMetadataConfig {
    rest?: ActionRestBindingConfig;
  }
}

const EMPTY_RECORD = {} satisfies Readonly<Record<string, string>>;

export const getActionRestBinding = (metadata: ActionMetadataConfig): ResolvedActionRestBinding => ({
  headers: metadata.rest?.headers ?? EMPTY_RECORD,
  query: metadata.rest?.query ?? EMPTY_RECORD,
  pathParams: metadata.rest?.pathParams ?? EMPTY_RECORD,
  body: metadata.rest?.body ?? EMPTY_RECORD,
  fullBody: metadata.rest?.fullBody,
});

const mergeRecord = (base?: Readonly<Record<string, string>>, patch?: Readonly<Record<string, string>>) =>
  base && patch ? { ...base, ...patch } : (patch ?? base);

const mergeRestConfig = (base?: ActionRestBindingConfig, patch?: ActionRestBindingConfig): ActionRestBindingConfig => ({
  headers: mergeRecord(base?.headers, patch?.headers),
  query: mergeRecord(base?.query, patch?.query),
  pathParams: mergeRecord(base?.pathParams, patch?.pathParams),
  body: mergeRecord(base?.body, patch?.body),
  fullBody: patch?.fullBody ?? base?.fullBody,
});

registerActionValidator(({ actionName, declaredFields, metadata }) => {
  const pathParams = new Set(extractPathParams(metadata.path));
  const rest = getActionRestBinding(metadata);

  // 1. Every explicitly path-bound field must appear in the route path template.
  const explicitlyMappedPathParams = new Set<string>();
  for (const [field, paramName] of Object.entries(rest.pathParams)) {
    if (!pathParams.has(paramName)) {
      throw new Error(
        `Action "${actionName}" binds field "${field}" to path parameter ":${paramName}", which does not appear in path "${metadata.path ?? ''}".`,
      );
    }

    explicitlyMappedPathParams.add(paramName);
  }

  // 2. Full-body binding cannot be combined with individual body field bindings.
  const bodyFields = Object.keys(rest.body);
  if (rest.fullBody !== undefined && bodyFields.length > 0) {
    throw new Error(
      `Action "${actionName}" cannot combine full-body field "${rest.fullBody}" with individual body fields (${bodyFields.join(', ')}).`,
    );
  }

  // 3. Each field may only have one REST binding source.
  const fieldSources = new Map<string, ActionRestFieldSource>();
  const trackSource = (field: string, source: ActionRestFieldSource) => {
    const existing = fieldSources.get(field);

    if (existing && existing !== source) {
      throw new Error(
        `Action "${actionName}" binds field "${field}" to multiple REST sources: "${existing}" and "${source}".`,
      );
    }

    fieldSources.set(field, source);
  };

  for (const field of Object.keys(rest.pathParams)) {
    trackSource(field, 'pathParam');
  }

  for (const param of pathParams) {
    if (!explicitlyMappedPathParams.has(param)) {
      trackSource(param, 'pathParam');
    }
  }

  for (const field of Object.keys(rest.query)) {
    trackSource(field, 'query');
  }

  for (const field of Object.keys(rest.headers)) {
    trackSource(field, 'header');
  }

  for (const field of bodyFields) {
    trackSource(field, 'body');
  }

  if (rest.fullBody !== undefined) {
    trackSource(rest.fullBody, 'fullBody');
  }

  // 4. When declared input fields are supplied (e.g. at registration), verify every bound field & :param exists.
  if (declaredFields) {
    for (const [field, source] of fieldSources) {
      if (!declaredFields.has(field)) {
        throw new Error(
          `Action "${actionName}" binds "${field}" as REST ${source}, but no matching input field "${field}" is declared.`,
        );
      }
    }
  }
});

type FieldMappingArgs = [mapping: Record<string, string>] | Array<string>;
export type RestFieldMappingInput = ReadonlyArray<string> | Readonly<Record<string, string>>;

export type WithRESTOptions<Code extends StatusCode | undefined = StatusCode | undefined> = {
  /** HTTP method for this action (same as `WithMethod(...)`). */
  method?: HttpMethod;
  /** REST route sub-path template, e.g. `'/:id'` or `'/search'` (same as `WithPath(...)`). */
  path?: string;
  /** HTTP success status code (same as `WithStatusCode(...)`). */
  statusCode?: Code;
  /** Bind flat input fields to REST route `:param` segments (array of field names or `{ field: 'paramName' }` map). */
  pathParams?: RestFieldMappingInput;
  /** Bind flat input fields to REST query parameters (array of field names or `{ field: 'queryName' }` map). */
  query?: RestFieldMappingInput;
  /** Bind flat input fields to HTTP request headers (array defaults to kebab-case, or `{ field: 'header-name' }` map). */
  headers?: RestFieldMappingInput;
  /** Bind flat input fields to individual JSON request body properties. */
  body?: RestFieldMappingInput;
  /** Bind a single flat input field to receive the entire parsed JSON request body. */
  fullBody?: string;
};

const isRecordMapping = (args: FieldMappingArgs): args is [Record<string, string>] =>
  args.length === 1 && typeof args[0] === 'object' && args[0] !== null;

const normalizeMappingInput = (
  input: RestFieldMappingInput,
  defaultTransform: (field: string) => string = (field) => field,
): Record<string, string> =>
  Array.isArray(input)
    ? Object.fromEntries(input.map((field) => [field, defaultTransform(field)]))
    : Object.fromEntries(Object.entries(input));

const normalizeFieldMapping = (args: FieldMappingArgs, defaultTransform: (field: string) => string = (field) => field) =>
  isRecordMapping(args)
    ? Object.fromEntries(Object.entries(args[0]))
    : Object.fromEntries(args.map((field) => [field, defaultTransform(field)]));

const createRestTrait = (patch: ActionRestBindingConfig) =>
  createActionTrait((current) => ({
    rest: mergeRestConfig(current.rest, patch),
    addedTransports: appendActionTransport(current, 'rest'),
  }));

/**
 * Configures REST route (`method`, `path`), success `statusCode`, and field bindings (`pathParams`, `query`,
 * `headers`, `body`, `fullBody`) in a single trait, exposes `this.setStatusCode(code)` inside `handle()`,
 * and automatically opts the action into the `'rest'` transport (unless explicitly overridden by `WithTransports`).
 */
export const WithREST = <const Code extends StatusCode | undefined = undefined>({
  body,
  fullBody,
  headers,
  method,
  path,
  pathParams,
  query,
  statusCode,
}: WithRESTOptions<Code> = {}) =>
  createActionMixin<
    Record<never, never>,
    StatusCodeActionHelpers,
    [Code] extends [ContentlessStatusCode] ? 'void' : ActionTraitMode
  >((BaseClass) => {
    const restPatch: ActionRestBindingConfig = {
      pathParams: pathParams ? normalizeMappingInput(pathParams) : undefined,
      query: query ? normalizeMappingInput(query) : undefined,
      headers: headers ? normalizeMappingInput(headers, (field) => kebabCase(field)) : undefined,
      body: body ? normalizeMappingInput(body) : undefined,
      fullBody,
    };

    abstract class RestConfiguredAction extends BaseClass {
      static override [ACTION_METADATA] = mergeActionMetadata(BaseClass[ACTION_METADATA], (current) => ({
        method: method ?? current.method,
        path: path !== undefined ? normalizePath(path) : current.path,
        statusCode: statusCode ?? current.statusCode,
        rest: mergeRestConfig(current.rest, restPatch),
        addedTransports: appendActionTransport(current, 'rest'),
      }));
    }

    Object.defineProperties(RestConfiguredAction.prototype, statusCodeHelperDescriptors);

    return RestConfiguredAction;
  });

/**
 * Explicitly binds flat input fields to REST route path parameters.
 * Useful when a field name differs from the `:param` name in the route template.
 */
export const WithPathParams = (...args: FieldMappingArgs) =>
  createRestTrait({ pathParams: normalizeFieldMapping(args) });

/**
 * Explicitly binds flat input fields to REST query parameters
 * (e.g. a query parameter on a `POST`/`PUT`/`PATCH` action, or renaming a query param).
 */
export const WithQuery = (...args: FieldMappingArgs) => createRestTrait({ query: normalizeFieldMapping(args) });

/**
 * Explicitly binds flat input fields to HTTP request headers.
 * When passed field names, header names default to lowercase kebab-case (e.g. `idempotencyKey` -> `idempotency-key`).
 */
export const WithHeaders = (...args: FieldMappingArgs) =>
  createRestTrait({ headers: normalizeFieldMapping(args, (field) => kebabCase(field)) });

/**
 * Explicitly binds flat input fields to individual JSON request body properties.
 */
export const WithBody = (...args: FieldMappingArgs) => createRestTrait({ body: normalizeFieldMapping(args) });

/**
 * Binds a single flat input field to receive the entire parsed JSON request body.
 */
export const WithFullBody = (field: string) => createRestTrait({ fullBody: field });
