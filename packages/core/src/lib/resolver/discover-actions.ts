import type { StatusCode } from 'hono/utils/http-status';

import {
  type ActionRestFieldSource,
  extractPathParams,
  getActionProperties,
  getActionRestBinding,
  isPierkoAction,
  type PierkoAction,
  type ResolvedActionMetadata,
  validateAction,
} from '../action/index.ts';
import {
  type NormalizedPierkoConventions,
  type NormalizedPierkoDefaults,
  normalizePierkoDefaults,
  type PierkoDefaultsOptions,
} from '../config.ts';
import type { PropertyMetadata } from '../entity/property.ts';
import { getResolverGuards, type PierkoGuard } from '../traits/guards.ts';
import { getResolverResponseHeaders } from '../traits/response.ts';
import { getResolverAddedTransports, getResolverTransports } from '../traits/transports.ts';
import type { HttpMethod, OperationType, PierkoTransport } from '../types.ts';

import type { BaseResolver, PierkoResolver } from './resolver.ts';

export type ResolvedRestFieldBinding = {
  field: string;
  property: PropertyMetadata;
  source: ActionRestFieldSource;
  wireName: string;
};

export type DiscoveredAction = {
  name: string;
  resolverName: string;
  ActionClass: PierkoAction;
  method: HttpMethod;
  path: string;
  operation: OperationType;
  metadata: ResolvedActionMetadata;
  properties: ReadonlyArray<PropertyMetadata>;
  restBindings: ReadonlyArray<ResolvedRestFieldBinding>;
  guards: ReadonlyArray<PierkoGuard>;
  transports: ReadonlyArray<PierkoTransport>;
  responseHeaders: Readonly<Record<string, string>>;
  defaultStatusCode: StatusCode;
};

const EXPLICIT_REST_SOURCES = [
  ['headers', 'header'],
  ['query', 'query'],
  ['body', 'body'],
] as const;

const isQueryName = (entityName: string, actionName: string, queryKeywords: ReadonlyArray<string>) =>
  actionName === `${entityName}s` || queryKeywords.some((keyword) => actionName.startsWith(keyword));

const resolveMethod = (
  resolver: PierkoResolver,
  actionName: string,
  metadata: ResolvedActionMetadata,
  conventions: NormalizedPierkoConventions,
) => {
  if (metadata.method) {
    return metadata.method;
  }

  const mutationKeywords = Object.keys(conventions.mutationMethods).sort((a, b) => b.length - a.length);
  const mutationMatch = mutationKeywords.find((keyword) => actionName.startsWith(keyword));
  if (mutationMatch) {
    return conventions.mutationMethods[mutationMatch];
  }

  if (metadata.operation === 'query' || isQueryName(resolver.entityName, actionName, conventions.queryKeywords)) {
    const rest = getActionRestBinding(metadata);
    const hasExplicitBody = rest.fullBody !== undefined || Object.keys(rest.body).length > 0;
    return hasExplicitBody ? 'QUERY' : 'GET';
  }

  if (metadata.operation === 'mutation') {
    return 'POST';
  }

  throw new Error(
    `Could not infer HTTP method for ${resolver.name}.${actionName}; specify WithMethod(...) or WithRoute(...).`,
  );
};

const resolveOperation = (
  resolver: PierkoResolver,
  actionName: string,
  method: HttpMethod,
  metadata: ResolvedActionMetadata,
  conventions: NormalizedPierkoConventions,
) => {
  if (metadata.operation) {
    return metadata.operation;
  }

  if (method === 'GET' || method === 'QUERY' || isQueryName(resolver.entityName, actionName, conventions.queryKeywords)) {
    return 'query';
  }

  return 'mutation';
};

const resolvePath = (
  actionName: string,
  method: HttpMethod,
  metadata: ResolvedActionMetadata,
  fieldNames: ReadonlyArray<string>,
  conventions: NormalizedPierkoConventions,
) => {
  if (metadata.path) {
    return metadata.path;
  }

  if (!conventions.inferIdPath) {
    return '/';
  }

  const rest = getActionRestBinding(metadata);
  const hasIdPathField =
    fieldNames.includes('id') &&
    EXPLICIT_REST_SOURCES.every(([key]) => !('id' in rest[key])) &&
    rest.fullBody !== 'id';

  if (hasIdPathField) {
    const isSingleItemQuery =
      method === 'GET' &&
      !actionName.startsWith('list') &&
      !actionName.endsWith('s') &&
      conventions.queryKeywords.some((keyword) => actionName.startsWith(keyword));

    if (isSingleItemQuery || method === 'PATCH' || method === 'PUT' || method === 'DELETE') {
      return '/:id';
    }
  }

  return '/';
};

