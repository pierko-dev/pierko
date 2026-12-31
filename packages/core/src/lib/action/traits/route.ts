import { type BaseResolver, markResolverTrait, type PierkoResolverTrait } from '../../resolver/resolver.ts';
import { registerResolverAddedTransport } from '../../traits/transports.ts';
import type { HttpMethod } from '../../types.ts';
import { createActionTrait, isPierkoAction, markActionTrait, type PierkoActionTrait } from '../action.ts';
import { appendActionTransport, registerActionValidator } from '../metadata.ts';

declare module '../metadata.ts' {
  interface ActionMetadataConfig {
    path?: string;
    method?: HttpMethod;
  }
}

export const extractPathParams = (path?: string) =>
  path
    ? path
        .split('/')
        .flatMap((segment) => [...segment.replace(/\{[^}]*\}/g, '').matchAll(/:([A-Za-z_][A-Za-z0-9_]*)/g)])
        .map((match) => match[1])
        .filter((param): param is string => Boolean(param))
    : [];

registerActionValidator(({ actionName, metadata }) => {
  const seenPathParams = new Set<string>();

  for (const param of extractPathParams(metadata.path)) {
    if (seenPathParams.has(param)) {
      throw new Error(`Action "${actionName}" defines duplicate path parameter ":${param}" in path "${metadata.path}".`);
    }

    seenPathParams.add(param);
  }
});

export const normalizePath = (path: string) => {
  const trimmed = path.trim();

  if (!trimmed || trimmed === '/') {
    return '/';
  }

  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
};

const normalizeBasePath = (path: string) => {
  const normalized = normalizePath(path);

  return normalized === '/' ? '/' : normalized.replace(/\/+$/, '');
};

export type PierkoPathTrait = PierkoActionTrait & PierkoResolverTrait<Record<never, never>>;

/**
 * Configures the REST path for a Resolver (base `routePath`, e.g. `'/api/v1/users'`)
 * or an Action (sub-path template, e.g. `'/:id'`, `'/search'`), and automatically opts it
 * into the `'rest'` transport (unless explicitly overridden by `WithTransports`).
 * On Actions, `:param` segments bind by name to matching flat input fields.
 */
export const WithPath = (path: string) => {
  const actionPath = normalizePath(path);
  const resolverBasePath = normalizeBasePath(path);
  const actionTrait = createActionTrait((current) => ({
    path: actionPath,
    addedTransports: appendActionTransport(current, 'rest'),
  }));

  const dualTrait = (BaseClass: unknown) => {
    if (isPierkoAction(BaseClass)) {
      return actionTrait(BaseClass);
    }

    class PathResolver extends (BaseClass as typeof BaseResolver) {
      static override get routePath() {
        return resolverBasePath;
      }
    }

    registerResolverAddedTransport(PathResolver, 'rest');

    return PathResolver;
  };

  return markResolverTrait(markActionTrait(dualTrait)) as unknown as PierkoPathTrait;
};

/**
 * Configures the HTTP method for the action (e.g. `'GET'`, `'POST'`, `'PATCH'`, `'DELETE'`)
 * and automatically opts the action into the `'rest'` transport.
 */
export const WithMethod = (method: HttpMethod) =>
  createActionTrait((current) => ({
    method,
    addedTransports: appendActionTransport(current, 'rest'),
  }));

/**
 * Convenience trait configuring both the HTTP method and REST route path template,
 * and automatically opting the action into the `'rest'` transport.
 */
export const WithRoute = (method: HttpMethod, path: string) =>
  createActionTrait((current) => ({
    method,
    path: normalizePath(path),
    addedTransports: appendActionTransport(current, 'rest'),
  }));
