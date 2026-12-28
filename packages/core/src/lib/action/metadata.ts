import { kebabCase } from 'change-case';
import type { ContentlessStatusCode, StatusCode } from 'hono/utils/http-status';

import type { BaseEntity } from '../entity/index.ts';
import type { PierkoObject } from '../object/index.ts';
import type { PierkoGuard } from '../traits/guards.ts';
import type { AnyFunction, HttpMethod, OperationType, PierkoTransport } from '../types.ts';

export const PIERKO_ACTION = Symbol('pierko:action');
export const ACTION_METADATA = Symbol('pierko:action:metadata');
export const ACTION_RUNTIME_STATUS_CODE = Symbol('pierko:action:runtime-status-code');

export const DEFAULT_VOID_STATUS_CODE = 204 satisfies StatusCode;
export const DEFAULT_RETURNING_STATUS_CODE = 200 satisfies StatusCode;
export const DEFAULT_ACTION_TRANSPORTS = ['rest', 'graphql'] as const satisfies ReadonlyArray<PierkoTransport>;

const CONTENTLESS_STATUS_CODES = new Set<StatusCode>(
  [101, 204, 205, 304] satisfies ReadonlyArray<ContentlessStatusCode>,
);

export const isContentlessStatusCode = (code: StatusCode): code is ContentlessStatusCode =>
  CONTENTLESS_STATUS_CODES.has(code);

export type ActionReturnClass = typeof PierkoObject | typeof BaseEntity;
export type ActionReturnTypeRef = ActionReturnClass | readonly [ActionReturnClass];
export type ActionReturnTypeFactory = () => ActionReturnTypeRef;

export type ExtractActionReturn<R extends ActionReturnTypeRef> = R extends readonly [infer C extends ActionReturnClass]
  ? Array<InstanceType<C>>
  : R extends ActionReturnClass
    ? InstanceType<R>
    : never;

export type ActionRestFieldSource = 'path' | 'query' | 'header' | 'body' | 'full-body';

export type ActionRestBindingConfig = {
  /** Map of flat field name -> HTTP header name. */
  headers?: Readonly<Record<string, string>>;
  /** Map of flat field name -> REST query param name. */
  query?: Readonly<Record<string, string>>;
  /** Map of flat field name -> route path param name. */
  path?: Readonly<Record<string, string>>;
  /** Map of flat field name -> JSON body property name. */
  body?: Readonly<Record<string, string>>;
  /** Single flat field name receiving the entire parsed JSON request body. */
  fullBody?: string;
};

type ActionInputKey<TAction> = Exclude<
  {
    [K in keyof TAction]: TAction[K] extends AnyFunction ? never : K;
  }[keyof TAction],
  symbol
> &
  string;

export type RestFieldBinding =
  | ActionRestFieldSource
  | { source: Exclude<ActionRestFieldSource, 'full-body'>; name?: string }
  | { source: 'full-body' };

export type RestBinding<TAction> = Partial<Record<ActionInputKey<TAction>, RestFieldBinding>>;

export type ActionMetadataConfig = {
  returnType?: ActionReturnTypeFactory;
  method?: HttpMethod;
  path?: string;
  operation?: OperationType;
  statusCode?: StatusCode;
  nullable?: boolean;
  disabled?: boolean;
  description?: string;
  deprecationReason?: string;
  schemaName?: string;
  defaultValue?: unknown;
  transports?: ReadonlyArray<PierkoTransport>;
  responseHeaders?: Readonly<Record<string, string>>;
  guards?: ReadonlyArray<PierkoGuard>;
  rest?: ActionRestBindingConfig;
};

export type ResolvedActionRestBinding = Required<Pick<ActionRestBindingConfig, 'headers' | 'query' | 'path' | 'body'>> &
  Pick<ActionRestBindingConfig, 'fullBody'>;

type RequiredActionMetadataKeys = 'disabled' | 'guards' | 'nullable' | 'responseHeaders' | 'statusCode' | 'transports';