const resolveRestBindings = (
  resolverName: string,
  actionName: string,
  method: HttpMethod,
  path: string,
  metadata: ResolvedActionMetadata,
  properties: ReadonlyArray<PropertyMetadata>,
  conventions: NormalizedPierkoConventions,
) => {
  const rest = getActionRestBinding(metadata);
  const pathParams = new Set(extractPathParams(path));
  const explicitlyMappedPathParams = new Set(Object.values(rest.pathParams));
  const defaultSource = conventions.queryParamMethods.has(method) ? 'query' : 'body';

  return properties.map((property): ResolvedRestFieldBinding => {
    const { name } = property;

    if (name in rest.pathParams) {
      return { field: name, source: 'pathParam', wireName: rest.pathParams[name], property };
    }

    if (pathParams.has(name) && !explicitlyMappedPathParams.has(name)) {
      return { field: name, source: 'pathParam', wireName: name, property };
    }

    const explicitSource = EXPLICIT_REST_SOURCES.find(([key]) => name in rest[key]);
    if (explicitSource) {
      const [key, source] = explicitSource;
      return { field: name, source, wireName: rest[key][name], property };
    }

    if (rest.fullBody === name) {
      return { field: name, source: 'fullBody', wireName: name, property };
    }

    if (defaultSource === 'body' && rest.fullBody !== undefined) {
      throw new Error(
        `Action "${resolverName}.${actionName}" binds "${rest.fullBody}" as full-body, so unbound field "${name}" cannot also default to the JSON body. Bind "${name}" explicitly (e.g. WithQuery or WithHeaders).`,
      );
    }

    return { field: name, source: defaultSource, wireName: name, property };
  });
};

/**
 * Discovers all Action value members declared on a Resolver instance, validates their
 * metadata against their `@Property` flat input fields, infers convention defaults,
 * and computes REST transport bindings.
 */
export const discoverResolverActions = (
  ResolverClass: PierkoResolver,
  resolverInstance: BaseResolver,
  defaults?: PierkoDefaultsOptions | NormalizedPierkoDefaults,
) => {
  const normalizedDefaults = normalizePierkoDefaults(defaults);
  const { conventions } = normalizedDefaults;

  const resolverGuards = getResolverGuards(ResolverClass);
  const resolverTransports = getResolverTransports(ResolverClass);
  const resolverAddedTransports = getResolverAddedTransports(ResolverClass);
  const resolverResponseHeaders = getResolverResponseHeaders(ResolverClass);
  const inheritedTransports =
    resolverTransports ?? [...new Set([...normalizedDefaults.transports, ...resolverAddedTransports])];

  return Object.entries(resolverInstance)
    .filter((entry): entry is [string, PierkoAction] => isPierkoAction(entry[1]))
    .flatMap(([name, member]): Array<DiscoveredAction> => {
      const properties = getActionProperties(member);
      const fieldNames = properties.map(({ name }) => name);
      const metadata = validateAction(member, { fields: fieldNames });

      if (metadata.disabled) {
        console.warn(
          `[pierko] Action "${ResolverClass.name}.${name}" is marked with DisabledAction and is not bound to any transport.`,
        );
        return [];
      }

      const transports = metadata.hasExplicitTransports
        ? metadata.transports
        : [...new Set([...inheritedTransports, ...metadata.addedTransports])];

      if (transports.length === 0) {
        throw new Error(
          `Action "${ResolverClass.name}.${name}" has no enabled transports; configure defaults.transports, add WithREST(...)/WithGraphQL(...)/WithTransports(...), or mark it DisabledAction.`,
        );
      }

      const method = resolveMethod(ResolverClass, name, metadata, conventions);
      const operation = resolveOperation(ResolverClass, name, method, metadata, conventions);
      const path = resolvePath(name, method, metadata, fieldNames, conventions);
      const restBindings = resolveRestBindings(ResolverClass.name, name, method, path, metadata, properties, conventions);

      const responseHeaders = {
        ...normalizedDefaults.responseHeaders,
        ...resolverResponseHeaders,
        ...metadata.responseHeaders,
      };

      const defaultStatusCode = metadata.returnType
        ? normalizedDefaults.statusCodes.returning
        : normalizedDefaults.statusCodes.void;

      return [
        {
          name,
          resolverName: ResolverClass.name,
          ActionClass: member,
          method,
          path,
          operation,
          metadata,
          properties,
          restBindings,
          guards: [...normalizedDefaults.guards, ...resolverGuards, ...metadata.guards],
          transports,
          responseHeaders,
          defaultStatusCode,
        },
      ];
    });
};
