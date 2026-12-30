import type { BaseResolver, PierkoResolverTrait } from '../../resolver/resolver.ts';
import type { HttpMethod } from '../../types.ts';
import { createActionTrait, isPierkoAction, type PierkoActionTrait } from '../action.ts';
import { registerActionValidator } from '../metadata.ts';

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
 * or an Action (sub-path template, e.g. `'/:id'`, `'/search'`).
 * On Actions, `:param` segments bind by name to matching flat input fields.
 */
export const WithPath = (path: string) => {
  const actionPath = normalizePath(path);
  const resolverBasePath = normalizeBasePath(path);
  const actionTrait = createActionTrait({ path: actionPath });

  const dualTrait = (BaseClass: unknown) => {
    if (isPierkoAction(BaseClass)) {
      return actionTrait(BaseClass);
    }

    class PathResolver extends (BaseClass as typeof BaseResolver) {
      static override get routePath() {
        return resolverBasePath;
      }
    }

    return PathResolver;
  };

  return dualTrait as PierkoPathTrait;
};

/**
 * Configures the HTTP method for the action (e.g. `'GET'`, `'POST'`, `'PATCH'`, `'DELETE'`).
 */
export const WithMethod = (method: HttpMethod) => createActionTrait({ method });

/**
 * Convenience trait configuring both the HTTP method and REST route path template.
 */
export const WithRoute = (method: HttpMethod, path: string) =>
  createActionTrait({ method, path: normalizePath(path) });