export type ResolvedActionMetadata = Omit<ActionMetadataConfig, RequiredActionMetadataKeys | 'rest'> &
  Required<Pick<ActionMetadataConfig, RequiredActionMetadataKeys>> & {
    hasExplicitStatusCode: boolean;
    hasExplicitTransports: boolean;
    pathParams: ReadonlyArray<string>;
    rest: ResolvedActionRestBinding;
  };

export type ValidateActionOptions = {
  /** Declared flat input field names on the action class (e.g. collected from `@Property` metadata). */
  fields?: ReadonlyArray<string>;
};

export type ActionMetadataHolder = {
  readonly name: string;
  readonly [PIERKO_ACTION]: true;
  readonly [ACTION_METADATA]: ActionMetadataConfig;
  readonly rest?: Record<string, RestFieldBinding>;
};

const EMPTY_RECORD = {} satisfies Readonly<Record<string, string>>;
const EMPTY_GUARDS = [] satisfies ReadonlyArray<PierkoGuard>;

export const extractPathParams = (path?: string) =>
  path
    ? path
        .split('/')
        .flatMap((segment) => [...segment.replace(/\{[^}]*\}/g, '').matchAll(/:([A-Za-z_][A-Za-z0-9_]*)/g)])
        .map((match) => match[1])
        .filter((param): param is string => Boolean(param))
    : [];

const mergeRestConfig = (base?: ActionRestBindingConfig, patch?: ActionRestBindingConfig): ActionRestBindingConfig => {
  const fullBody = patch?.fullBody ?? base?.fullBody;

  return {
    headers: { ...base?.headers, ...patch?.headers },
    query: { ...base?.query, ...patch?.query },
    path: { ...base?.path, ...patch?.path },
    body: { ...base?.body, ...patch?.body },
    ...(fullBody !== undefined ? { fullBody } : {}),
  };
};

export const mergeActionMetadata = (base: ActionMetadataConfig, patch: Partial<ActionMetadataConfig>) => ({
  ...base,
  ...patch,
  rest: mergeRestConfig(base.rest, patch.rest),
  responseHeaders: { ...base.responseHeaders, ...patch.responseHeaders },
  guards: [...(base.guards ?? []), ...(patch.guards ?? [])],
});

const normalizeStaticRest = (actionName: string, rest: Record<string, RestFieldBinding>) =>
  Object.entries(rest).reduce<ActionRestBindingConfig>((acc, [field, binding]) => {
    const source = typeof binding === 'string' ? binding : binding.source;
    const explicitName = typeof binding === 'string' || binding.source === 'full-body' ? undefined : binding.name;

    switch (source) {
      case 'path':
        return { ...acc, path: { ...acc.path, [field]: explicitName ?? field } };
      case 'query':
        return { ...acc, query: { ...acc.query, [field]: explicitName ?? field } };
      case 'header':
        return { ...acc, headers: { ...acc.headers, [field]: explicitName ?? kebabCase(field) } };
      case 'body':
        return { ...acc, body: { ...acc.body, [field]: explicitName ?? field } };
      case 'full-body':
        if (acc.fullBody !== undefined && acc.fullBody !== field) {
          throw new Error(
            `Action "${actionName}" cannot bind multiple fields ("${acc.fullBody}" and "${field}") as full-body.`,
          );
        }

        return { ...acc, fullBody: field };
    }
  }, {});

export const getActionMetadata = (ActionClass: ActionMetadataHolder): ResolvedActionMetadata => {
  const { [ACTION_METADATA]: base = {}, name, rest } = ActionClass;
  const merged = rest ? mergeActionMetadata(base, { rest: normalizeStaticRest(name, rest) }) : base;

  const hasExplicitStatusCode = merged.statusCode !== undefined;
  const hasExplicitTransports = merged.transports !== undefined;
  const statusCode = merged.statusCode ?? (merged.returnType ? DEFAULT_RETURNING_STATUS_CODE : DEFAULT_VOID_STATUS_CODE);

  return {
    ...merged,
    statusCode,
    hasExplicitStatusCode,
    nullable: merged.nullable ?? false,
    disabled: merged.disabled ?? false,
    pathParams: extractPathParams(merged.path),
    transports: merged.transports ?? DEFAULT_ACTION_TRANSPORTS,
    hasExplicitTransports,
    responseHeaders: merged.responseHeaders ?? EMPTY_RECORD,
    guards: merged.guards ?? EMPTY_GUARDS,
    rest: {
      headers: merged.rest?.headers ?? EMPTY_RECORD,
      query: merged.rest?.query ?? EMPTY_RECORD,
      path: merged.rest?.path ?? EMPTY_RECORD,
      body: merged.rest?.body ?? EMPTY_RECORD,
      ...(merged.rest?.fullBody !== undefined ? { fullBody: merged.rest.fullBody } : {}),
    },
  };
};

export const validateAction = (ActionClass: ActionMetadataHolder, options: ValidateActionOptions = {}) => {
  const actionName = ActionClass.name || '<anonymous Action>';
  const metadata = getActionMetadata(ActionClass);

  // 0. Actions must be exposed on at least one transport unless explicitly marked with DisabledAction.
  if (metadata.transports.length === 0 && !metadata.disabled) {
    throw new Error(`Action "${actionName}" must enable at least one transport ("rest" or "graphql").`);
  }

  // 1. Returning actions cannot use contentless status codes (e.g. 204).
  if (metadata.returnType && isContentlessStatusCode(metadata.statusCode)) {
    throw new Error(
      `Action "${actionName}" declares a return type with Action.Returning(...) and cannot use contentless status code ${metadata.statusCode}.`,
    );
  }

  // 2. Check for duplicate :param segments in route path template.
  const seenPathParams = new Set<string>();
  for (const param of metadata.pathParams) {
    if (seenPathParams.has(param)) {
      throw new Error(`Action "${actionName}" defines duplicate path parameter ":${param}" in path "${metadata.path}".`);
    }

    seenPathParams.add(param);
  }

  const { rest } = metadata;

  // 3. Every explicitly path-bound field must appear in the route path template.
  const explicitlyMappedPathParams = new Set<string>();
  for (const [field, paramName] of Object.entries(rest.path)) {
    if (!seenPathParams.has(paramName)) {
      throw new Error(
        `Action "${actionName}" binds field "${field}" to path parameter ":${paramName}", which does not appear in path "${metadata.path ?? ''}".`,
      );
    }

    explicitlyMappedPathParams.add(paramName);
  }

  // 4. Full-body binding cannot be combined with individual body field bindings.
  const bodyFields = Object.keys(rest.body);
  if (rest.fullBody !== undefined && bodyFields.length > 0) {
    throw new Error(
      `Action "${actionName}" cannot combine full-body field "${rest.fullBody}" with individual body fields (${bodyFields.join(', ')}).`,
    );
  }

  // 5. Each field may only have one REST binding source.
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

  for (const field of Object.keys(rest.path)) {
    trackSource(field, 'path');
  }

  // Implicitly path-bound params (those in the path template not explicitly mapped via rest.path)
  for (const param of seenPathParams) {
    if (!explicitlyMappedPathParams.has(param)) {
      trackSource(param, 'path');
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
    trackSource(rest.fullBody, 'full-body');
  }

  // 6. When declared input fields are supplied (e.g. at registration), verify every bound field & :param exists.
  if (options.fields) {
    const declaredFields = new Set(options.fields);

    for (const [field, source] of fieldSources) {
      if (!declaredFields.has(field)) {
        throw new Error(
          `Action "${actionName}" binds "${field}" as REST ${source}, but no matching input field "${field}" is declared.`,
        );
      }
    }
  }

  return metadata;
};
